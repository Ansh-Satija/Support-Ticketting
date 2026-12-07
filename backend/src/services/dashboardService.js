const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const TimelineEvent = require('../models/TimelineEvent');
const { SLA_TARGET_MS, AT_RISK_RATIO, getSlaAlert } = require('../domain/sla');
const User = require('../models/User');

const ACTIVE_ALERT_STATUSES = ['new', 'open', 'pending'];
const TICKET_STATUSES = ['new', 'open', 'pending', 'resolved', 'closed'];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function ticketScope(user) {
  const match = { archived: false };
  if (user.role === 'agent') {
    const userId = new mongoose.Types.ObjectId(user.id);
    match.$or = [{ assignee: userId }, { collaborators: userId }];
  }
  return match;
}

function slaStages(now) {
  const targetBranches = Object.entries(SLA_TARGET_MS).map(([priority, targetMs]) => ({
    case: { $eq: ['$priority', priority] },
    then: targetMs,
  }));
  const isRunning = { $in: ['$status', ['new', 'open']] };
  const hasRunningSince = { $ne: [{ $ifNull: ['$slaRunningSince', null] }, null] };
  const runningMs = {
    $cond: [
      { $and: [isRunning, hasRunningSince] },
      { $max: [0, { $subtract: [now, '$slaRunningSince'] }] },
      0,
    ],
  };

  return [{
    $addFields: {
      _slaTargetMs: { $switch: { branches: targetBranches, default: 0 } },
      _slaElapsedMs: { $add: [{ $ifNull: ['$slaConsumedMs', 0] }, runningMs] },
    },
  }];
}

function startOfUtcWeek(date) {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const daysFromMonday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - daysFromMonday);
  return start;
}

async function getAlerts(user, now = new Date()) {
  const pipeline = [
    { $match: { ...ticketScope(user), status: { $in: ACTIVE_ALERT_STATUSES }, slaAlertAcknowledgedAt: null } },
    ...slaStages(now),
    {
      $match: {
        $expr: { $gte: ['$_slaElapsedMs', { $multiply: ['$_slaTargetMs', AT_RISK_RATIO] }] },
      },
    },
    {
      $addFields: {
        alertType: { $cond: [{ $gte: ['$_slaElapsedMs', '$_slaTargetMs'] }, 'breached', 'at_risk'] },
        slaElapsedMs: '$_slaElapsedMs',
        slaTargetMs: '$_slaTargetMs',
      },
    },
    { $sort: { alertType: -1, slaElapsedMs: -1, updatedAt: -1 } },
    { $project: { _slaElapsedMs: 0, _slaTargetMs: 0 } },
  ];

  const alerts = await Ticket.aggregate(pipeline);
  return { alerts, count: alerts.length };
}

async function acknowledgeAlert(user, ticketId) {
  if (user.role !== 'agent') {
    const error = new Error('Only agents can acknowledge SLA alerts.');
    error.status = 403;
    throw error;
  }
  if (!mongoose.isValidObjectId(ticketId)) {
    const error = new Error('Ticket not found.');
    error.status = 404;
    throw error;
  }

  const ticket = await Ticket.findOne({ _id: ticketId, archived: false, assignee: user.id });
  if (!ticket) {
    const error = new Error('Only the assigned agent can acknowledge this ticket alert.');
    error.status = 403;
    throw error;
  }
  if (!getSlaAlert(ticket)) {
    const error = new Error('This ticket has no active SLA alert.');
    error.status = 409;
    throw error;
  }
  ticket.slaAlertAcknowledgedAt = new Date();
  await ticket.save();
  return ticket;
}

async function getDashboard(user, now = new Date()) {
  const match = ticketScope(user);
  const currentWeekStart = startOfUtcWeek(now);
  const nextWeekStart = new Date(currentWeekStart.getTime() + WEEK_MS);
  const firstWeekStart = new Date(currentWeekStart.getTime() - 7 * WEEK_MS);
  const userId = user.role === 'agent' ? new mongoose.Types.ObjectId(user.id) : null;

  const ticketSummaryPromise = Ticket.aggregate([
    { $match: match },
    ...slaStages(now),
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byAgent: [
          { $match: { assignee: { $ne: null } } },
          { $group: { _id: '$assignee', ticketCount: { $sum: 1 } } },
          {
            $lookup: {
              from: User.collection.name,
              localField: '_id',
              foreignField: '_id',
              as: 'agent',
            },
          },
          { $unwind: { path: '$agent', preserveNullAndEmptyArrays: true } },
          { $project: { _id: 0, agentId: '$_id', email: '$agent.email', ticketCount: 1 } },
          { $sort: { ticketCount: -1, email: 1 } },
        ],
        headline: [
          {
            $group: {
              _id: null,
              open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
              pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
              breaching: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ACTIVE_ALERT_STATUSES] },
                        { $gte: ['$_slaElapsedMs', '$_slaTargetMs'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
      },
    },
  ]);

  const resolvedTrendPromise = TimelineEvent.aggregate([
    {
      $match: {
        type: 'status_changed',
        to: 'resolved',
        createdAt: { $gte: firstWeekStart, $lt: nextWeekStart },
      },
    },
    {
      $lookup: {
        from: Ticket.collection.name,
        localField: 'ticketId',
        foreignField: '_id',
        as: 'ticket',
      },
    },
    { $unwind: '$ticket' },
    {
      $match: {
        'ticket.archived': false,
        ...(userId ? { $or: [{ 'ticket.assignee': userId }, { 'ticket.collaborators': userId }] } : {}),
      },
    },
    {
      $facet: {
        thisWeek: [
          { $match: { createdAt: { $gte: currentWeekStart, $lt: nextWeekStart } } },
          { $count: 'total' },
        ],
        weekly: [
          {
            $group: {
              _id: { $dateTrunc: { date: '$createdAt', unit: 'week', startOfWeek: 'monday', timezone: 'UTC' } },
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ]);

  const [ticketSummaryRows, resolvedTrendRows] = await Promise.all([ticketSummaryPromise, resolvedTrendPromise]);
  const summary = ticketSummaryRows[0] || { byStatus: [], byAgent: [], headline: [] };
  const trend = resolvedTrendRows[0] || { thisWeek: [], weekly: [] };
  const headline = summary.headline[0] || { open: 0, pending: 0, breaching: 0 };
  const statusCounts = Object.fromEntries(TICKET_STATUSES.map((status) => [status, 0]));
  for (const entry of summary.byStatus) statusCounts[entry._id] = entry.count;

  const weeklyCounts = new Map(trend.weekly.map((entry) => [new Date(entry._id).toISOString(), entry.count]));
  const resolvedPerWeek = Array.from({ length: 8 }, (_value, index) => {
    const weekStart = new Date(firstWeekStart.getTime() + index * WEEK_MS);
    return { weekStart, count: weeklyCounts.get(weekStart.toISOString()) || 0 };
  });

  return {
    open: headline.open,
    pending: headline.pending,
    resolvedThisWeek: trend.thisWeek[0]?.total || 0,
    breaching: headline.breaching,
    countsByStatus: statusCounts,
    countsByAgent: summary.byAgent,
    resolvedPerWeek,
  };
}

module.exports = { getAlerts, acknowledgeAlert, getDashboard };

