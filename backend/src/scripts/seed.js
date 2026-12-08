require('dotenv').config();
const bcrypt = require('bcryptjs');
const { createHash } = require('crypto');
const mongoose = require('mongoose');
const { connectDatabase } = require('../config/database');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const TimelineEvent = require('../models/TimelineEvent');
const { SLA_TARGET_MS } = require('../domain/sla');

const accounts = [
  { email: 'supervisor@example.com', role: 'supervisor' },
  { email: 'agent1@example.com', role: 'agent' },
  { email: 'agent2@example.com', role: 'agent' },
  { email: 'agent3@example.com', role: 'agent' },
];

const minuteMs = 60 * 1000;
const dayMs = 24 * 60 * minuteMs;
const ticketSpecs = [
  { key: '01', status: 'open', priority: 'urgent', ageDays: 1, scenario: 'five-minutes-from-breach' },
  { key: '02', status: 'open', priority: 'high', ageDays: 2, scenario: 'already-breached' },
  { key: '03', status: 'pending', priority: 'urgent', ageDays: 4, scenario: 'paused-pending' },
  { key: '04', status: 'closed', priority: 'medium', ageDays: 5, scenario: 'closed-two-days-ago' },
  { key: '05', status: 'closed', priority: 'low', ageDays: 12, scenario: 'closed-ten-days-ago' },
  { key: '06', status: 'resolved', priority: 'high', ageDays: 3, scenario: 'resolved-ticket' },
  { key: '07', status: 'open', priority: 'medium', ageDays: 1, scenario: 'acknowledged-alert' },
  { key: '08', status: 'pending', priority: 'low', ageDays: 2, scenario: 'archived-ticket', archived: true },
  { key: '09', status: 'new', priority: 'urgent', ageDays: 0 },
  { key: '10', status: 'open', priority: 'high', ageDays: 1 },
  { key: '11', status: 'pending', priority: 'medium', ageDays: 2 },
  { key: '12', status: 'resolved', priority: 'low', ageDays: 4 },
  { key: '13', status: 'closed', priority: 'urgent', ageDays: 6 },
  { key: '14', status: 'new', priority: 'high', ageDays: 0 },
  { key: '15', status: 'open', priority: 'low', ageDays: 3 },
  { key: '16', status: 'pending', priority: 'urgent', ageDays: 5 },
  { key: '17', status: 'resolved', priority: 'medium', ageDays: 2 },
  { key: '18', status: 'closed', priority: 'high', ageDays: 8 },
  { key: '19', status: 'new', priority: 'medium', ageDays: 0 },
  { key: '20', status: 'open', priority: 'urgent', ageDays: 2 },
  { key: '21', status: 'pending', priority: 'high', ageDays: 3 },
  { key: '22', status: 'resolved', priority: 'urgent', ageDays: 7 },
  { key: '23', status: 'closed', priority: 'medium', ageDays: 9 },
  { key: '24', status: 'new', priority: 'low', ageDays: 0 },
  { key: '25', status: 'open', priority: 'medium', ageDays: 1 },
];

function dateDaysAgo(now, days) {
  return new Date(now.getTime() - days * dayMs);
}

function ticketDates(spec, now) {
  const createdAt = dateDaysAgo(now, spec.ageDays);
  const closedAt = spec.scenario === 'closed-two-days-ago'
    ? dateDaysAgo(now, 2)
    : spec.scenario === 'closed-ten-days-ago'
      ? dateDaysAgo(now, 10)
      : spec.status === 'closed'
        ? dateDaysAgo(now, Math.min(spec.ageDays, 3))
        : null;
  return { createdAt, closedAt };
}

function historyForTicket(ticketId, spec, dates, actorId, now) {
  const events = [{
    suffix: 'created',
    type: 'ticket_created',
    from: null,
    to: 'new',
    createdAt: dates.createdAt,
  }];

  if (spec.status !== 'new') {
    const transitions = spec.status === 'open'
      ? [['new', 'open']]
      : spec.status === 'pending'
        ? [['new', 'open'], ['open', 'pending']]
        : spec.status === 'resolved'
          ? [['new', 'open'], ['open', 'resolved']]
          : [['new', 'open'], ['open', 'resolved'], ['resolved', 'closed']];
    const finalAt = dates.closedAt || dateDaysAgo(now, Math.max(0, spec.ageDays - 0.25));
    transitions.forEach(([from, to], index) => {
      const isFinal = index === transitions.length - 1;
      const createdAt = isFinal
        ? finalAt
        : new Date(dates.createdAt.getTime() + (index + 1) * minuteMs);
      events.push({
        suffix: `status-${index + 1}`,
        type: 'status_changed',
        from,
        to,
        createdAt,
      });
    });
  }

  if (spec.archived) {
    events.push({ suffix: 'archived', type: 'archived', from: false, to: true, createdAt: now });
  }
  if (spec.scenario === 'acknowledged-alert') {
    events.push({
      suffix: 'alert-acknowledged',
      type: 'alert_acknowledged',
      from: null,
      to: dateDaysAgo(now, 0.01),
      createdAt: dateDaysAgo(now, 0.01),
    });
  }

  return events.map((event) => ({
    ticketId,
    type: event.type,
    actor: actorId,
    from: event.from,
    to: event.to,
    meta: { seedKey: `support-demo-${spec.key}-${event.suffix}` },
    createdAt: event.createdAt,
  }));
}

