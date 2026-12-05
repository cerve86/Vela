/**
 * The daily check-in: sleep, legs, energy and how the last session felt, three answers
 * each. One check-in for the Vela app and the companion, so whichever one she opens asks
 * the same thing and reaches the same suggestion.
 *
 * Her answers decide the suggestion first. Her HRV week (hrvGuidance) can only make it
 * gentler, never harder than she feels: "ease" turns Good to go into Ease in, a firm
 * "rest" turns anything into Keep it easy.
 *
 * Both apps save it in the same place: one row a day in companion_readiness (the four
 * answers and the suggestion she saw), and a 0–4 readiness in daily_reads, which is what
 * the Today band, the recovery score and the coach's readiness chart already read.
 *
 * The companion has no bundler: apps/web/scripts/copy-companion.mjs transpiles this file
 * into apps/companion/js/checkin.js (a global, VelaCheckin). So this file imports types
 * only, and every export is a plain `function` or `const`.
 */
import type { Stance } from './hrvGuidance';
import type { Readiness } from './vitality';

export type CheckinKey = 'sleep' | 'legs' | 'energy' | 'last_session';
/** 0 is the worst answer, 2 the best: Rough, OK, Good. */
export type CheckinAnswer = 0 | 1 | 2;
export type CheckinAnswers = Partial<Record<CheckinKey, CheckinAnswer>>;
/** Good to go, Ease in, Keep it easy. */
export type CheckinBand = 'go' | 'ease' | 'easy';

export interface CheckinQuestion {
  key: CheckinKey;
  name: string;
  /** For the one-line summary, where the full name is too long. */
  short?: string;
  /** Worst first: the index is the answer. */
  options: [string, string, string];
}

export const CHECKIN_QUESTIONS: readonly CheckinQuestion[] = [
  { key: 'sleep', name: 'Sleep', options: ['Rough', 'OK', 'Good'] },
  { key: 'legs', name: 'Legs', options: ['Heavy', 'Normal', 'Fresh'] },
  { key: 'energy', name: 'Energy', options: ['Low', 'Meh', 'Good'] },
  {
    key: 'last_session',
    name: 'Last session felt',
    short: 'Last session',
    options: ['Hard', 'Moderate', 'Easy'],
  },
];

/** A rest day keeps it short: legs and the last session only matter for training. */
export const CHECKIN_REST_DAY_KEYS: readonly CheckinKey[] = ['sleep', 'energy'];

export const CHECKIN_PILL: Record<CheckinBand, string> = {
  go: 'Good to go',
  ease: 'Ease in',
  easy: 'Keep it easy',
};

const BANDS: readonly CheckinBand[] = ['easy', 'ease', 'go'];

/** The questions asked today. */
export function checkinKeys(restDay: boolean): CheckinKey[] {
  return restDay ? [...CHECKIN_REST_DAY_KEYS] : CHECKIN_QUESTIONS.map((q) => q.key);
}

/** An answer as saved, or null for one not given (the companion uses -1). */
function given(answers: CheckinAnswers, key: CheckinKey): CheckinAnswer | null {
  const v = answers[key];
  return v === 0 || v === 1 || v === 2 ? v : null;
}

/** Every question asked today has an answer. */
export function checkinAnswered(answers: CheckinAnswers, keys: readonly CheckinKey[]): boolean {
  return keys.every((k) => given(answers, k) !== null);
}

/**
 * How she feels, from her answers alone: 2 Good to go, 1 Ease in, 0 Keep it easy, and why.
 *
 * Any low answer eases the day. Three lows, or two on a morning that is low overall, make
 * it Keep it easy. A hard last session the day after a planned hard one (`prevHard`) is
 * what was meant to happen, so it doesn't count as a warning sign.
 */
export function checkinFeel(
  answers: CheckinAnswers,
  keys: readonly CheckinKey[],
  opts: { prevHard?: boolean } = {},
): { level: 0 | 1 | 2; reasons: string[] } {
  const asked = (k: CheckinKey) => keys.includes(k);
  const reasons: string[] = [];
  if (given(answers, 'sleep') === 0) reasons.push('sleep was short');
  if (asked('legs') && given(answers, 'legs') === 0) reasons.push('your legs feel heavy');
  if (given(answers, 'energy') === 0) reasons.push("energy's low");
  if (asked('last_session') && given(answers, 'last_session') === 0 && !opts.prevHard)
    reasons.push('your last session felt hard');
  const lows = reasons.length;
  const max = keys.length * 2;
  const feel = keys.reduce((s, k) => s + (given(answers, k) ?? 0), 0);
  const level = lows === 0 ? 2 : lows >= 3 || (lows >= 2 && feel <= max * 0.375) ? 0 : 1;
  return { level, reasons };
}

