const { evaluateStatusChange } = require('../statusChange');
const DAY_MS = 24 * 60 * 60 * 1000;

const now = new Date('2026-12-09T12:00:00.000Z');
const agent = { id: 'agent-1', role: 'agent' };
const supervisor = { id: 'supervisor-1', role: 'supervisor' };

function ticket(overrides = {}) {
  return {
    status: 'open',
    priority: 'medium',
    archived: false,
    assignee: agent.id,
    collaborators: [],
    slaConsumedMs: 1_000,
    slaRunningSince: new Date(now.getTime() - 10_000),
    closedAt: null,
    slaAlertAcknowledgedAt: new Date(now.getTime() - 60_000),
    ...overrides,
  };
}

describe('evaluateStatusChange', () => {
  test('rejects an illegal move with a conflict reason', () => {
    const result = evaluateStatusChange({ user: supervisor, ticket: ticket(), toStatus: 'closed', now });

    expect(result).toMatchObject({
      ok: false,
      reason: 'Cannot move a ticket from open to closed.',
      status: 409,
      clockEffect: null,
    });
  });

  test('allows reopen exactly at the reopen-window boundary and rejects one millisecond beyond it', () => {
    const closedAt = new Date(now.getTime() - 7 * DAY_MS);
    const result = evaluateStatusChange({
      user: supervisor,
      ticket: ticket({ status: 'closed', closedAt, slaRunningSince: null }),
      toStatus: 'open',
      now,
    });
    const expired = evaluateStatusChange({
      user: supervisor,
      ticket: ticket({ status: 'closed', closedAt: new Date(closedAt.getTime() - 1), slaRunningSince: null }),
      toStatus: 'open',
      now,
    });

    expect(result.ok).toBe(true);
    expect(result.clockEffect).toMatchObject({
      slaConsumedMs: 1_000,
      slaRunningSince: now,
      running: true,
      action: 'resumes',
      clearAlertAcknowledgement: true,
    });
    expect(expired).toMatchObject({ ok: false, status: 409, clockEffect: null });
  });

  test('pauses the clock and accumulates elapsed time on pending', () => {
    const startedAt = new Date(now.getTime() - 10_000);
    const result = evaluateStatusChange({
      user: agent,
      ticket: ticket({ slaRunningSince: startedAt }),
      toStatus: 'pending',
      now,
    });

    expect(result.ok).toBe(true);
    expect(result.clockEffect).toMatchObject({
      slaConsumedMs: 11_000,
      slaRunningSince: null,
      running: false,
      action: 'pauses',
      clearAlertAcknowledgement: false,
    });
  });

  test('resumes the clock when a customer reply returns pending to open without double counting', () => {
    const result = evaluateStatusChange({
      user: agent,
      ticket: ticket({ status: 'pending', slaConsumedMs: 11_000, slaRunningSince: null }),
      toStatus: 'open',
      now,
    });

    expect(result.ok).toBe(true);
    expect(result.clockEffect).toMatchObject({
      slaConsumedMs: 11_000,
      slaRunningSince: now,
      running: true,
      action: 'resumes',
      clearAlertAcknowledgement: true,
    });
  });

  test('rejects an agent without access before evaluating the transition', () => {
    const result = evaluateStatusChange({
      user: { id: 'agent-2', role: 'agent' },
      ticket: ticket(),
      toStatus: 'pending',
      now,
    });

    expect(result).toMatchObject({
      ok: false,
      reason: 'You cannot access or update this ticket.',
      status: 403,
      clockEffect: null,
    });
  });
});
