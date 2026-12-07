const RUNNING_STATUSES = new Set(['new', 'open']);

function timestamp(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return new Date(value).getTime();
  return NaN;
}

function consumedMs(ticket) {
  const value = Number(ticket.slaConsumedMs);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function getElapsedMs(ticket, now = Date.now()) {
  const consumed = consumedMs(ticket);
  if (!RUNNING_STATUSES.has(ticket.status) || ticket.slaRunningSince == null) return consumed;

  const startedAt = timestamp(ticket.slaRunningSince);
  const currentTime = timestamp(now);
  if (!Number.isFinite(startedAt) || !Number.isFinite(currentTime)) return consumed;
  return consumed + Math.max(0, currentTime - startedAt);
}

function transitionSlaClock(ticket, toStatus, now = Date.now()) {
  const currentIsRunning = RUNNING_STATUSES.has(ticket.status);
  const nextIsRunning = RUNNING_STATUSES.has(toStatus);
  const nowMs = timestamp(now);
  let slaConsumedMs = consumedMs(ticket);
  let slaRunningSince = ticket.slaRunningSince ?? null;

  if (currentIsRunning && !nextIsRunning) {
    const startedAt = timestamp(slaRunningSince);
    if (Number.isFinite(startedAt) && Number.isFinite(nowMs)) {
      slaConsumedMs += Math.max(0, nowMs - startedAt);
    }
    slaRunningSince = null;
  } else if (!currentIsRunning && nextIsRunning) {
    slaRunningSince = Number.isFinite(nowMs) ? new Date(nowMs) : null;
  } else if (currentIsRunning && nextIsRunning && slaRunningSince == null) {
    slaRunningSince = Number.isFinite(nowMs) ? new Date(nowMs) : null;
  }

  return { slaConsumedMs, slaRunningSince };
}

module.exports = { RUNNING_STATUSES, getElapsedMs, transitionSlaClock };
