const { buildSlaSegments, sumRunningSegments } = require('../slaHistory');

describe('buildSlaSegments', () => {
  test('reconstructs running time around a Pending period and reopen', () => {
    const createdAt = new Date('2026-12-09T10:00:00.000Z');
    const events = [
      { type: 'status_changed', from: 'new', to: 'open', createdAt: new Date('2026-12-09T10:05:00.000Z') },
      { type: 'status_changed', from: 'open', to: 'pending', createdAt: new Date('2026-12-09T11:00:00.000Z') },
      { type: 'status_changed', from: 'pending', to: 'open', createdAt: new Date('2026-12-09T13:00:00.000Z') },
      { type: 'status_changed', from: 'open', to: 'resolved', createdAt: new Date('2026-12-09T14:00:00.000Z') },
    ];

    const segments = buildSlaSegments({ createdAt, events, now: new Date('2026-12-09T15:30:00.000Z') });

    expect(segments.map(({ state }) => state)).toEqual(['running', 'running', 'paused', 'running', 'stopped']);
    expect(sumRunningSegments(segments)).toBe(2 * 60 * 60 * 1000);
  });

  test('ignores non-status events and status events outside the ticket lifetime', () => {
    const segments = buildSlaSegments({
      createdAt: new Date('2026-12-09T10:00:00.000Z'),
      events: [
        { type: 'reply_added', createdAt: new Date('2026-12-09T10:10:00.000Z'), to: 'pending' },
        { type: 'status_changed', createdAt: new Date('2026-12-09T09:00:00.000Z'), to: 'pending' },
      ],
      now: new Date('2026-12-09T11:00:00.000Z'),
    });

    expect(segments).toEqual([{ from: new Date('2026-12-09T10:00:00.000Z'), to: new Date('2026-12-09T11:00:00.000Z'), state: 'running' }]);
  });
});