async function upsertTimelineEvents(events) {
  for (const event of events) {
    const eventId = createHash('sha256').update(event.meta.seedKey).digest('hex').slice(0, 24);
    try {
      await TimelineEvent.create({ _id: new mongoose.Types.ObjectId(eventId), ...event });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
}

async function seedTickets(now) {
  const users = await User.find({ email: { $in: accounts.map(({ email }) => email) } });
  const supervisor = users.find((user) => user.role === 'supervisor');
  const agents = users.filter((user) => user.role === 'agent').sort((a, b) => a.email.localeCompare(b.email));
  if (!supervisor || agents.length < 3) {
    throw new Error('Seed the supervisor and all three agents before seeding demo tickets.');
  }

  for (const [index, spec] of ticketSpecs.entries()) {
    const assignee = agents[index % agents.length];
    const collaborators = index % 4 === 0
      ? [agents[(index + 1) % agents.length]._id]
      : index % 4 === 1
        ? [agents[(index + 2) % agents.length]._id]
        : [];
    const { createdAt, closedAt } = ticketDates(spec, now);
    const slaTargetMs = SLA_TARGET_MS[spec.priority];
    let slaConsumedMs = spec.status === 'pending' ? 90 * minuteMs : 0;
    let slaRunningSince = ['new', 'open'].includes(spec.status) ? dateDaysAgo(now, 0.02) : null;
    let slaAlertAcknowledgedAt = null;

    if (spec.scenario === 'five-minutes-from-breach') {
      slaConsumedMs = slaTargetMs - 5 * minuteMs;
      slaRunningSince = now;
    } else if (spec.scenario === 'already-breached') {
      slaConsumedMs = slaTargetMs - 5 * minuteMs;
      slaRunningSince = dateDaysAgo(now, 10 * minuteMs / dayMs);
    } else if (spec.scenario === 'paused-pending') {
      slaConsumedMs = 3 * dayMs + 5 * 60 * minuteMs;
      slaRunningSince = null;
    } else if (spec.status === 'resolved' || spec.status === 'closed') {
      slaConsumedMs = Math.min(slaTargetMs, 2 * 60 * minuteMs);
      slaRunningSince = null;
    }

    if (spec.scenario === 'acknowledged-alert') {
      slaConsumedMs = slaTargetMs - 5 * minuteMs;
      slaRunningSince = dateDaysAgo(now, 20 * minuteMs / dayMs);
      slaAlertAcknowledgedAt = dateDaysAgo(now, 0.01);
    }

    const statusActivityAt = closedAt || (spec.status === 'resolved' ? dateDaysAgo(now, 1) : now);
    const updatedAt = spec.archived ? now : statusActivityAt;
    const subject = `[DEMO-${spec.key}] ${spec.scenario || 'Support request'} ticket`;
    const ticketFields = {
      subject,
      description: `Seeded example for ${spec.scenario || `${spec.status} ${spec.priority}`} support workflow.`,
      requester: `Requester ${spec.key}`,
      priority: spec.priority,
      category: ['account', 'billing', 'technical', 'shipping'][index % 4],
      status: spec.status,
      assignee: assignee._id,
      collaborators,
      archived: Boolean(spec.archived),
      closedAt,
      slaConsumedMs,
      slaRunningSince,
      slaAlertAcknowledgedAt,
      createdAt,
      updatedAt,
    };

    await Ticket.updateOne(
      { subject },
      { $set: ticketFields },
      { upsert: true, timestamps: false, overwriteImmutable: true }
    );
    const ticket = await Ticket.findOne({ subject }).select('_id');
    await upsertTimelineEvents(historyForTicket(ticket._id, spec, { createdAt, closedAt }, supervisor._id, now));
  }

  const counts = ticketSpecs.reduce((result, { status }) => {
    result[status] = (result[status] || 0) + 1;
    return result;
  }, {});
  console.log(`Seeded ${ticketSpecs.length} demo tickets (${Object.entries(counts).map(([status, count]) => `${status}: ${count}`).join(', ')}); reruns reuse the same tickets and timeline events.`);
}

async function seed() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password === 'replace-with-a-strong-demo-password') {
    throw new Error('Set SEED_PASSWORD to a strong password before seeding.');
  }

  await connectDatabase();
  const passwordHash = await bcrypt.hash(password, 12);
  for (const account of accounts) {
    await User.updateOne(
      { email: account.email },
      { $setOnInsert: { ...account, passwordHash } },
      { upsert: true }
    );
  }
  console.log(`Seeded ${accounts.length} accounts. The seed password comes from SEED_PASSWORD.`);
  await seedTickets(new Date());
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
