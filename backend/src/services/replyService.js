const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const Reply = require('../models/Reply');
const TimelineEvent = require('../models/TimelineEvent');
const { canActOnTicket } = require('../domain/permissions');
const { getTransitionError } = require('../domain/transitions');
const { transitionSlaClock } = require('../domain/sla');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function findAccessibleTicket(user, ticketId, session, includeArchived = false) {
  if (!mongoose.isValidObjectId(ticketId)) throw httpError(404, 'Ticket not found.');
  let query = Ticket.findById(ticketId);
  if (session) query = query.session(session);
  const ticket = await query;
  if (!ticket) throw httpError(404, 'Ticket not found.');
  if (!canActOnTicket(user, ticket)) throw httpError(403, 'You cannot access or update this ticket.');
  if (ticket.archived && !includeArchived) {
    throw httpError(409, 'Archived tickets must be restored before they can be changed.');
  }
  return ticket;
}

async function addReply(user, ticketId, input) {
  if (typeof input.body !== 'string' || !input.body.trim()) {
    throw httpError(400, 'Reply body is required.');
  }
  if (input.isInternal !== undefined && typeof input.isInternal !== 'boolean') {
    throw httpError(400, 'isInternal must be a boolean.');
  }
  if (input.fromCustomer !== undefined && typeof input.fromCustomer !== 'boolean') {
    throw httpError(400, 'fromCustomer must be a boolean.');
  }

  const session = await mongoose.startSession();
  let replyId;
  try {
    await session.withTransaction(async () => {
      const ticket = await findAccessibleTicket(user, ticketId, session);
      const isInternal = input.isInternal === undefined ? false : input.isInternal;
      const fromCustomer = input.fromCustomer === undefined ? false : input.fromCustomer;
      const [reply] = await Reply.create(
        [{ ticketId: ticket._id, author: user.id, body: input.body.trim(), isInternal, fromCustomer }],
        { session }
      );
      const now = new Date();
      const events = [{
        ticketId: ticket._id,
        type: 'reply_added',
        actor: user.id,
        from: null,
        to: null,
        meta: { replyId: String(reply._id), isInternal, fromCustomer },
      }];

      if (fromCustomer && !isInternal && ticket.status === 'pending') {
        const nextStatus = 'open';
        const reason = getTransitionError(ticket.status, nextStatus, { closedAt: ticket.closedAt, now });
        if (reason) throw httpError(409, reason);
        const fromStatus = ticket.status;
        Object.assign(ticket, transitionSlaClock(ticket, nextStatus, now));
        ticket.status = nextStatus;
        ticket.closedAt = null;
        ticket.slaAlertAcknowledgedAt = null;
        events.push({
          ticketId: ticket._id,
          type: 'status_changed',
          actor: user.id,
          from: fromStatus,
          to: nextStatus,
          meta: { cause: 'customer_reply' },
        });
      }

      ticket.updatedAt = now;
      await ticket.save({ session });
      await TimelineEvent.create(events, { session });
      replyId = reply._id;
    });
  } finally {
    await session.endSession();
  }

  return Reply.findById(replyId).populate('author', 'email role');
}

async function getReplies(user, ticketId) {
  await findAccessibleTicket(user, ticketId, null, true);
  return Reply.find({ ticketId }).sort({ createdAt: 1, _id: 1 }).populate('author', 'email role');
}

async function getTimeline(user, ticketId) {
  await findAccessibleTicket(user, ticketId, null, true);
  return TimelineEvent.find({ ticketId })
    .sort({ createdAt: 1, _id: 1 })
    .populate('actor', 'email role');
}

module.exports = { addReply, getReplies, getTimeline };

