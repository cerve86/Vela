import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  NO_ZONES,
  alertFor,
  appleActivityFor,
  athleteZones,
  hasVelaZones,
  paceWords,
  parseWatchSteps,
  readPace,
  readTarget,
  watchPlanFor,
  zoneRows,
  zonesFromVela,
  type AthleteZones,
  type WatchPlanInput,
} from './appleWorkout.ts';

// What intervals.icu shows for a typical runner: LTHR 170, zones as bpm upper bounds,
// threshold pace 4:20/km (3.846 m/s), pace zones as percent of threshold speed.
const ZONES: AthleteZones = athleteZones({
  lthr: 170,
  max_hr: 190,
  hr_zones: [138, 154, 160, 171, 176, 181, 190],
  threshold_pace: 3.846,
  pace_zones: [77.5, 87.7, 94.3, 100, 103.4, 111.5, 999],
});

const run = (watchSteps: string | null, over: Partial<WatchPlanInput> = {}): WatchPlanInput => ({
  sessionId: '6b0d4c1e-0000-4000-8000-000000000001',
  date: '2026-12-08',
  title: 'Intervals',
  discipline: 'run',
  watchSteps,
  dayNotes: null,
  ...over,
});

describe('parseWatchSteps', () => {
  it('reads the help example as warm-up, a repeat and a cool-down', () => {
    const parts = parseWatchSteps('- 10m Z1 HR\n\n6x\n- 1m Z4 HR\n- 2m Z1 HR\n\n- 10m Z1 HR');
    assert.deepEqual(
      parts.map((p) => (p.kind === 'repeat' ? `${p.times}x${p.steps.length}` : 'step')),
      ['step', '6x2', 'step'],
    );
  });

  it('reads durations, distances and the cue before them', () => {
    const [a, b, c, d] = parseWatchSteps(
      '- Strides 20s Z4 HR\n- 1m30s easy\n- 400mtr 5:00/km Pace\n- Long 1.5h Z2 HR',
    ).map((p) => (p.kind === 'step' ? p.step : null));
    assert.equal(a?.cue, 'Strides');
    assert.equal(a?.seconds, 20);
    assert.equal(b?.seconds, 90);
    assert.equal(b?.target, null);
    assert.equal(c?.meters, 400);
    assert.equal(d?.seconds, 5400);
    assert.equal(d?.cue, 'Long');
  });

  it('takes "Main set 6x" as a repeat and a "Warmup" heading as the warm-up', () => {
    const [warm, main] = parseWatchSteps(
      'Warmup\n- 15m Z2 HR\n\nMain set 3x\n- 5m Z4 HR\n- 2m Z2 HR',
    );
    assert.equal(warm?.kind === 'step' && warm.section, 'warmup');
    assert.equal(main?.kind === 'repeat' && main.times, 3);
  });

  it('ends a repeat at the blank line', () => {
    const parts = parseWatchSteps('4x\n- 3m Z4 HR\n- 2m Z1 HR\n\n- 5m Z1 HR');
    assert.equal(parts.length, 2);
    assert.equal(parts[1]?.kind, 'step');
  });
});

describe('readTarget', () => {
  it('knows the targets Vela teaches, and a few more', () => {
    assert.deepEqual(readTarget('Z2 HR'), { kind: 'hrZone', from: 2, to: 2 });
    assert.deepEqual(readTarget('Z2-Z3 HR'), { kind: 'hrZone', from: 2, to: 3 });
    assert.deepEqual(readTarget('75-80% LTHR'), { kind: 'hrPctLthr', from: 75, to: 80 });
    assert.deepEqual(readTarget('70% HR'), { kind: 'hrPctMax', from: 70, to: 70 });
    assert.deepEqual(readTarget('140-150bpm'), { kind: 'bpm', from: 140, to: 150 });
    assert.deepEqual(readTarget('Z2 Pace'), { kind: 'paceZone', from: 2, to: 2 });
    assert.deepEqual(readTarget('85-90% Pace'), { kind: 'pacePct', from: 85, to: 90 });
    assert.deepEqual(readTarget('4:45-4:30/km Pace'), {
      kind: 'pace',
      fastSecPerKm: 270,
      slowSecPerKm: 285,
    });
    assert.equal(readTarget('easy'), null);
  });
});

describe('athleteZones', () => {
  it('keeps values that look like intervals.icu settings, and drops the rest', () => {
    assert.equal(ZONES.lthr, 170);
    assert.equal(ZONES.thresholdSpeed, 3.846);
    const odd = athleteZones({ lthr: 17, hr_zones: [160, 150, 140], threshold_pace: 260 });
    assert.deepEqual(odd, NO_ZONES);
  });
});

