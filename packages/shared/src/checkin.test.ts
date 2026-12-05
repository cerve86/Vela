import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  checkinAnswered,
  checkinKeys,
  checkinRead,
  checkinReadiness,
  freshnessFromCheckin,
  lastSessionFromRpe,
  wellnessFromCheckins,
  type CheckinAnswers,
} from './checkin.ts';
import { readinessGate } from './planCore.ts';

const ALL = checkinKeys(false);
const REST = checkinKeys(true);
const ok: CheckinAnswers = { sleep: 1, legs: 1, energy: 1, last_session: 1 };

describe('the check-in', () => {
  it('asks four questions on a training day and two on a rest day', () => {
    assert.deepEqual(ALL, ['sleep', 'legs', 'energy', 'last_session']);
    assert.deepEqual(REST, ['sleep', 'energy']);
    assert.equal(checkinAnswered({ sleep: 2, energy: 0 }, REST), true);
    assert.equal(checkinAnswered({ sleep: 2, energy: 0 }, ALL), false);
  });

  it('treats the companion’s -1 as not answered', () => {
    const st = { sleep: 2, legs: -1, energy: 2, last_session: 2 } as unknown as CheckinAnswers;
    assert.equal(checkinAnswered(st, ALL), false);
  });

  it('is Good to go on an ordinary morning, and says why when it is not', () => {
    assert.equal(checkinRead(ok, ALL).band, 'go');
    const r = checkinRead({ ...ok, sleep: 0 }, ALL);
    assert.equal(r.band, 'ease');
    assert.deepEqual(r.reasons, ['sleep was short']);
  });

  it('is Keep it easy with three lows, or two on a low morning', () => {
    assert.equal(checkinRead({ sleep: 0, legs: 0, energy: 0, last_session: 2 }, ALL).band, 'easy');
    // Two lows, 3 of 8: low overall.
    assert.equal(checkinRead({ sleep: 0, legs: 0, energy: 1, last_session: 2 }, ALL).band, 'easy');
    // Two lows, 4 of 8: not low overall.
    assert.equal(checkinRead({ sleep: 0, legs: 0, energy: 2, last_session: 2 }, ALL).band, 'ease');
  });

  it('does not count a hard session after a planned hard one', () => {
    const a = { ...ok, last_session: 0 } as CheckinAnswers;
    assert.equal(checkinRead(a, ALL).band, 'ease');
    assert.equal(checkinRead(a, ALL, { prevHard: true }).band, 'go');
  });

  it('only asks about sleep and energy on a rest day', () => {
    assert.equal(checkinRead({ sleep: 1, legs: 0, energy: 1 }, REST).band, 'go');
  });

  it('lets a firm HRV read make it gentler, never harder', () => {
    const rest = { stance: 'rest' as const, firm: true };
    const ease = { stance: 'ease' as const, firm: true };
    assert.equal(checkinRead(ok, ALL, { hrv: rest }).band, 'easy');
    assert.equal(checkinRead(ok, ALL, { hrv: rest }).felt, 'go');
    assert.equal(checkinRead(ok, ALL, { hrv: ease }).band, 'ease');
    assert.deepEqual(checkinRead(ok, ALL, { hrv: ease }).reasons, [
      'your HRV trend is asking for a little less',
    ]);
    // A hint, not a firm read: unchanged.
    assert.equal(checkinRead(ok, ALL, { hrv: { stance: 'rest', firm: false } }).band, 'go');
    // Push never lifts a low morning.
    assert.equal(
      checkinRead({ ...ok, sleep: 0 }, ALL, { hrv: { stance: 'push', firm: true } }).band,
      'ease',
    );
  });

  it('turns the answers into readiness, never brighter than the suggestion', () => {
    assert.equal(checkinReadiness({ sleep: 2, legs: 2, energy: 2, last_session: 2 }, ALL, 'go'), 4);
    assert.equal(checkinReadiness(ok, ALL, 'go'), 2);
    assert.equal(
      checkinReadiness({ sleep: 2, legs: 2, energy: 2, last_session: 2 }, ALL, 'ease'),
      2,
    );
    assert.equal(
      checkinReadiness({ sleep: 2, legs: 2, energy: 2, last_session: 2 }, ALL, 'easy'),
      1,
    );
  });

  it('reads the effort she logged as how the last session felt', () => {
    assert.equal(lastSessionFromRpe(8), 0);
    assert.equal(lastSessionFromRpe(5), 1);
    assert.equal(lastSessionFromRpe(2), 2);
  });
});

describe('the session gate, started from the check-in', () => {
  it('lands in the tier the suggestion described, and never in held', () => {
    for (const r of [2, 3, 4] as const)
      assert.equal(readinessGate(freshnessFromCheckin('go', r)), 'planned');
    assert.equal(readinessGate(freshnessFromCheckin('ease', 2)), 'reduced');
    assert.equal(readinessGate(freshnessFromCheckin('easy', 0)), 'reduced');
  });
});

describe('the weekly questions, filled in from the check-ins', () => {
  it('needs two days of an answer', () => {
    assert.deepEqual(wellnessFromCheckins([{ sleep: 0 }]), {});
  });

  it('reads an ordinary week as good, and leaves very poor for her to choose', () => {
    const week: CheckinAnswers[] = [ok, ok, ok];
    assert.deepEqual(wellnessFromCheckins(week), { sleep: 2, fatigue: 2, soreness: 2 });
    const great: CheckinAnswers[] = [
      { sleep: 2, energy: 2, legs: 2 },
      { sleep: 2, energy: 2, legs: 2 },
    ];
    assert.deepEqual(wellnessFromCheckins(great), { sleep: 1, fatigue: 1, soreness: 1 });
    const rough: CheckinAnswers[] = [
      { sleep: 0, energy: 0, legs: 0 },
      { sleep: 0, energy: 0, legs: 0 },
    ];
    assert.deepEqual(wellnessFromCheckins(rough), { sleep: 4, fatigue: 4, soreness: 4 });
  });

  it('averages a mixed week', () => {
    // Sleep: Rough and OK, 0.5 → 3 (OK).
    assert.equal(wellnessFromCheckins([{ sleep: 0 }, { sleep: 1 }]).sleep, 3);
    // Legs only on training days: the rest days don't count against it.
    assert.equal(wellnessFromCheckins([{ legs: 2 }, { sleep: 1 }, { legs: 2 }]).soreness, 1);
  });
});