/**
 * Her HRV week on top of how she feels. Only a firm read moves it (a week of four readings
 * is a hint), and only towards gentler: a rest stance makes any day Keep it easy, an ease
 * stance makes Good to go Ease in.
 */
export function checkinWithHrv(
  level: 0 | 1 | 2,
  hrv: { stance: Stance; firm: boolean } | null | undefined,
): { level: 0 | 1 | 2; reason: string | null } {
  if (!hrv || !hrv.firm) return { level, reason: null };
  if (hrv.stance === 'rest' && level > 0)
    return { level: 0, reason: 'your HRV trend points to real fatigue' };
  if (hrv.stance === 'ease' && level === 2)
    return { level: 1, reason: 'your HRV trend is asking for a little less' };
  return { level, reason: null };
}

export interface CheckinRead {
  /** The suggestion. */
  band: CheckinBand;
  /** How she feels before her numbers: a rough morning is met with care, not "enjoy". */
  felt: CheckinBand;
  /** Why it isn't Good to go, in her words: "sleep was short", "energy's low". */
  reasons: string[];
}

/** The suggestion from her answers, made gentler by her HRV week when it asks for that. */
export function checkinRead(
  answers: CheckinAnswers,
  keys: readonly CheckinKey[],
  opts: { prevHard?: boolean; hrv?: { stance: Stance; firm: boolean } | null } = {},
): CheckinRead {
  const feel = checkinFeel(answers, keys, opts);
  const withHrv = checkinWithHrv(feel.level, opts.hrv);
  return {
    band: BANDS[withHrv.level]!,
    felt: BANDS[feel.level]!,
    reasons: withHrv.reason ? [...feel.reasons, withHrv.reason] : feel.reasons,
  };
}

/**
 * Her answers as the app's readiness, 0 depleted to 4 strong, never brighter than the
 * suggestion she saw: Keep it easy is at most 1, Ease in at most 2.
 */
export function checkinReadiness(
  answers: CheckinAnswers,
  keys: readonly CheckinKey[],
  band: CheckinBand,
): Readiness {
  const feel = keys.reduce((s, k) => s + (given(answers, k) ?? 0), 0);
  const r = Math.round((feel / (keys.length * 2)) * 4);
  return Math.min(r, band === 'easy' ? 1 : band === 'ease' ? 2 : 4) as Readiness;
}

/**
 * The effort she logged after her last session (RPE 1–10) as a "Last session felt"
 * answer: 7 and up is Hard, 4 to 6 Moderate, 3 and under Easy.
 */
export function lastSessionFromRpe(rpe: number): CheckinAnswer {
  return rpe >= 7 ? 0 : rpe >= 4 ? 1 : 2;
}

/**
 * Where the session screen's "how fresh do you feel" (0–10) starts, from today's check-in.
 *
 * Inside the tier that matches the suggestion (planCore readinessGate: 7 and up as
 * planned, 3 to 6 reduced, under 3 held), so the session she is shown is the one the
 * check-in described. Never in the held tier: that is hers to choose. She can change it.
 */
export function freshnessFromCheckin(band: CheckinBand, readiness: Readiness | null): number {
  if (band === 'easy') return 3;
  if (band === 'ease') return 5;
  return readiness === 4 ? 9 : readiness === 3 ? 8 : 7;
}

/** The weekly questions a day's check-in answers, and the answer that speaks for each. */
const WEEKLY_FROM_DAILY = { sleep: 'sleep', fatigue: 'energy', soreness: 'legs' } as const;

export type WeeklyFromCheckins = Partial<Record<keyof typeof WEEKLY_FROM_DAILY, number>>;

/**
 * The weekly wellness answers (1 good to 5 poor) her check-ins already give, to fill in
 * the weekly questions for her to confirm or change. Only stress is left to ask.
 *
 * From the average of the week's answers, with at least two days behind it: all Good is
 * 1, all OK is 2 (an ordinary week is "Good", not "OK"), all Rough is 4. 5 is left for
 * her to choose: a week of rough mornings is not by itself "Very poor".
 */
export function wellnessFromCheckins(days: readonly CheckinAnswers[]): WeeklyFromCheckins {
  const out: WeeklyFromCheckins = {};
  for (const [weekly, daily] of Object.entries(WEEKLY_FROM_DAILY) as [
    keyof typeof WEEKLY_FROM_DAILY,
    CheckinKey,
  ][]) {
    const values = days.map((d) => given(d, daily)).filter((v): v is CheckinAnswer => v !== null);
    if (values.length < 2) continue;
    const a = values.reduce<number>((s, v) => s + v, 0) / values.length;
    out[weekly] = Math.round(a >= 1 ? 3 - a : 4 - 2 * a);
  }
  return out;
}
