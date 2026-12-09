const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const { canActOnTicket } = require('../domain/permissions');
const { evaluateStatusChange } = require('../domain/statusChange');
const TimelineEvent = require('../models/TimelineEvent');
const { SLA_TARGET_MS, getElapsedMs, getSlaAlert } = require('../domain/sla');
const { stateForStatus, buildSlaSegments, sumRunningSegments } = require('../domain/slaHistory');

const editableFields = ['subject', 'description', 'requester', 'priority', 'category'];

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validateObjectId(value, label) {
  if (value != null && !mongoose.isValidObjectId(value)) {
    throw httpError(400, `${label} must be a valid user id.`);
  }
}

async function ensureAgents(ids, session) {
  const uniqueIds = [...new Set(ids.filter(Boolean).map(String))];
  if (!uniqueIds.length) return;
  let query = User.countDocuments({ _id: { $in: uniqueIds }, role: 'agent' });
  if (session) query = query.session(session);
  const count = await query;
  if (count !== uniqueIds.length) throw httpError(400, 'Assignees and collaborators must be agents.');
}

async function validateAssigneeChange(user, ticket, assignee, session) {
  validateObjectId(assignee, 'Assignee');
  if (user.role !== 'supervisor' && String(assignee || '') !== String(ticket.assignee || '')) {
    throw httpError(403, 'Agents cannot reassign tickets.');
  }
  if (user.role === 'supervisor') await ensureAgents([assignee], session);
}

function assertCanAct(user, ticket) {
  if (!canActOnTicket(user, ticket)) throw httpError(403, 'You cannot access or update this ticket.');
}

function ticketIdQuery(id) {
  if (!mongoose.isValidObjectId(id)) throw httpError(404, 'Ticket not found.');
  return { _id: id };
}

function activeTicketQuery(id) {
  return { ...ticketIdQuery(id), archived: false };
}

async function findMutableTicket(user, id, session) {
  let query = Ticket.findOne(ticketIdQuery(id));
  if (session) query = query.session(session);
  const ticket = await query;
  if (!ticket) throw httpError(404, 'Ticket not found.');
  assertCanAct(user, ticket);
  if (ticket.archived) {
    throw httpError(409, 'Archived tickets must be restored before they can be changed.');
  }
  return ticket;
}


const allowedStatuses = ['new', 'open', 'pending', 'resolved', 'closed'];
const allowedPriorities = ['urgent', 'high', 'medium', 'low'];

function positiveInteger(value, fallback, label, max = Number.MAX_SAFE_INTEGER) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw httpError(400, `${label} must be a positive integer.`);
  return Math.min(parsed, max);
}

async function listTickets(user, filters = {}, myOnly = false) {
  const archived = filters.archived === undefined ? false : filters.archived === 'true' || filters.archived === true;
  if (filters.archived !== undefined && !['true', 'false', true, false].includes(filters.archived)) {
    throw httpError(400, 'Archived filter must be true or false.');
  }
  const match = { archived };
  const clauses = [];

  if (user.role === 'agent' || myOnly) {
    const userId = new mongoose.Types.ObjectId(user.id);
    clauses.push({ $or: [{ assignee: userId }, { collaborators: userId }] });
  }

  if (filters.q !== undefined) {
    if (typeof filters.q !== 'string') throw httpError(400, 'Search query must be text.');
    const searchText = filters.q.trim();
    if (searchText) match.$text = { $search: searchText };
  }
  if (filters.status) {
    if (!allowedStatuses.includes(filters.status)) throw httpError(400, 'Invalid status filter.');
    match.status = filters.status;
  }
  if (filters.priority) {
    if (!allowedPriorities.includes(filters.priority)) throw httpError(400, 'Invalid priority filter.');
    match.priority = filters.priority;
  }
  if (filters.category) match.category = String(filters.category);
  if (filters.assignee) {
    if (!mongoose.isValidObjectId(filters.assignee)) throw httpError(400, 'Assignee filter must be a valid user id.');
    match.assignee = new mongoose.Types.ObjectId(filters.assignee);
  }
  if (clauses.length) match.$and = clauses;

  const page = positiveInteger(filters.page, 1, 'Page');
  const limit = positiveInteger(filters.limit, 20, 'Limit', 100);
  const skip = (page - 1) * limit;
  const sortBy = filters.sort || 'created';
  const sortStages = {
    created: { createdAt: -1, _id: -1 },
    updated: { updatedAt: -1, _id: -1 },
    priority: { _priorityRank: 1, createdAt: -1, _id: -1 },
  };
  if (!Object.prototype.hasOwnProperty.call(sortStages, sortBy)) {
    throw httpError(400, 'Sort must be created, priority, or updated.');
  }

  const pipeline = [{ $match: match }];
  if (sortBy === 'priority') {
    pipeline.push({
      $addFields: {
        _priorityRank: {
          $switch: {
            branches: [
              { case: { $eq: ['$priority', 'urgent'] }, then: 1 },
              { case: { $eq: ['$priority', 'high'] }, then: 2 },
              { case: { $eq: ['$priority', 'medium'] }, then: 3 },
              { case: { $eq: ['$priority', 'low'] }, then: 4 },
            ],
            default: 5,
          },
        },
      },
    });
  }
  pipeline.push({
    $facet: {
      tickets: [
        { $sort: sortStages[sortBy] },
        { $skip: skip },
        { $limit: limit },
        ...(sortBy === 'priority' ? [{ $project: { _priorityRank: 0 } }] : []),
      ],
      count: [{ $count: 'total' }],
    },
  });

  const [result] = await Ticket.aggregate(pipeline);
  const total = result.count[0]?.total || 0;
  return { tickets: result.tickets, total, page, limit, pages: Math.ceil(total / limit) };
}

