import type { CheckinAnswer, CheckinAnswers, CheckinKey } from '@vela/shared';
import type { VelaClient } from './client';

/**
 * The daily check-in (packages/shared checkin.ts), as both apps save it: one row a day in
 * companion_readiness with her answers and the suggestion she saw.
 *
 * The table is the companion's and keeps its name; the Vela app writes the same row, so a
 * check-in on either app shows on the other, and her coach reads one of them, not two.
 * Saving again the same day changes that day's row: she can update it after a nap.
 */

/** What she was told: go, ease, easy, or rest on a rest day. Null before 2 November 2026. */
export type CheckinVerdict = 'go' | 'ease' | 'easy' | 'rest';

export interface Checkin {
  logDate: string;
  answers: CheckinAnswers;
  verdict: CheckinVerdict | null;
  /** When she first checked in that day. */
  createdAt: string;
}

const KEYS: CheckinKey[] = ['sleep', 'legs', 'energy', 'last_session'];

function answer(v: number | null): CheckinAnswer | undefined {
  return v === 0 || v === 1 || v === 2 ? v : undefined;
}

function toCheckin(row: {
  log_date: string;
  sleep: number | null;
  legs: number | null;
  energy: number | null;
  last_session: number | null;
  verdict: string | null;
  created_at: string;
}): Checkin {
  const answers: CheckinAnswers = {};
  for (const k of KEYS) {
    const a = answer(row[k]);
    if (a !== undefined) answers[k] = a;
  }
  return {
    logDate: row.log_date,
    answers,
    verdict: (['go', 'ease', 'easy', 'rest'] as const).find((v) => v === row.verdict) ?? null,
    createdAt: row.created_at,
  };
}

/** Her check-ins between two local dates, oldest first. */
export async function listCheckins(
  supabase: VelaClient,
  opts: { clientId: string; from: string; to: string },
): Promise<Checkin[]> {
  const { data } = await supabase
    .from('companion_readiness')
    .select('log_date, sleep, legs, energy, last_session, verdict, created_at')
    .eq('client_id', opts.clientId)
    .gte('log_date', opts.from)
    .lte('log_date', opts.to)
    .order('log_date', { ascending: true });
  return (data ?? []).map(toCheckin);
}

/**
 * Saves the day's check-in: the answers given, and the suggestion she saw.
 *
 * `logDate` is her own local date, as for the daily read. Questions not asked today (legs
 * and the last session on a rest day) are left as they were rather than cleared, so a
 * companion check-in earlier the same day keeps what it had. Her manual HRV and resting HR
 * are the companion's, and this never touches them.
 */
export async function saveCheckin(
  supabase: VelaClient,
  input: {
    clientId: string;
    logDate: string;
    answers: CheckinAnswers;
    verdict: CheckinVerdict;
  },
): Promise<{ error: string | null }> {
  const fields: Partial<Record<CheckinKey, number>> = {};
  for (const k of KEYS) {
    const a = input.answers[k];
    if (a !== undefined) fields[k] = a;
  }
  const { error } = await supabase.from('companion_readiness').upsert(
    {
      client_id: input.clientId,
      log_date: input.logDate,
      ...fields,
      verdict: input.verdict,
    },
    { onConflict: 'client_id,log_date' },
  );
  return { error: error?.message ?? null };
}
