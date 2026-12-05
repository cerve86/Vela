import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deriveMilestones, type MilestoneInput } from './milestones.ts';

const days = (from: string, n: number): string[] =>
  Array.from({ length: n }, (_, i) => {
    const [y, m, d] = from.split('-').map(Number);
    const dt = new Date(y!, m! - 1, d! + i);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  });

const input = (over: Partial<MilestoneInput>): MilestoneInput => ({
  sessions: [],
  fuelDays: [],
  foodLog: true,
  today: '2026-12-05',
  ...over,
});

const fuel = (over: Partial<MilestoneInput>) =>
  deriveMilestones(input(over)).find((m) => m.key === 'fuel-week');

describe('fuel milestone', () => {
  it('is not shown without a food log', () => {
    const ms = deriveMilestones(input({ foodLog: false, fuelDays: days('2026-11-20', 10) }));
    assert.deepEqual(
      ms.map((m) => m.key),
      ['first-full-week', 'pain-under-three'],
    );
  });

  it('stays earned after a missed day', () => {
    // Seven days in November, then nothing for a week.
    const m = fuel({ fuelDays: days('2026-11-20', 7) });
    assert.equal(m?.earned, true);
    assert.equal(m?.earnedOn, '2026-11-26');
    assert.equal(m?.label, 'Earned');
  });

  it('dates it by the first run of seven, not a later one', () => {
    const m = fuel({ fuelDays: [...days('2026-11-01', 8), ...days('2026-11-20', 9)] });
    assert.equal(m?.earnedOn, '2026-11-07');
  });

  it('counts the run under way, from yesterday when today is still empty', () => {
    assert.equal(fuel({ fuelDays: days('2026-11-30', 5) })?.label, 'Day 5 of 7');
    assert.equal(fuel({ fuelDays: days('2026-11-28', 3) })?.label, 'Not started');
  });

  it('does not count six days with a gap as seven', () => {
    const m = fuel({ fuelDays: [...days('2026-11-20', 3), ...days('2026-11-24', 4)] });
    assert.equal(m?.earned, false);
  });
});