async function addCollaborator(user, id, collaboratorId) {
  if (user.role !== 'supervisor') throw httpError(403, 'Only supervisors can manage collaborators.');
  if (!mongoose.isValidObjectId(collaboratorId)) throw httpError(400, 'Collaborator id must be a valid user id.');
  const ticket = await findMutableTicket(user, id);
  if (ticket.assignee && String(ticket.assignee) === String(collaboratorId)) {
    throw httpError(400, 'The assignee cannot also be a collaborator.');
  }
  await ensureAgents([collaboratorId]);
  if (ticket.collaborators.some((idValue) => String(idValue) === String(collaboratorId))) {
    throw httpError(409, 'That user is already a collaborator.');
  }
  ticket.collaborators.push(collaboratorId);
  await ticket.save();
  return ticket;
}

async function removeCollaborator(user, id, collaboratorId) {
  if (user.role !== 'supervisor') throw httpError(403, 'Only supervisors can manage collaborators.');
  if (!mongoose.isValidObjectId(collaboratorId)) throw httpError(400, 'Collaborator id must be a valid user id.');
  const ticket = await findMutableTicket(user, id);
  const existing = ticket.collaborators.find((idValue) => String(idValue) === String(collaboratorId));
  if (!existing) throw httpError(404, 'Collaborator not found on this ticket.');
  ticket.collaborators.pull(collaboratorId);
  await ticket.save();
  return ticket;
}
async function createTicket(user, input) {
  const fields = {};
  for (const field of ['subject', 'description', 'requester', 'category']) {
    if (typeof input[field] !== 'string' || !input[field].trim()) {
      throw httpError(400, `${field} is required.`);
    }
    fields[field] = input[field].trim();
  }

  const priority = input.priority === undefined ? 'medium' : input.priority;
  if (!['urgent', 'high', 'medium', 'low'].includes(priority)) {
    throw httpError(400, 'Priority must be urgent, high, medium, or low.');
  }

  const assignee = user.role === 'agent' ? user.id : (input.assignee || null);
  const collaborators = input.collaborators || [];
  if (!Array.isArray(collaborators)) throw httpError(400, 'Collaborators must be an array of user ids.');
  validateObjectId(assignee, 'Assignee');
  collaborators.forEach((id) => validateObjectId(id, 'Collaborator'));
  if (assignee && collaborators.map(String).includes(String(assignee))) {
    throw httpError(400, 'The assignee cannot also be a collaborator.');
  }
  await ensureAgents([assignee, ...collaborators]);

  return Ticket.create({ ...fields, priority, assignee, collaborators });
}

async function getTicket(user, id) {
  const ticket = await Ticket.findOne(ticketIdQuery(id));
  if (!ticket) throw httpError(404, 'Ticket not found.');
  assertCanAct(user, ticket);
  return ticket;
}

function formatDuration(ms) {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days) return `${days}d${hours ? `${hours}h` : ''}`;
  if (hours) return `${hours}h${minutes ? `${minutes}m` : ''}`;
  return `${minutes}m`;
}

