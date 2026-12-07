const {
  REOPEN_WINDOW_DAYS,
  isTransitionAllowed,
  getTransitionError,
} = require('../transitions');

const dayMs = 24 * 60 * 60 * 1000;
const closedAt = new Date('2026-12-01T12:00:00.000Z');

describe('ticket transitions', () => {
  test('allows defined lifecycle moves', () => {
    expect(isTransitionAllowed('new', 'open')).toBe(true);
    expect(isTransitionAllowed('open', 'pending')).toBe(true);
    expect(isTransitionAllowed('pending', 'resolved')).toBe(true);
    expect(isTransitionAllowed('resolved', 'closed')).toBe(true);
  });

  test('rejects illegal moves with a readable reason', () => {
    expect(isTransitionAllowed('open', 'closed')).toBe(false);
    expect(getTransitionError('open', 'closed')).toMatch(/Cannot move/);
  });

  test('allows reopening exactly at the reopen-window boundary', () => {
    const now = new Date(closedAt.getTime() + REOPEN_WINDOW_DAYS * dayMs);
    expect(isTransitionAllowed('closed', 'open', { closedAt, now })).toBe(true);
  });

  test('rejects reopening after the reopen window', () => {
    const now = new Date(closedAt.getTime() + REOPEN_WINDOW_DAYS * dayMs + 1);
    expect(isTransitionAllowed('closed', 'open', { closedAt, now })).toBe(false);
  });
});
