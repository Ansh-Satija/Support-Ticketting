const RUNNING_STATUSES = new Set(['new', 'open']);
const ALERT_STATUSES = new Set(['new', 'open', 'pending']);
const SLA_TARGET_MS = Object.freeze({ urgent: 60 * 60 * 1000, high: 4 * 60 * 60 * 1000, medium: 8 * 60 * 60 * 1000, low: 24 * 60 * 60 * 1000 });
const AT_RISK_RATIO = 0.8;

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

function getSlaAlert(ticket, now = Date.now()) {
  const targetMs = SLA_TARGET_MS[ticket.priority];
  if (!targetMs || !ALERT_STATUSES.has(ticket.status)) return null;
  const elapsedMs = getElapsedMs(ticket, now);
  if (elapsedMs < targetMs * AT_RISK_RATIO) return null;
  return { alertType: elapsedMs >= targetMs ? 'breached' : 'at_risk', elapsedMs, targetMs };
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

module.exports = { RUNNING_STATUSES, ALERT_STATUSES, SLA_TARGET_MS, AT_RISK_RATIO, getElapsedMs, getSlaAlert, transitionSlaClock };

