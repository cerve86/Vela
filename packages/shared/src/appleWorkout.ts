/**
 * Sessions to an Apple Watch.
 *
 * A programme day's watch steps are written in intervals.icu's workout text ("- 10m Z2 HR",
 * "6x", "- 1m Z4 HR"), the same text that reaches a Garmin, Coros or Suunto through
 * intervals.icu. intervals.icu can't reach an Apple Watch, so the Vela iPhone app schedules
 * the session there itself with Apple's WorkoutKit. This file is the translation, in plain
 * data the app hands to its Swift module (apps/mobile/modules/vela-watch):
 *
 *   watch steps ─ parseWatchSteps ─▶ parts (steps and repeats, targets as written)
 *               ─ appleWorkoutFor ─▶ warm-up, blocks of work and recovery, cool-down, with
 *                                    each target as an alert in bpm or metres per second
 *
 * Targets are turned into numbers with the athlete's own zones from intervals.icu when Vela
 * has them. A target that can't be turned into a number honestly is left off (the step is
 * still timed) rather than guessed: a watch nagging her into the wrong zone is worse than a
 * watch that only counts down. The one fallback is a plain heart-rate zone ("Z2 HR") with no
 * zones on file, which goes to the watch as its own zone 2.
 */
// Self-contained on purpose: node's test runner loads this file as it is, and can't follow
// an extensionless import to a sibling.

/** "60 min · 8.1 km" on a day's first line of notes, as seconds (as intervalsPush reads it). */
function minutesInNotes(notes: string | null): number | null {
  const first = notes?.trim().split(/\r?\n/)[0] ?? '';
  const m = /^(\d{1,3})\s*min\b/i.exec(first);
  const min = m ? Number(m[1]) : 0;
  return min > 0 && min <= 600 ? min * 60 : null;
}