async function getTicketSla(user, id, now = new Date()) {
  const ticket = await getTicket(user, id);
  const events = await TimelineEvent.find({ ticketId: ticket._id, type: 'status_changed' })
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const target = SLA_TARGET_MS[ticket.priority];
  const elapsed = getElapsedMs(ticket, now);
  const state = stateForStatus(ticket.status);
  const segments = buildSlaSegments({ createdAt: ticket.createdAt, events, now });
  const reconstructedConsumedMs = sumRunningSegments(segments);
  const value = Number(ticket.slaConsumedMs);
  const storedConsumedMs = Number.isFinite(value) ? Math.max(0, value) : 0;
  const alert = getSlaAlert(ticket, now);
  const verdict = alert ? alert.alertType : 'ok';
  const statusLabel = `${ticket.status[0].toUpperCase()}${ticket.status.slice(1)}`;
  let explanation;
  if (state === 'running') {
    explanation = `${statusLabel} for ${formatDuration(elapsed)} of a ${formatDuration(target)} target; ${verdict === 'ok' ? 'below the 80% at-risk threshold' : verdict === 'at_risk' ? 'at risk after 80%' : 'target breached'}.`;
  } else if (state === 'paused') {
    explanation = `Paused in ${statusLabel} at ${formatDuration(elapsed)} of a ${formatDuration(target)} target; ${verdict === 'ok' ? 'below the 80% at-risk threshold' : verdict === 'at_risk' ? 'at risk after 80%' : 'target breached'}.`;
  } else {
    explanation = `Clock stopped in ${statusLabel} at ${formatDuration(elapsed)} of a ${formatDuration(target)} target.`;
  }
  return {
    target,
    elapsed,
    state,
    reconstructedConsumedMs,
    storedConsumedMs,
    verdict,
    explanation,
    segments: segments.map(({ from, to, state: segmentState }) => ({ from, to, state: segmentState })),
  };
}

async function updateTicket(user, id, input) {
  const allowedFields = [...editableFields, 'assignee', 'collaborators'];
  const unsupportedFields = Object.keys(input).filter((field) => !allowedFields.includes(field));
  if (unsupportedFields.length) {
    throw httpError(400, `Unsupported ticket field(s): ${unsupportedFields.join(', ')}.`);
  }
  if (!mongoose.isValidObjectId(id)) throw httpError(404, 'Ticket not found.');

  const session = await mongoose.startSession();
  let updatedTicket;
  try {
    await session.withTransaction(async () => {
      const ticket = await findMutableTicket(user, id, session);
      const previousAssignee = ticket.assignee ? String(ticket.assignee) : null;

      for (const field of editableFields) {
        if (Object.prototype.hasOwnProperty.call(input, field)) {
          if (typeof input[field] !== 'string' || !input[field].trim()) {
            throw httpError(400, `${field} must be a non-empty string.`);
          }
          ticket[field] = input[field].trim();
        }
      }
      if (Object.prototype.hasOwnProperty.call(input, 'priority')) {
        if (!['urgent', 'high', 'medium', 'low'].includes(input.priority)) {
          throw httpError(400, 'Priority must be urgent, high, medium, or low.');
        }
        ticket.priority = input.priority;
      }

      if (Object.prototype.hasOwnProperty.call(input, 'assignee')) {
        await validateAssigneeChange(user, ticket, input.assignee, session);
        ticket.assignee = input.assignee || null;
      }
      if (Object.prototype.hasOwnProperty.call(input, 'collaborators')) {
        if (user.role !== 'supervisor') throw httpError(403, 'Only supervisors can change collaborators.');
        if (!Array.isArray(input.collaborators)) throw httpError(400, 'Collaborators must be an array of user ids.');
        input.collaborators.forEach((collaboratorId) => validateObjectId(collaboratorId, 'Collaborator'));
        if (ticket.assignee && input.collaborators.map(String).includes(String(ticket.assignee))) {
          throw httpError(400, 'The assignee cannot also be a collaborator.');
        }
        await ensureAgents(input.collaborators);
        ticket.collaborators = input.collaborators;
      }

      await ticket.save({ session });
      const nextAssignee = ticket.assignee ? String(ticket.assignee) : null;
      if (previousAssignee !== nextAssignee) {
        await TimelineEvent.create(
          [{
            ticketId: ticket._id,
            type: 'reassigned',
            actor: user.id,
            from: previousAssignee,
            to: nextAssignee,
            meta: {},
          }],
          { session }
        );
      }
      updatedTicket = ticket;
    });
  } finally {
    await session.endSession();
  }

  return updatedTicket;
}
function validateStatusInput(toStatus) {
  if (typeof toStatus !== 'string' || !toStatus.trim()) {
    throw httpError(400, 'A target status is required.');
  }
}

async function loadTicketForStatus(id, session) {
  let query = Ticket.findOne(ticketIdQuery(id));
  if (session) query = query.session(session);
  const ticket = await query;
  if (!ticket) throw httpError(404, 'Ticket not found.');
  return ticket;
}

async function previewStatusChange(user, id, toStatus) {
  validateStatusInput(toStatus);
  const ticket = await loadTicketForStatus(id);
  return evaluateStatusChange({ user, ticket, toStatus, now: new Date() });
}

