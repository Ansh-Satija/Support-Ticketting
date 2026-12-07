const REOPEN_WINDOW_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const ALLOWED_TRANSITIONS = Object.freeze({
  new: Object.freeze(['open']),
  open: Object.freeze(['pending', 'resolved']),
  pending: Object.freeze(['open', 'resolved']),
  resolved: Object.freeze(['closed', 'open']),
  closed: Object.freeze(['open']),
});

function timestamp(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return new Date(value).getTime();
  return NaN;
}

function isTransitionAllowed(fromStatus, toStatus, options = {}) {
  if (!ALLOWED_TRANSITIONS[fromStatus]?.includes(toStatus)) return false;
  if (fromStatus !== 'closed') return true;

  const closedAt = timestamp(options.closedAt);
  const now = timestamp(options.now === undefined ? Date.now() : options.now);
  const reopenWindowDays = options.reopenWindowDays === undefined
    ? REOPEN_WINDOW_DAYS
    : options.reopenWindowDays;

  if (!Number.isFinite(closedAt) || !Number.isFinite(now)) return false;
  if (!Number.isFinite(reopenWindowDays) || reopenWindowDays < 0) return false;

  const elapsed = now - closedAt;
  return elapsed >= 0 && elapsed <= reopenWindowDays * DAY_MS;
}

function getTransitionError(fromStatus, toStatus, options = {}) {
  if (isTransitionAllowed(fromStatus, toStatus, options)) return null;
  if (fromStatus === 'closed' && toStatus === 'open') {
    return `A closed ticket can only be reopened within ${options.reopenWindowDays ?? REOPEN_WINDOW_DAYS} days of closing.`;
  }
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_TRANSITIONS, fromStatus)) {
    return `Unknown ticket status: ${fromStatus}.`;
  }
  return `Cannot move a ticket from ${fromStatus} to ${toStatus}.`;
}

module.exports = {
  ALLOWED_TRANSITIONS,
  REOPEN_WINDOW_DAYS,
  isTransitionAllowed,
  getTransitionError,
};