/** cyrb53 in base 36: a change detector, not a secret. */
function fingerprint(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/* ============ reading the text ============ */

export type WatchTarget =
  /** "Z2 HR", "Z2-Z3 HR": intervals.icu heart-rate zones. */
  | { kind: 'hrZone'; from: number; to: number }
  /** "75-80% LTHR": percent of threshold heart rate. */
  | { kind: 'hrPctLthr'; from: number; to: number }
  /** "70% HR": percent of max heart rate. */
  | { kind: 'hrPctMax'; from: number; to: number }
  /** "140-150bpm": beats per minute. */
  | { kind: 'bpm'; from: number; to: number }
  /** "Z2 Pace": intervals.icu pace zones. */
  | { kind: 'paceZone'; from: number; to: number }
  /** "80-85% Pace": percent of threshold pace, as speed (more is faster). */
  | { kind: 'pacePct'; from: number; to: number }
  /** "5:00/km Pace", "4:30-4:45/km": seconds per km, the faster end first. */
  | { kind: 'pace'; fastSecPerKm: number; slowSecPerKm: number };

export interface WatchStep {
  /** Words before the duration: "Strides" in "- Strides 20s Z4 HR". */
  cue: string | null;
  seconds: number | null;
  meters: number | null;
  target: WatchTarget | null;
  /** The target as written, when it was there but not understood. */
  unreadTarget: string | null;
}

export type WatchPart =
  | { kind: 'step'; step: WatchStep; section: 'warmup' | 'cooldown' | null }
  | { kind: 'repeat'; times: number; steps: WatchStep[] };

const REPEAT_LINE = /^(?:.*\s)?(\d{1,2})\s*x$/i;
const DURATION = /^(?:(\d+(?:\.\d+)?)h)?(?:(\d+)m)?(?:(\d+)s)?$/i;
const MINUTES_WORD = /^(\d+)\s*min$/i;
const DISTANCE = /^(\d+(?:\.\d+)?)(km|mtr|mi)$/i;

function readGoal(token: string): { seconds: number } | { meters: number } | null {
  const min = MINUTES_WORD.exec(token);
  if (min) return { seconds: Number(min[1]) * 60 };
  const d = DURATION.exec(token);
  if (d && (d[1] || d[2] || d[3])) {
    const seconds = Number(d[1] ?? 0) * 3600 + Number(d[2] ?? 0) * 60 + Number(d[3] ?? 0);
    return seconds > 0 ? { seconds } : null;
  }
  const km = DISTANCE.exec(token);
  if (km) {
    const n = Number(km[1]);
    const unit = (km[2] ?? '').toLowerCase();
    const meters = unit === 'km' ? n * 1000 : unit === 'mi' ? n * 1609.344 : n;
    return meters > 0 ? { meters } : null;
  }
  return null;
}

const NUM = '(\\d+(?:\\.\\d+)?)';
const pair = (a: string | undefined, b: string | undefined) => {
  const x = Number(a);
  const y = b === undefined ? x : Number(b);
  return { from: Math.min(x, y), to: Math.max(x, y) };
};

/** A target as written after the duration, or null when there is none or it isn't known. */
export function readTarget(text: string): WatchTarget | null {
  const t = text.trim();
  if (!t) return null;
  let m = /\bZ(\d)(?:\s*-\s*Z?(\d))?\s*HR\b/i.exec(t);
  if (m) return { kind: 'hrZone', ...pair(m[1], m[2]) };
  m = new RegExp(`${NUM}(?:\\s*-\\s*${NUM})?\\s*%\\s*LTHR\\b`, 'i').exec(t);
  if (m) return { kind: 'hrPctLthr', ...pair(m[1], m[2]) };
  m = new RegExp(`${NUM}(?:\\s*-\\s*${NUM})?\\s*%\\s*HR\\b`, 'i').exec(t);
  if (m) return { kind: 'hrPctMax', ...pair(m[1], m[2]) };
  m = /(\d{2,3})(?:\s*-\s*(\d{2,3}))?\s*bpm\b/i.exec(t);
  if (m) return { kind: 'bpm', ...pair(m[1], m[2]) };
  m = /\bZ(\d)(?:\s*-\s*Z?(\d))?\s*Pace\b/i.exec(t);
  if (m) return { kind: 'paceZone', ...pair(m[1], m[2]) };
  m = new RegExp(`${NUM}(?:\\s*-\\s*${NUM})?\\s*%\\s*Pace\\b`, 'i').exec(t);
  if (m) return { kind: 'pacePct', ...pair(m[1], m[2]) };
  m = /(\d{1,2}):(\d{2})(?:\s*-\s*(\d{1,2}):(\d{2}))?\s*\/\s*(km|mi)\b/i.exec(t);
  if (m) {
    const per = (m[5] ?? '').toLowerCase() === 'mi' ? 1 / 1.609344 : 1;
    const a = (Number(m[1]) * 60 + Number(m[2])) * per;
    const b = m[3] === undefined ? a : (Number(m[3]) * 60 + Number(m[4])) * per;
    return { kind: 'pace', fastSecPerKm: Math.min(a, b), slowSecPerKm: Math.max(a, b) };
  }
  return null;
}

function readStep(line: string): WatchStep | null {
  const tokens = line.replace(/^-\s*/, '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  const at = tokens.findIndex((tok) => readGoal(tok) !== null);
  const goal = at >= 0 ? readGoal(tokens[at]!) : null;
  const cueWords = at >= 0 ? tokens.slice(0, at) : [];
  const rest = (at >= 0 ? tokens.slice(at + 1) : tokens).join(' ');
  const target = readTarget(rest);
  return {
    cue: cueWords.length ? cueWords.join(' ') : null,
    seconds: goal && 'seconds' in goal ? goal.seconds : null,
    meters: goal && 'meters' in goal ? goal.meters : null,
    target,
    unreadTarget: !target && rest.trim() && at >= 0 ? rest.trim() : null,
  };
}

/**
 * The watch steps as steps and repeats. Lines that are neither a step ("- …") nor a repeat
 * ("6x", "Main set 6x") are headings: "Warmup" and "Cooldown" mark the step under them, the
 * rest are ignored. A repeat runs to the next blank line, heading or repeat.
 */
export function parseWatchSteps(text: string): WatchPart[] {
  const parts: WatchPart[] = [];
  let repeat: Extract<WatchPart, { kind: 'repeat' }> | null = null;
  let section: 'warmup' | 'cooldown' | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      repeat = null;
      continue;
    }
    if (line.startsWith('-')) {
      const step = readStep(line);
      if (!step) continue;
      if (repeat) repeat.steps.push(step);
      else parts.push({ kind: 'step', step, section });
      continue;
    }
    const times = REPEAT_LINE.exec(line);
    if (times && Number(times[1]) >= 1) {
      repeat = { kind: 'repeat', times: Math.min(Number(times[1]), 50), steps: [] };
      parts.push(repeat);
      section = null;
      continue;
    }
    repeat = null;
    section = /warm/i.test(line) ? 'warmup' : /cool/i.test(line) ? 'cooldown' : null;
  }
  return parts.filter((p) => p.kind === 'step' || p.steps.length > 0);
}