describe('zonesFromVela', () => {
  const VELA = { thresholdHr: 170, maxHr: 190, thresholdPaceSecPerKm: 270 };

  it("draws seven heart-rate zones from threshold, Friel's, up to her maximum", () => {
    const z = zonesFromVela(VELA);
    assert.deepEqual(z.hrZones, [144, 152, 161, 169, 175, 181, 190]);
    assert.equal(z.lthr, 170);
    assert.equal(z.maxHr, 190);
  });

  it('runs the top zone 15% past threshold when her maximum is not set, or is too low', () => {
    assert.equal(zonesFromVela({ ...VELA, maxHr: null }).hrZones?.at(-1), 196);
    assert.equal(zonesFromVela({ ...VELA, maxHr: 180 }).hrZones?.at(-1), 196);
  });

  it('turns threshold pace into speed, with pace zones around it', () => {
    const z = zonesFromVela(VELA);
    assert.ok(Math.abs(z.thresholdSpeed! - 1000 / 270) < 1e-9);
    assert.equal(z.paceZones?.length, 7);
    assert.equal(z.paceZones?.[3], 100);
  });

  it('gives the watch the same targets it would get from intervals.icu', () => {
    const z = zonesFromVela(VELA);
    assert.deepEqual(alertFor({ kind: 'hrZone', from: 2, to: 2 }, z, 'running'), {
      kind: 'heartRate',
      min: 145,
      max: 152,
    });
    const z4 = alertFor({ kind: 'paceZone', from: 4, to: 4 }, z, 'running');
    assert.equal(z4?.kind, 'speed');
    assert.ok(z4?.kind === 'speed' && Math.abs(z4.max - 1000 / 270) < 0.01);
  });

  it('keeps what is set and leaves the rest to the watch', () => {
    const hrOnly = zonesFromVela({ thresholdHr: 165, maxHr: null, thresholdPaceSecPerKm: null });
    assert.equal(hrOnly.thresholdSpeed, null);
    assert.equal(hrOnly.paceZones, null);
    assert.equal(hrOnly.hrZones?.length, 7);
    const paceOnly = zonesFromVela({ thresholdHr: null, maxHr: null, thresholdPaceSecPerKm: 300 });
    assert.equal(paceOnly.hrZones, null);
    assert.deepEqual(zonesFromVela(null), NO_ZONES);
  });

  it('knows when the coach has set any of them', () => {
    assert.equal(hasVelaZones(VELA), true);
    assert.equal(
      hasVelaZones({ thresholdHr: null, maxHr: 188, thresholdPaceSecPerKm: null }),
      true,
    );
    assert.equal(
      hasVelaZones({ thresholdHr: null, maxHr: null, thresholdPaceSecPerKm: null }),
      false,
    );
    assert.equal(hasVelaZones(null), false);
  });
});

describe('zoneRows', () => {
  it('reads her zones as a coach would: bpm, and pace slow to fast', () => {
    const rows = zoneRows(
      zonesFromVela({ thresholdHr: 170, maxHr: 190, thresholdPaceSecPerKm: 270 }),
    );
    assert.deepEqual(rows.hr[0], { zone: 'Z1', range: 'under 145 bpm' });
    assert.deepEqual(rows.hr[1], { zone: 'Z2', range: '145–152 bpm' });
    assert.deepEqual(rows.hr[6], { zone: 'Z7', range: '182–190 bpm' });
    assert.deepEqual(rows.pace[0], { zone: 'Z1', range: 'slower than 5:48 /km' });
    assert.deepEqual(rows.pace[3], { zone: 'Z4', range: '4:46–4:30 /km' });
    assert.deepEqual(rows.pace[6], { zone: 'Z7', range: 'faster than 4:02 /km' });
    assert.deepEqual(zoneRows(NO_ZONES), { hr: [], pace: [] });
  });
});

describe('readPace and paceWords', () => {
  it('reads a pace the way a coach types it', () => {
    for (const t of ['4:30', '4:30/km', '4:30 /km', '4.30', '270']) assert.equal(readPace(t), 270);
    for (const t of ['4:75', 'easy', '', '0:00', '4']) assert.equal(readPace(t), null);
  });

  it('writes one back', () => {
    assert.equal(paceWords(270), '4:30');
    assert.equal(paceWords(305.6), '5:06');
  });
});

