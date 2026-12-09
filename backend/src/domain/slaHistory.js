const { RUNNING_STATUSES } = require('./sla');

function stateForStatus(status) {
  if (RUNNING_STATUSES.has(status)) return 'running';
  if (status === 'pending') return 'paused';
  return 'stopped';
}

function dateValue(value, name) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError(`${name} must be a valid date.`);
  return date;
}

function buildSlaSegments({ createdAt, events = [], now }) {
  const start = dateValue(createdAt, 'createdAt');
  const end = dateValue(now, 'now');
  if (end < start) throw new RangeError('now must not be before createdAt.');

  const changes = events
    .filter((event) => event.type === 'status_changed')
    .map((event, index) => ({
      event,
      at: dateValue(event.createdAt, `events[${index}].createdAt`),
      index,
    }))
    .filter(({ at }) => at >= start && at <= end)
    .sort((left, right) => left.at - right.at || left.index - right.index);

  const segments = [];
  let cursor = start;
  let status = 'new';
  for (const { event, at } of changes) {
    if (at > cursor) segments.push({ from: new Date(cursor), to: new Date(at), state: stateForStatus(status) });
    status = event.to;
    cursor = at;
  }
  if (end > cursor) segments.push({ from: new Date(cursor), to: new Date(end), state: stateForStatus(status) });
  return segments;
}

function sumRunningSegments(segments) {
  return segments.reduce((total, segment) => (
    segment.state === 'running' ? total + Math.max(0, segment.to.getTime() - segment.from.getTime()) : total
  ), 0);
}

module.exports = { stateForStatus, buildSlaSegments, sumRunningSegments };