/* ============ the athlete's zones ============ */

/**
 * What intervals.icu holds for one sport (GET /athlete/{id}/sport-settings/{Run|Ride}).
 * The API documents the names but not the units, so `athleteZones` only keeps values that
 * look like what intervals.icu shows on its settings page: bpm, metres per second, and pace
 * zones as percent of threshold speed.
 */
export interface IcuSportSettingsLike {
  lthr?: number | null;
  max_hr?: number | null;
  hr_zones?: number[] | null;
  threshold_pace?: number | null;
  pace_zones?: number[] | null;
}

export interface AthleteZones {
  lthr: number | null;
  maxHr: number | null;
  /** Upper bound of each heart-rate zone, bpm, ascending. */
  hrZones: number[] | null;
  /** Threshold pace as speed, m/s. */
  thresholdSpeed: number | null;
  /** Upper bound of each pace zone, percent of threshold speed, ascending. */
  paceZones: number[] | null;
}

const ascending = (xs: number[]) => xs.every((x, i) => i === 0 || x > xs[i - 1]!);
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function athleteZones(s: IcuSportSettingsLike | null | undefined): AthleteZones {
  const lthr = finite(s?.lthr) && s.lthr >= 100 && s.lthr <= 220 ? s.lthr : null;
  const maxHr = finite(s?.max_hr) && s.max_hr >= 120 && s.max_hr <= 230 ? s.max_hr : null;
  const hr = Array.isArray(s?.hr_zones) ? s.hr_zones : [];
  const hrZones =
    hr.length >= 3 &&
    hr.length <= 10 &&
    hr.every((x) => finite(x) && x >= 60 && x <= 240) &&
    ascending(hr)
      ? hr
      : null;
  const thresholdSpeed =
    finite(s?.threshold_pace) && s.threshold_pace >= 1.5 && s.threshold_pace <= 7
      ? s.threshold_pace
      : null;
  const pz = Array.isArray(s?.pace_zones) ? s.pace_zones : [];
  const paceZones =
    pz.length >= 3 &&
    pz.every((x) => finite(x) && x >= 30) &&
    (pz[0] ?? Infinity) <= 100 &&
    ascending(pz)
      ? pz
      : null;
  return { lthr, maxHr, hrZones, thresholdSpeed, paceZones };
}

export const NO_ZONES: AthleteZones = {
  lthr: null,
  maxHr: null,
  hrZones: null,
  thresholdSpeed: null,
  paceZones: null,
};

/* ============ zones set in Vela ============ */

/**
 * The three numbers a coach sets for an athlete in Vela's portal (clients.threshold_hr,
 * max_hr, threshold_pace_s_per_km). With them her watch targets no longer depend on an
 * intervals.icu account: Vela draws her zones from them, as below.
 */
export interface VelaZoneSettings {
  /** Heart rate at threshold (LTHR), bpm. */
  thresholdHr: number | null;
  maxHr: number | null;
  /** Threshold pace, seconds per km. */
  thresholdPaceSecPerKm: number | null;
}

