import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  effortOf,
  isRunType,
  kmWords,
  loadWeeks,
  longRunTargetKm,
  runningWeeks,
  weekStartOf,
} from './training.ts';

// Friday 4 December 2026; its week starts Monday 30 November.
const TODAY = '2026-12-04';

describe('weekStartOf', () => {
  it('is the Monday on or before the day', () => {
    assert.equal(weekStartOf('2026-12-04'), '2026-11-30');
    assert.equal(weekStartOf('2026-11-30'), '2026-11-30');
    assert.equal(weekStartOf('2026-12-06'), '2026-11-30'); // Sunday belongs to the week before
  });
});

describe('isRunType', () => {
  it('counts runs from Strava and intervals.icu, and not walks', () => {
    assert.equal(isRunType('Run'), true);
    assert.equal(isRunType('TrailRun'), true);
    assert.equal(isRunType('VirtualRun'), true);
    assert.equal(isRunType('Walk'), false);
    assert.equal(isRunType('Ride'), false);
    assert.equal(isRunType(null), false);
  });
});

describe('effortOf', () => {
  it('keeps a logged effort and drops "not rated"', () => {
    assert.equal(effortOf(7), 7);
    assert.equal(effortOf('6.46'), 6.5);
    assert.equal(effortOf(12), 10);
    assert.equal(effortOf(0), null);
    assert.equal(effortOf(null), null);
    assert.equal(effortOf(''), null);
  });
});

describe('runningWeeks', () => {
  it('is eight Monday weeks, this week last and marked current', () => {
    const w = runningWeeks([], TODAY);
    assert.equal(w.length, 8);
    assert.equal(w[7]!.weekStart, '2026-11-30');
    assert.equal(w[7]!.current, true);
    assert.equal(w[0]!.weekStart, '2026-10-12');
    assert.equal(w[0]!.current, false);
  });

  it('sums each week and keeps its longest run', () => {
    const w = runningWeeks(
      [
        { date: '2026-11-24', km: 8 },
        { date: '2026-11-29', km: 16.5 }, // Sunday: still last week
        { date: '2026-12-01', km: 5 },
        { date: '2026-12-03', km: 10 },
      ],
      TODAY,
    );
    assert.equal(w[6]!.km, 24.5);
    assert.equal(w[6]!.longest, 16.5);
    assert.equal(w[7]!.km, 15);
    assert.equal(w[7]!.longest, 10);
  });

  it('leaves out runs after today, before the window, and without a distance', () => {
    const w = runningWeeks(
      [
        { date: '2026-12-05', km: 30 },
        { date: '2026-09-01', km: 12 },
        { date: '2026-12-02', km: 0 },
      ],
      TODAY,
    );
    assert.equal(
      w.reduce((s, x) => s + x.km, 0),
      0,
    );
  });
});

describe('loadWeeks', () => {
  it('waits for three sessions with both an effort and minutes', () => {
    const rows = [
      { date: '2026-12-01', rpe: 6, minutes: 50 },
      { date: '2026-12-02', rpe: 4, minutes: null }, // no timer: doesn't count
      { date: '2026-12-03', rpe: null, minutes: 40 }, // no effort: doesn't count
      { date: '2026-11-25', rpe: 7, minutes: 60 },
    ];
    assert.equal(loadWeeks(rows, TODAY), null);
  });

  it('sums effort × minutes by week, six weeks, this week last', () => {
    const w = loadWeeks(
      [
        { date: '2026-11-24', rpe: 5, minutes: 40 },
        { date: '2026-11-26', rpe: 8, minutes: 30 },
        { date: '2026-12-01', rpe: 6.5, minutes: 45 },
      ],
      TODAY,
    );
    assert.ok(w);
    assert.equal(w.length, 6);
    assert.equal(w[5]!.current, true);
    assert.equal(w[5]!.load, 293); // 292.5, rounded
    assert.equal(w[5]!.sessions, 1);
    assert.equal(w[4]!.load, 440);
    assert.equal(w[4]!.sessions, 2);
  });

  it('counts only sessions inside the six weeks toward the wait', () => {
    const rows = [
      { date: '2026-10-01', rpe: 5, minutes: 40 },
      { date: '2026-10-02', rpe: 5, minutes: 40 },
      { date: '2026-12-01', rpe: 5, minutes: 40 },
    ];
    assert.equal(loadWeeks(rows, TODAY), null);
  });
});

describe('longRunTargetKm', () => {
  it('draws 21.1 km for a half marathon, by the race or the goal', () => {
    assert.equal(longRunTargetKm('Milano Half', null), 21.1);
    assert.equal(longRunTargetKm(null, 'Run a 21k in spring'), 21.1);
    assert.equal(longRunTargetKm('City marathon', 'sub 4'), null);
    assert.equal(longRunTargetKm(null, null), null);
  });
});

describe('kmWords', () => {
  it('keeps one decimal under ten', () => {
    assert.equal(kmWords(7.46), '7.5 km');
    assert.equal(kmWords(18.4), '18 km');
  });
});