describe('alertFor', () => {
  it('turns zones and percentages into bpm with her own numbers', () => {
    assert.deepEqual(alertFor({ kind: 'hrZone', from: 2, to: 2 }, ZONES, 'running'), {
      kind: 'heartRate',
      min: 139,
      max: 154,
    });
    assert.deepEqual(alertFor({ kind: 'hrPctLthr', from: 75, to: 80 }, ZONES, 'running'), {
      kind: 'heartRate',
      min: 128,
      max: 136,
    });
  });

  it('turns pace into speed, with a little room around a single pace', () => {
    const a = alertFor({ kind: 'pace', fastSecPerKm: 300, slowSecPerKm: 300 }, NO_ZONES, 'running');
    assert.deepEqual(a, { kind: 'speed', min: 3.267, max: 3.4 });
    const z = alertFor({ kind: 'paceZone', from: 4, to: 4 }, ZONES, 'running');
    assert.deepEqual(z, { kind: 'speed', min: 3.627, max: 3.846 });
  });

  it('falls back to the watch’s own zone only for a plain heart-rate zone', () => {
    assert.deepEqual(alertFor({ kind: 'hrZone', from: 2, to: 2 }, NO_ZONES, 'running'), {
      kind: 'heartRateZone',
      zone: 2,
    });
    assert.equal(alertFor({ kind: 'hrPctLthr', from: 75, to: 80 }, NO_ZONES, 'running'), null);
    assert.equal(alertFor({ kind: 'paceZone', from: 2, to: 2 }, NO_ZONES, 'running'), null);
  });

  it('leaves pace off a ride', () => {
    const pace = { kind: 'pace', fastSecPerKm: 300, slowSecPerKm: 300 } as const;
    assert.equal(alertFor(pace, ZONES, 'cycling'), null);
  });
});

describe('appleActivityFor', () => {
  it('sends runs, rides, walks and hikes, and nothing else', () => {
    assert.deepEqual(appleActivityFor('run', 'Long run'), {
      activity: 'running',
      location: 'outdoor',
    });
    assert.deepEqual(appleActivityFor('run', 'Treadmill tempo'), {
      activity: 'running',
      location: 'indoor',
    });
    assert.deepEqual(appleActivityFor('cross', 'Zwift endurance'), {
      activity: 'cycling',
      location: 'indoor',
    });
    assert.equal(appleActivityFor('cross', 'Pool swim'), null);
    assert.equal(appleActivityFor('strength', 'Gym day 1'), null);
  });
});

describe('watchPlanFor', () => {
  it('builds warm-up, work and recovery, and cool-down from the steps', () => {
    const plan = watchPlanFor(
      run('- 10m Z1 HR\n\n6x\n- 1m Z4 HR\n- 2m Z1 HR\n\n- 10m Z1 HR'),
      ZONES,
    );
    assert.ok(plan);
    const w = plan.workout;
    assert.deepEqual(w.warmup?.goal, { kind: 'time', seconds: 600 });
    assert.deepEqual(w.warmup?.alert, { kind: 'heartRate', min: 97, max: 138 });
    assert.equal(w.blocks.length, 1);
    assert.equal(w.blocks[0]?.iterations, 6);
    assert.deepEqual(
      w.blocks[0]?.steps.map((s) => [s.purpose, s.goal.kind === 'time' && s.goal.seconds]),
      [
        ['work', 60],
        ['recovery', 120],
      ],
    );
    assert.deepEqual(w.blocks[0]?.steps[0]?.alert, { kind: 'heartRate', min: 161, max: 171 });
    assert.ok(w.cooldown);
    assert.equal(plan.id, '6b0d4c1e-0000-4000-8000-000000000001');
    assert.equal(plan.guided, true);
    assert.deepEqual(plan.dropped, []);
  });

  it('says which targets it left off', () => {
    const plan = watchPlanFor(run('- 20m 75-80% LTHR\n- 5m Z2 Pace'), NO_ZONES);
    assert.deepEqual(plan?.dropped, ['75-80% LTHR', 'Z2 Pace']);
    assert.equal(plan?.workout.warmup?.alert, null);
  });

  it('sends a run without steps as one timed step, or an open one', () => {
    const timed = watchPlanFor(run(null, { dayNotes: '45 min · easy\nTalk test' }), ZONES);
    assert.deepEqual(timed?.workout.blocks, [
      {
        iterations: 1,
        steps: [
          { purpose: 'work', goal: { kind: 'time', seconds: 2700 }, alert: null, name: null },
        ],
      },
    ]);
    assert.equal(timed?.guided, false);
    const open = watchPlanFor(run(null), ZONES);
    assert.deepEqual(open?.workout.blocks[0]?.steps[0]?.goal, { kind: 'open' });
  });

  it('keeps a single step as the session, not a warm-up', () => {
    const plan = watchPlanFor(run('- 45m Z2 HR'), ZONES);
    assert.equal(plan?.workout.warmup, null);
    assert.equal(plan?.workout.blocks[0]?.steps[0]?.purpose, 'work');
  });

  it('sends nothing for a gym day, and a new date is a new signature', () => {
    assert.equal(watchPlanFor(run('- 10m Z1 HR', { discipline: 'strength' }), ZONES), null);
    const a = watchPlanFor(run('- 45m Z2 HR'), ZONES);
    const b = watchPlanFor(run('- 45m Z2 HR', { date: '2026-12-09' }), ZONES);
    assert.notEqual(a?.signature, b?.signature);
  });
});