/**
 * Where heart-rate zones 2 to 7 start, as a share of threshold heart rate: Joe Friel's running
 * zones, which intervals.icu's seven are based on. Z1 below 85%, Z2 85–89%, Z3 90–94%, Z4
 * 95–99%, Z5 100–102%, Z6 103–106%, Z7 from 107% to her maximum.
 */
export const VELA_HR_ZONE_STARTS = [0.85, 0.9, 0.95, 1, 1.03, 1.07] as const;
/**
 * The top of pace zones 1 to 7, as percent of threshold speed (Friel's running pace zones
 * turned from pace into speed): Z4 ends at threshold, Z7 has no top.
 */
export const VELA_PACE_ZONE_TOPS = [77.5, 87.7, 94.3, 100, 103.4, 111.5, 999] as const;

/** Whether the coach has set any of the three. */
export function hasVelaZones(s: VelaZoneSettings | null | undefined): boolean {
  return Boolean(s && (s.thresholdHr || s.maxHr || s.thresholdPaceSecPerKm));
}

/**
 * Her zones from what the coach set in Vela, in the shape intervals.icu's are read into, so
 * the watch reads both the same way. Heart-rate zones need threshold heart rate (Z7 runs to
 * her maximum, or 15% above threshold without one); pace zones need threshold pace. Values
 * outside what a person can have are dropped, as athleteZones drops them.
 */
export function zonesFromVela(s: VelaZoneSettings | null | undefined): AthleteZones {
  const pace = s?.thresholdPaceSecPerKm;
  const lthr = s?.thresholdHr ?? null;
  const maxHr = s?.maxHr ?? null;
  const top = maxHr && lthr && maxHr > Math.ceil(lthr * 1.07) ? maxHr : null;
  return athleteZones({
    lthr,
    max_hr: maxHr,
    hr_zones: lthr
      ? [
          ...VELA_HR_ZONE_STARTS.map((start) => Math.ceil(lthr * start) - 1),
          top ?? Math.min(230, Math.ceil(lthr * 1.15)),
        ]
      : null,
    threshold_pace: pace && pace > 0 ? 1000 / pace : null,
    pace_zones: pace ? [...VELA_PACE_ZONE_TOPS] : null,
  });
}

