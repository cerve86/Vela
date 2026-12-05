/**
 * Training on Progress: weekly running, the long run and training load.
 *
 * The Vela app's Progress reads in three parts: showing up (the plan kept), then training
 * (what was done), then the body (soreness and vitals). This is the middle part, as the
 * companion drew it first: kilometres run each Monday-start week, the longest run in each,
 * and training load (effort × minutes, "session RPE") by week. One definition, so the app,
 * the companion and the coach count the same weeks the same way.
 *
 * Source-neutral: runs and efforts arrive as dates and numbers. Where they come from
 * (intervals.icu when her watch reaches it, otherwise Strava and her own logs in Vela) is
 * the caller's business.
 *
 * Types only are imported, and every export is a plain function or const, so this can be
 * transpiled for the companion like checkin.ts.
 */

/** A run: its day (YYYY-MM-DD, her local date) and distance in km. */
export interface RunRecord {
  date: string;
  km: number;
}

/** A finished session or activity, with the effort she logged (1–10) and its minutes. */
export interface EffortRecord {
  date: string;
  rpe: number | null;
  minutes: number | null;
}

export interface RunWeek {
  /** The Monday the week starts on. */
  weekStart: string;
  km: number;
  /** The longest single run of the week, in km; 0 with none. */
  longest: number;
  /** This week, still under way: "so far", never read as a short week. */
  current: boolean;
}

export interface LoadWeek {
  weekStart: string;
  /** Effort × minutes, summed and rounded. */
  load: number;
  /** Sessions that carried both an effort and minutes. */
  sessions: number;
  current: boolean;
}

/** Weeks of running shown, this week last. */
export const RUN_WEEKS = 8;
/** Weeks of training load shown, this week last. */
export const LOAD_WEEKS = 6;
/** Logged efforts needed before load is shown at all: two taps are not a trend. */
export const LOAD_MIN_SESSIONS = 3;

function shiftIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday on or before a date (programImport's mondayOf, kept here so this file
 *  imports nothing at runtime). */
export function weekStartOf(iso: string): string {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return shiftIso(iso, -((dow + 6) % 7));
}

/**
 * Whether an activity type is a run: Run, TrailRun, VirtualRun, from Strava or
 * intervals.icu. A walk or a hike is not, which is how the companion has always counted.
 */
export function isRunType(type: string | null | undefined): boolean {
  return /run/i.test(type ?? '');
}

/**
 * An effort as logged (RPE 1–10), or null for none: intervals.icu sends 0 or nothing for
 * "not rated", and a decimal from a watch is kept to one place.
 */
export function effortOf(value: unknown): number | null {
  const n = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(n) || n <= 0)
    return null;
  return Math.min(10, Math.round(n * 10) / 10);
}

/**
 * Kilometres run in each of the last `weeks` Monday-start weeks, this week last, and the
 * longest run in each. A run dated after today is left out.
 */
export function runningWeeks(
  runs: readonly RunRecord[],
  today: string,
  weeks: number = RUN_WEEKS,
): RunWeek[] {
  const thisWeek = weekStartOf(today);
  const out: RunWeek[] = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    out.push({ weekStart: shiftIso(thisWeek, -7 * i), km: 0, longest: 0, current: i === 0 });
  }
  for (const r of runs) {
    if (!r.date || r.date > today || !(r.km > 0)) continue;
    const week = out.find((w) => w.weekStart === weekStartOf(r.date));
    if (!week) continue;
    week.km += r.km;
    week.longest = Math.max(week.longest, r.km);
  }
  return out;
}

/**
 * Training load by week: effort × minutes for every session that has both, summed over the
 * last `weeks` Monday-start weeks, this week last.
 *
 * Null until at least `min` sessions in those weeks carry both: an effort logged without
 * the timer has no minutes, and a week of those would chart as zero, which is wrong.
 */
export function loadWeeks(
  rows: readonly EffortRecord[],
  today: string,
  weeks: number = LOAD_WEEKS,
  min: number = LOAD_MIN_SESSIONS,
): LoadWeek[] | null {
  const thisWeek = weekStartOf(today);
  const from = shiftIso(thisWeek, -7 * (weeks - 1));
  const logged = rows.filter(
    (r) =>
      r.date >= from &&
      r.date <= today &&
      r.rpe !== null &&
      r.rpe > 0 &&
      r.minutes !== null &&
      r.minutes > 0,
  );
  if (logged.length < min) return null;
  const out: LoadWeek[] = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    out.push({ weekStart: shiftIso(thisWeek, -7 * i), load: 0, sessions: 0, current: i === 0 });
  }
  for (const r of logged) {
    const week = out.find((w) => w.weekStart === weekStartOf(r.date));
    if (!week) continue;
    week.load += r.rpe! * r.minutes!;
    week.sessions += 1;
  }
  for (const w of out) w.load = Math.round(w.load);
  return out;
}

/**
 * The race distance to draw on the long-run chart: a half marathon (by the race's name or
 * her goal) is 21.1 km. Anything else draws no line: a marathon's long runs stop well short
 * of 42.2, and a line nobody is meant to reach reads as a failure.
 */
export function longRunTargetKm(raceName: string | null, goal: string | null): number | null {
  const words = `${raceName ?? ''} ${goal ?? ''}`;
  return /half|21[.,]1|\b21 ?k\b/i.test(words) ? 21.1 : null;
}

/** "12.4 km", or "18 km" from ten up. */
export function kmWords(km: number): string {
  return `${km < 10 ? km.toFixed(1) : String(Math.round(km))} km`;
}
