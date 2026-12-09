const { canActOnTicket } = require('./permissions');
const { getTransitionError } = require('./transitions');
const { RUNNING_STATUSES, transitionSlaClock } = require('./sla');

function denied(reason, status) {
  return { ok: false, reason, status, clockEffect: null };
}

function evaluateStatusChange({ user, ticket, toStatus, now }) {
  if (now === undefined) throw new TypeError('now is required to evaluate a status change.');
  if (!canActOnTicket(user, ticket)) {
    return denied('You cannot access or update this ticket.', 403);
  }
  if (ticket.archived) {
    return denied('Archived tickets must be restored before they can be changed.', 409);
  }
  if (toStatus === 'closed' && user.role !== 'supervisor') {
    return denied('Only supervisors can close tickets.', 403);
  }

  const reason = getTransitionError(ticket.status, toStatus, { closedAt: ticket.closedAt, now });
  if (reason) return denied(reason, 409);

  const clock = transitionSlaClock(ticket, toStatus, now);
  const wasRunning = RUNNING_STATUSES.has(ticket.status);
  const willRun = RUNNING_STATUSES.has(toStatus);
  const action = wasRunning
    ? (willRun ? 'runs' : 'pauses')
    : (willRun ? 'resumes' : 'stopped');

  return {
    ok: true,
    reason: null,
    status: null,
    clockEffect: {
      slaConsumedMs: clock.slaConsumedMs,
      slaRunningSince: clock.slaRunningSince,
      running: willRun,
      action,
      clearAlertAcknowledgement: toStatus === 'open',
    },
  };
}

module.exports = { evaluateStatusChange };