/** "4:30": seconds per km as minutes and seconds. */
export function paceWords(secPerKm: number): string {
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "4:30", "4:30/km" or "270": a pace as a coach types it, as seconds per km; null if not one. */
export function readPace(text: string): number | null {
  const t = text.trim().replace(/\s*\/\s*km$/i, '');
  const m = /^(\d{1,2})[:.'](\d{2})$/.exec(t);
  const sec = m ? Number(m[1]) * 60 + Number(m[2]) : /^\d{3}$/.test(t) ? Number(t) : NaN;
  return m && Number(m[2]) > 59 ? null : Number.isFinite(sec) && sec > 0 ? sec : null;
}

export interface ZoneRow {
  zone: string;
  /** "145–152 bpm", "5:47–5:13 /km". */
  range: string;
}

/**
 * Her zones as the coach reads them in the portal: what "Z2 HR" and "Z3 Pace" mean for her.
 * Pace runs slow to fast; the last zone is open-ended.
 */
export function zoneRows(z: AthleteZones): { hr: ZoneRow[]; pace: ZoneRow[] } {
  const hr: ZoneRow[] = (z.hrZones ?? []).map((upper, i, uppers) => ({
    zone: `Z${i + 1}`,
    range: i === 0 ? `under ${upper + 1} bpm` : `${uppers[i - 1]! + 1}–${upper} bpm`,
  }));
  const pace: ZoneRow[] = [];
  if (z.thresholdSpeed && z.paceZones) {
    const secAt = (pct: number) => 1000 / ((z.thresholdSpeed! * pct) / 100);
    z.paceZones.forEach((top, i) => {
      const bottom = i === 0 ? null : z.paceZones![i - 1]!;
      const slow = bottom === null ? null : paceWords(secAt(bottom));
      const fast = top >= 999 ? null : paceWords(secAt(top));
      pace.push({
        zone: `Z${i + 1}`,
        range:
          slow === null
            ? `slower than ${fast} /km`
            : fast === null
              ? `faster than ${slow} /km`
              : `${slow}–${fast} /km`,
      });
    });
  }
  return { hr, pace };
}

/* ============ what the watch gets ============ */

export type AppleActivity = 'running' | 'cycling' | 'walking' | 'hiking';

export type AppleAlert =
  /** Heart rate, bpm. */
  | { kind: 'heartRate'; min: number; max: number }
  /** The watch's own heart-rate zone, 1–5. */
  | { kind: 'heartRateZone'; zone: number }
  /** Speed, m/s; the watch shows a run's as pace. */
  | { kind: 'speed'; min: number; max: number };

export type AppleGoal =
  { kind: 'time'; seconds: number } | { kind: 'distance'; meters: number } | { kind: 'open' };

export interface AppleStep {
  goal: AppleGoal;
  alert: AppleAlert | null;
  /** Shown on the watch from watchOS 11. */
  name: string | null;
}

export interface AppleIntervalStep extends AppleStep {
  purpose: 'work' | 'recovery';
}

export interface AppleWorkout {
  activity: AppleActivity;
  location: 'outdoor' | 'indoor';
  name: string;
  warmup: AppleStep | null;
  blocks: { iterations: number; steps: AppleIntervalStep[] }[];
  cooldown: AppleStep | null;
}

/** The sports an Apple Watch can be guided through, from a session's discipline and title. */
export function appleActivityFor(
  discipline: string,
  title: string,
): { activity: AppleActivity; location: 'outdoor' | 'indoor' } | null {
  const t = title.toLowerCase();
  const indoor = /\b(treadmill|indoor|turbo|zwift|spin|trainer)\b/.test(t);
  if (discipline === 'run') return { activity: 'running', location: indoor ? 'indoor' : 'outdoor' };
  if (discipline !== 'cross') return null;
  if (/\b(bike|ride|spin|cycl|turbo|zwift)/.test(t))
    return { activity: 'cycling', location: indoor ? 'indoor' : 'outdoor' };
  if (/\bhike/.test(t)) return { activity: 'hiking', location: 'outdoor' };
  if (/\bwalk/.test(t)) return { activity: 'walking', location: indoor ? 'indoor' : 'outdoor' };
  return null;
}

const round = (x: number) => Math.round(x);
const r2 = (x: number) => Math.round(x * 1000) / 1000;

/** A heart-rate range that is at least 4 bpm wide, so a steady target doesn't buzz. */
function bpmRange(lo: number, hi: number): AppleAlert {
  let min = round(lo);
  let max = round(hi);
  if (max - min < 4) {
    const mid = (min + max) / 2;
    min = round(mid - 2);
    max = round(mid + 2);
  }
  return { kind: 'heartRate', min, max };
}

/** A speed range at least 2% wide either side of a steady target. */
function speedRange(lo: number, hi: number): AppleAlert | null {
  let min = lo;
  let max = hi;
  if (max / min < 1.02) {
    const mid = (min + max) / 2;
    min = mid * 0.98;
    max = mid * 1.02;
  }
  if (!(min > 0.5 && max < 12)) return null;
  return { kind: 'speed', min: r2(min), max: r2(max) };
}

/**
 * Zones from..to as one range, from ascending upper bounds. Zone 1 starts at `floor`, the
 * top is capped, and `gap` (1 for whole bpm) keeps a zone from starting on the one below.
 */
function zoneBounds(
  uppers: number[],
  from: number,
  to: number,
  floor: number,
  cap: number,
  gap: number,
) {
  if (from < 1 || to > uppers.length) return null;
  const lo = from === 1 ? floor : uppers[from - 2]! + gap;
  const hi = Math.min(uppers[to - 1]!, cap);
  return hi > lo ? { lo, hi } : null;
}

/**
 * One target as an alert. `null` when it can't be done honestly: no zones on file for a
 * relative target, a pace on a bike, or numbers that make no sense.
 */
export function alertFor(
  target: WatchTarget,
  zones: AthleteZones,
  activity: AppleActivity,
): AppleAlert | null {
  const onFoot = activity !== 'cycling';
  switch (target.kind) {
    case 'hrZone': {
      if (zones.hrZones) {
        const floor = Math.round(zones.hrZones[0]! * 0.7);
        const b = zoneBounds(zones.hrZones, target.from, target.to, floor, 230, 1);
        return b ? bpmRange(b.lo, b.hi) : null;
      }
      // No zones on file: the watch's own zone, for a single zone it has.
      return target.from === target.to && target.from >= 1 && target.from <= 5
        ? { kind: 'heartRateZone', zone: target.from }
        : null;
    }
    case 'hrPctLthr':
      return zones.lthr
        ? bpmRange((zones.lthr * target.from) / 100, (zones.lthr * target.to) / 100)
        : null;
    case 'hrPctMax':
      return zones.maxHr
        ? bpmRange((zones.maxHr * target.from) / 100, (zones.maxHr * target.to) / 100)
        : null;
    case 'bpm':
      return target.from >= 60 && target.to <= 230 ? bpmRange(target.from, target.to) : null;
    case 'paceZone': {
      if (!onFoot || !zones.thresholdSpeed || !zones.paceZones) return null;
      const pct = zoneBounds(zones.paceZones, target.from, target.to, 50, 150, 0);
      return pct
        ? speedRange((zones.thresholdSpeed * pct.lo) / 100, (zones.thresholdSpeed * pct.hi) / 100)
        : null;
    }
    case 'pacePct':
      return onFoot && zones.thresholdSpeed
        ? speedRange(
            (zones.thresholdSpeed * target.from) / 100,
            (zones.thresholdSpeed * target.to) / 100,
          )
        : null;
    case 'pace':
      return onFoot ? speedRange(1000 / target.slowSecPerKm, 1000 / target.fastSecPerKm) : null;
  }
}

/** How hard a target is, on one rough scale (≈ percent of threshold), to tell work from recovery. */
function intensity(t: WatchTarget | null): number | null {
  if (!t) return null;
  const mid = (a: number, b: number) => (a + b) / 2;
  const zone = (z: number) => [72, 84, 92, 98, 103, 108, 115][Math.min(Math.max(z, 1), 7) - 1]!;
  switch (t.kind) {
    case 'hrZone':
    case 'paceZone':
      return mid(zone(t.from), zone(t.to));
    case 'hrPctLthr':
    case 'pacePct':
      return mid(t.from, t.to);
    case 'hrPctMax':
      return mid(t.from, t.to) / 0.9;
    case 'bpm':
      return mid(t.from, t.to) / 1.7;
    case 'pace':
      // Metres per second, scaled so 5:00/km sits near 100 like the rest.
      return (1000 / mid(t.fastSecPerKm, t.slowSecPerKm)) * 30;
  }
}

export interface WatchPlanInput {
  sessionId: string;
  date: string;
  title: string;
  discipline: string;
  watchSteps: string | null;
  dayNotes: string | null;
}

export interface WatchPlan {
  /** The session's id: also the plan's id on the watch, so a change replaces it. */
  id: string;
  date: string;
  title: string;
  workout: AppleWorkout;
  /** Changes whenever the workout or its date does. */
  signature: string;
  /** True when it has steps; false for a run that goes as one timed or open step. */
  guided: boolean;
  /** Targets left off, as written. */
  dropped: string[];
}

/**
 * A session as a workout for the watch, or null when it isn't a sport the watch can guide.
 *
 * A run with no watch steps still goes: as one step, timed when its notes start with
 * "45 min", open otherwise, so it waits on the watch on the right day under its own name.
 */
export function watchPlanFor(input: WatchPlanInput, zones: AthleteZones): WatchPlan | null {
  const sport = appleActivityFor(input.discipline, input.title);
  if (!sport) return null;
  const dropped: string[] = [];
  const toStep = (s: WatchStep): AppleStep => {
    const alert = s.target ? alertFor(s.target, zones, sport.activity) : null;
    if (s.target && !alert) dropped.push(describeTarget(s.target));
    if (s.unreadTarget) dropped.push(s.unreadTarget);
    const goal: AppleGoal =
      s.seconds != null
        ? { kind: 'time', seconds: s.seconds }
        : s.meters != null
          ? { kind: 'distance', meters: Math.round(s.meters) }
          : { kind: 'open' };
    return { goal, alert, name: s.cue };
  };

  const parts = input.watchSteps ? parseWatchSteps(input.watchSteps) : [];
  const workout: AppleWorkout = {
    ...sport,
    name: input.title.trim().slice(0, 60) || 'Session',
    warmup: null,
    blocks: [],
    cooldown: null,
  };

  if (!parts.length) {
    const secs = minutesInNotes(input.dayNotes);
    workout.blocks = [
      {
        iterations: 1,
        steps: [
          {
            purpose: 'work',
            goal: secs ? { kind: 'time', seconds: secs } : { kind: 'open' },
            alert: null,
            name: null,
          },
        ],
      },
    ];
  } else {
    const first = parts[0]!;
    const last = parts[parts.length - 1]!;
    const isWarmup =
      first.kind === 'step' &&
      first.section !== 'cooldown' &&
      (first.section === 'warmup' || parts.length >= 2);
    const isCooldown =
      last !== first &&
      last.kind === 'step' &&
      last.section !== 'warmup' &&
      (last.section === 'cooldown' || parts.length >= 3);
    const middle = parts.slice(isWarmup ? 1 : 0, isCooldown ? -1 : undefined);
    if (isWarmup && first.kind === 'step') workout.warmup = toStep(first.step);
    if (isCooldown && last.kind === 'step') workout.cooldown = toStep(last.step);

    let singles: AppleIntervalStep[] = [];
    const flush = () => {
      if (singles.length) workout.blocks.push({ iterations: 1, steps: singles });
      singles = [];
    };
    for (const p of middle) {
      if (p.kind === 'step') {
        singles.push({ ...toStep(p.step), purpose: 'work' });
        continue;
      }
      flush();
      const levels = p.steps.map((s) => intensity(s.target));
      const known = levels.filter((x): x is number => x !== null);
      const top = known.length ? Math.max(...known) : null;
      workout.blocks.push({
        iterations: p.times,
        steps: p.steps.map((s, i) => ({
          ...toStep(s),
          purpose:
            p.steps.length === 1 || (top === null ? i === 0 : levels[i] === top)
              ? 'work'
              : 'recovery',
        })),
      });
    }
    flush();
    // A warm-up and nothing else: the one step is the session.
    if (!workout.blocks.length && workout.warmup) {
      workout.blocks.push({ iterations: 1, steps: [{ ...workout.warmup, purpose: 'work' }] });
      workout.warmup = null;
    }
  }

  return {
    id: input.sessionId,
    date: input.date,
    title: input.title,
    workout,
    signature: fingerprint(JSON.stringify([input.date, workout])),
    guided: parts.length > 0,
    dropped,
  };
}

function describeTarget(t: WatchTarget): string {
  const range = (a: number, b: number) => (a === b ? `${a}` : `${a}-${b}`);
  const pace = (s: number) =>
    `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  switch (t.kind) {
    case 'hrZone':
      return `Z${range(t.from, t.to)} HR`;
    case 'hrPctLthr':
      return `${range(t.from, t.to)}% LTHR`;
    case 'hrPctMax':
      return `${range(t.from, t.to)}% HR`;
    case 'bpm':
      return `${range(t.from, t.to)}bpm`;
    case 'paceZone':
      return `Z${range(t.from, t.to)} Pace`;
    case 'pacePct':
      return `${range(t.from, t.to)}% Pace`;
    case 'pace':
      return `${pace(t.fastSecPerKm)}${t.slowSecPerKm !== t.fastSecPerKm ? `-${pace(t.slowSecPerKm)}` : ''}/km Pace`;
  }
}

/** How far ahead the app keeps the watch filled: today and the next six days. */
export const WATCH_DAYS_AHEAD = 6;
