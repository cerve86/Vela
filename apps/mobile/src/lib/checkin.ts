import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listCheckins, type Checkin, type ScheduledSession } from '@vela/api';
import {
  CHECKIN_PILL,
  checkinKeys,
  checkinRead,
  checkinReadiness,
  freshnessFromCheckin,
  fuelTypeFor,
  type CheckinBand,
  type CheckinKey,
} from '@vela/shared';
import { supabase } from './supabase';
import { useSession } from './session';
import { startOfWeek, today } from './data';

/**
 * The daily check-in (packages/shared checkin.ts) as the app reads it: today's, and the
 * week's for the weekly questions. The companion writes the same row, so a check-in on
 * either one shows here.
 */

/** Today's check-in, or null before she has done one. Reloads when its screen is shown. */
export function useTodayCheckin() {
  return useCheckinsSince(today());
}

/** This week's check-ins (Monday-start), oldest first. */
export function useWeekCheckins() {
  return useCheckinsSince(startOfWeek(today()));
}

function useCheckinsSince(from: string) {
  const { client } = useSession();
  const day = today();
  const [rows, setRows] = useState<Checkin[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!client) {
      setLoading(false);
      return;
    }
    setRows(await listCheckins(supabase, { clientId: client.id, from, to: day }));
    setLoading(false);
  }, [client, from, day]);

  // On focus, not only on mount: a check-in saved on its own screen must show on Today
  // and on the session screen without a restart.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return {
    loading,
    rows,
    today: rows.find((r) => r.logDate === day) ?? null,
    reload: load,
  };
}

export interface CheckinContext {
  /** She has a plan and nothing in it today: two questions, sleep and energy. */
  restDay: boolean;
  /** The last session before today was a hard one, so "felt hard" was the plan. */
  prevHard: boolean;
  /** The effort she logged after her last session, to fill in "Last session felt". */
  effort: { rpe: number; title: string; date: string } | null;
  keys: CheckinKey[];
}

const isHard = (s: ScheduledSession) => {
  const f = fuelTypeFor({
    discipline: s.discipline,
    title: s.title,
    notes: s.dayNotes,
    override: s.fuelType,
  });
  return f === 'quality' || f.startsWith('long');
};

/**
 * What the check-in needs from her plan, read as the companion reads it: from her
 * sessions over the last two weeks and the next one.
 *
 * A written programme has no session rows, so it is never a rest day: she gets all four
 * questions, as she does with no plan at all.
 */
export function checkinContext(sessions: ScheduledSession[], day: string): CheckinContext {
  const prescribed = sessions.filter((s) => s.programDayId !== null);
  const restDay = prescribed.length > 0 && !prescribed.some((s) => s.scheduledDate === day);
  const before = prescribed.filter((s) => s.scheduledDate < day);
  const lastDay = before.at(-1)?.scheduledDate ?? null;
  const prevHard = lastDay !== null && before.some((s) => s.scheduledDate === lastDay && isHard(s));
  const logged = sessions.filter(
    (s) => s.status === 'completed' && s.sessionRpe !== null && s.scheduledDate <= day,
  );
  const last = logged.at(-1);
  return {
    restDay,
    prevHard,
    effort: last ? { rpe: last.sessionRpe!, title: last.title, date: last.scheduledDate } : null,
    keys: checkinKeys(restDay),
  };
}

/** The questions a saved check-in answered: four on a training day, two on a rest day. */
function answeredKeys(c: Checkin): CheckinKey[] {
  return (['sleep', 'legs', 'energy', 'last_session'] as const).filter(
    (k) => c.answers[k] !== undefined,
  );
}

/** The suggestion a saved check-in stands for: as saved, or from its answers on a rest day. */
export function checkinBand(c: Checkin): CheckinBand {
  if (c.verdict && c.verdict !== 'rest') return c.verdict;
  const keys = answeredKeys(c);
  return keys.length ? checkinRead(c.answers, keys).band : 'go';
}

/**
 * Today's check-in in words, for the top of Today: the suggestion she saw ("Ease in") and,
 * when it isn't Good to go, why ("sleep was short"). The reasons are read again from her
 * answers; one that came from her HRV week isn't saved, so it doesn't show here.
 */
export function checkinVerdict(c: Checkin): string {
  if (c.verdict === 'rest') return 'Checked in · rest day';
  const band = checkinBand(c);
  if (band === 'go') return CHECKIN_PILL.go;
  const keys = answeredKeys(c);
  const why = keys.length ? checkinRead(c.answers, keys).reasons.slice(0, 2) : [];
  return why.length ? `${CHECKIN_PILL[band]} · ${why.join(', ')}` : CHECKIN_PILL[band];
}

/**
 * Where the session screen's freshness starts (0–10), from today's check-in; null when
 * she hasn't checked in, and then she taps it as before.
 */
export function freshnessFromToday(c: Checkin | null): { value: number; band: CheckinBand } | null {
  if (!c) return null;
  const keys = answeredKeys(c);
  if (!keys.length) return null;
  const band = checkinBand(c);
  return { value: freshnessFromCheckin(band, checkinReadiness(c.answers, keys, band)), band };
}