async function changeStatus(user, id, toStatus) {
  validateStatusInput(toStatus);
  if (!mongoose.isValidObjectId(id)) throw httpError(404, 'Ticket not found.');

  const session = await mongoose.startSession();
  let updatedTicket;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const ticket = await loadTicketForStatus(id, session);
      const decision = evaluateStatusChange({ user, ticket, toStatus, now });
      if (!decision.ok) throw httpError(decision.status, decision.reason);

      const fromStatus = ticket.status;
      ticket.slaConsumedMs = decision.clockEffect.slaConsumedMs;
      ticket.slaRunningSince = decision.clockEffect.slaRunningSince;
      if (decision.clockEffect.clearAlertAcknowledgement) ticket.slaAlertAcknowledgedAt = null;
      ticket.status = toStatus;
      ticket.closedAt = toStatus === 'closed' ? now : null;
      ticket.updatedAt = now;
      await ticket.save({ session });

      await TimelineEvent.create(
        [{
          ticketId: ticket._id,
          type: 'status_changed',
          actor: user.id,
          from: fromStatus,
          to: toStatus,
          meta: {},
        }],
        { session }
      );
      updatedTicket = ticket;
    });
  } finally {
    await session.endSession();
  }

  return updatedTicket;
}
async function setArchived(user, id, archived) {
  if (!mongoose.isValidObjectId(id)) throw httpError(404, 'Ticket not found.');
  const ticket = await Ticket.findOne({ _id: id, archived: !archived });
  if (!ticket) throw httpError(404, 'Ticket not found.');
  assertCanAct(user, ticket);
  ticket.archived = archived;
  await ticket.save();
  return ticket;
}


function validateBulkTicketIds(ticketIds) {
  if (!Array.isArray(ticketIds) || ticketIds.length === 0) {
    throw httpError(400, 'ticketIds must be a non-empty array.');
  }
}

function bulkFailureReason(error) {
  if (error.status && error.status < 500) return error.message;
  return 'The ticket action could not be completed.';
}

async function bulkReassign(user, ticketIds, assignee) {
  validateBulkTicketIds(ticketIds);
  const results = [];
  for (const ticketId of ticketIds) {
    try {
      if (!mongoose.isValidObjectId(assignee)) {
        throw httpError(400, 'Assignee id must be a valid user id.');
      }
      await updateTicket(user, ticketId, { assignee });
      results.push({ ticketId: String(ticketId), ok: true, reason: null });
    } catch (error) {
      results.push({ ticketId: String(ticketId), ok: false, reason: bulkFailureReason(error) });
    }
  }
  return results;
}

async function bulkClose(user, ticketIds) {
  validateBulkTicketIds(ticketIds);
  const results = [];
  for (const ticketId of ticketIds) {
    try {
      await changeStatus(user, ticketId, 'closed');
      results.push({ ticketId: String(ticketId), ok: true, reason: null });
    } catch (error) {
      results.push({ ticketId: String(ticketId), ok: false, reason: bulkFailureReason(error) });
    }
  }
  return results;
}

async function previewReassignment(user, ticketId, assignee) {
  if (!mongoose.isValidObjectId(assignee)) throw httpError(400, 'Assignee id must be a valid user id.');
  const ticket = await findMutableTicket(user, ticketId);
  await validateAssigneeChange(user, ticket, assignee);
  return { ok: true, reason: null };
}

async function previewBulk(user, action, ticketIds, assignee) {
  if (!['reassign', 'close'].includes(action)) throw httpError(400, 'Action must be reassign or close.');
  validateBulkTicketIds(ticketIds);
  const results = [];
  for (const ticketId of ticketIds) {
    try {
      if (action === 'reassign') {
        await previewReassignment(user, ticketId, assignee);
      } else {
        const result = await previewStatusChange(user, ticketId, 'closed');
        if (!result.ok) throw httpError(result.status, result.reason);
      }
      results.push({ ticketId: String(ticketId), ok: true, reason: null });
    } catch (error) {
      results.push({ ticketId: String(ticketId), ok: false, reason: bulkFailureReason(error) });
    }
  }
  return results;
}

async function exportTickets(user, filters = {}) {
  const firstPage = await listTickets(user, { ...filters, page: 1, limit: 100 });
  const tickets = [...firstPage.tickets];
  for (let page = 2; page <= firstPage.pages; page += 1) {
    const nextPage = await listTickets(user, { ...filters, page, limit: 100 });
    tickets.push(...nextPage.tickets);
  }
  return tickets;
}
module.exports = { createTicket, getTicket, getTicketSla, updateTicket, listTickets, exportTickets, bulkReassign, bulkClose, previewBulk, previewStatusChange, addCollaborator, removeCollaborator, changeStatus, setArchived };

