import { RUN_WEEKS, effortOf, isRunType, type EffortRecord, type RunRecord } from '@vela/shared';
import { supabase } from './supabase';
import { useSession } from './session';
import { addDays, today, useAsync } from './data';
import { portal } from './integrations';

/**
 * What Progress's training part reads: her runs and the efforts she logged over the last
 * eight weeks, and the race she is building towards.
 *
 * From the same places as the companion, in the same order (apps/companion js/data.js):
 * intervals.icu when her watch reaches it, through the portal's route; otherwise Strava's
 * runs and her own logs in Vela. One source at a time, never a mix: two sources of the same
 * run would count it twice.
 */
export interface TrainingInputs {
  runs: RunRecord[];
  efforts: EffortRecord[];
  /** Her race's name, from the companion profile, for the long-run chart's line. */
  raceName: string | null;
  /** Where the runs came from, for the line under the charts. */
  source: 'intervals' | 'vela';
}

const EMPTY: TrainingInputs = { runs: [], efforts: [], raceName: null, source: 'vela' };

/** An intervals.icu activity as the portal passes it on. */
interface IcuActivity {
  type?: string | null;
  distance?: number | null;
  moving_time?: number | null;
  icu_rpe?: number | null;
  start_date_local?: string | null;
  start_date?: string | null;
}

/** The portal's intervals.icu read, or nothing after six seconds: Vela's own data then. */
async function icuActivities(days: number): Promise<IcuActivity[]> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000));
  try {
    const res = await Promise.race([
      portal<IcuActivity[]>(`/api/companion/intervals?metric=activities&days=${days}`),
      timeout,
    ]);
    return res && res.ok && Array.isArray(res.body) ? res.body : [];
  } catch {
    return [];
  }
}

export function useTraining() {
  const { client } = useSession();
  const day = today();

  return useAsync<TrainingInputs>(
    async () => {
      if (!client) return EMPTY;
      const days = RUN_WEEKS * 7;
      const from = addDays(day, -(days - 1));

      const [icu, profile] = await Promise.all([
        icuActivities(days),
        supabase
          .from('companion_profiles')
          .select('race_name')
          .eq('client_id', client.id)
          .maybeSingle(),
      ]);
      const raceName = profile.data?.race_name ?? null;

      if (icu.length) {
        const dated = icu.map((a) => ({
          a,
          date: String(a.start_date_local ?? a.start_date ?? '').slice(0, 10),
        }));
        return {
          runs: dated
            .filter(({ a, date }) => date && isRunType(a.type))
            .map(({ a, date }) => ({ date, km: (Number(a.distance) || 0) / 1000 })),
          efforts: dated
            .filter(({ date }) => date)
            .map(({ a, date }) => ({
              date,
              rpe: effortOf(a.icu_rpe),
              minutes: Number(a.moving_time) > 0 ? Math.round(Number(a.moving_time) / 60) : null,
            })),
          raceName,
          source: 'intervals',
        };
      }

      // Her rows by id, not by RLS alone: an account that is also a coach could read more.
      const [acts, sessions] = await Promise.all([
        supabase
          .from('activities')
          .select('local_date, distance_m, sport_type')
          .eq('client_id', client.id)
          .gte('local_date', from)
          .lte('local_date', day),
        supabase
          .from('sessions')
          .select('scheduled_date, session_rpe, duration_sec')
          .eq('client_id', client.id)
          .eq('status', 'completed')
          .gte('scheduled_date', from)
          .lte('scheduled_date', day),
      ]);
      return {
        runs: (acts.data ?? [])
          .filter((a) => isRunType(a.sport_type))
          .map((a) => ({ date: a.local_date, km: (Number(a.distance_m) || 0) / 1000 })),
        efforts: (sessions.data ?? []).map((s) => ({
          date: s.scheduled_date,
          rpe: effortOf(s.session_rpe),
          minutes: Number(s.duration_sec) > 0 ? Math.round(Number(s.duration_sec) / 60) : null,
        })),
        raceName,
        source: 'vela',
      };
    },
    EMPTY,
    [client?.id, day],
  );
}
