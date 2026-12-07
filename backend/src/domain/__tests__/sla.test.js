const { getElapsedMs, transitionSlaClock } = require('../sla');

const at = (seconds) => new Date(`2026-12-01T00:00:${String(seconds).padStart(2, '0')}.000Z`);

describe('SLA clock', () => {
  test('pauses on pending and folds running time into consumed time', () => {
    const running = {
      status: 'open',
      slaConsumedMs: 500,
      slaRunningSince: at(10),
    };
    const paused = transitionSlaClock(running, 'pending', at(20));

    expect(paused.slaConsumedMs).toBe(10_500);
    expect(paused.slaRunningSince).toBeNull();
    expect(getElapsedMs({ status: 'pending', ...paused }, at(50))).toBe(10_500);
  });

  test('resumes on open from the resume time', () => {
    const resumed = transitionSlaClock(
      { status: 'pending', slaConsumedMs: 10_500, slaRunningSince: null },
      'open',
      at(40)
    );

    expect(resumed.slaConsumedMs).toBe(10_500);
    expect(resumed.slaRunningSince).toEqual(at(40));
    expect(getElapsedMs({ status: 'open', ...resumed }, at(45))).toBe(15_500);
  });

  test('does not double count time already folded into consumed time', () => {
    const afterPause = transitionSlaClock(
      { status: 'open', slaConsumedMs: 0, slaRunningSince: at(5) },
      'pending',
      at(15)
    );
    const whilePaused = getElapsedMs({ status: 'pending', ...afterPause }, at(25));

    expect(whilePaused).toBe(10_000);
    expect(getElapsedMs({ status: 'pending', ...afterPause }, at(35))).toBe(10_000);
  });
});
