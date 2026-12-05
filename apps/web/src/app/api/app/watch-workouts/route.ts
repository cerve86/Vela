import { NextResponse } from 'next/server';
import {
  NO_ZONES,
  WATCH_DAYS_AHEAD,
  appleActivityFor,
  athleteZones,
  hasVelaZones,
  watchPlanFor,
  zonesFromVela,
  type AthleteZones,
  type IcuSportSettingsLike,
  type WatchPlan,
} from '@vela/shared';
import { clientIdFor, notAClient, requireUser } from '@/lib/apiRoute';
import { ICU_ID, icuGet, icuKey } from '@/lib/intervals';

/**
 * GET /api/app/watch-workouts?from=YYYY-MM-DD — the signed-in athlete's coming week, as
 * workouts for her Apple Watch.
 *
 * The Vela iPhone app calls this when she has switched "Apple Watch" on, then schedules
 * what comes back with WorkoutKit (apps/mobile/modules/vela-watch). Each plan's id is the
 * session's, so a session that moves or changes replaces its own workout on the watch.
 *
 * `from` is her own today, from the phone: the server's UTC date is yesterday for half the
 * world at breakfast. It must be within two days of the server's.
 *
 * Heart-rate and pace targets use her zones. For runs, walks and hikes that is what her
 * coach set on her page in the portal (threshold heart rate, maximum, threshold pace) when
 * any of it is set, and otherwise her intervals.icu Run settings when her coach has linked
 * her there; rides use intervals.icu's Ride settings, since Vela's zones are running zones.
 * Without any, a plain "Z2 HR" goes as the watch's own zone 2 and relative targets are
 * left off. `zones` says which, so the app can say so.
 */
export async function GET(req: Request) {
  const { supabase, userId, refused } = await requireUser(req);
  if (refused) return refused;
  const clientId = await clientIdFor(supabase, userId);
  if (!clientId) return notAClient('put sessions on a watch');

  const day = 864e5;
  const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const asked = new URL(req.url).searchParams.get('from') ?? '';
  const askedMs = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? Date.parse(`${asked}T00:00:00Z`) : NaN;
  const fromMs =
    Number.isFinite(askedMs) &&
    Math.abs(askedMs - Date.parse(`${ymd(Date.now())}T00:00:00Z`)) <= 2 * day
      ? askedMs
      : Date.parse(`${ymd(Date.now())}T00:00:00Z`);
  const from = ymd(fromMs);
  const to = ymd(fromMs + WATCH_DAYS_AHEAD * day);

  const [{ data: rows, error }, { data: profile }, { data: client }] = await Promise.all([
    supabase
      .from('sessions')
      .select('id, title, discipline, scheduled_date, status, program_days(notes, watch_steps)')
      .eq('client_id', clientId)
      .eq('status', 'scheduled')
      .gte('scheduled_date', from)
      .lte('scheduled_date', to)
      .order('scheduled_date'),
    supabase
      .from('companion_profiles')
      .select('intervals_icu_id')
      .eq('client_id', clientId)
      .maybeSingle(),
    supabase
      .from('clients')
      .select('threshold_hr, max_hr, threshold_pace_s_per_km')
      .eq('id', clientId)
      .maybeSingle(),
  ]);
  // A failed read must not empty her watch: the app keeps what it has on a non-200.
  if (error) {
    console.error('[vela] watch-workouts sessions', error.code, error.message);
    return NextResponse.json({ error: 'Could not read your plan.' }, { status: 500 });
  }

  const sessions = (rows ?? []).map((r) => {
    const day = Array.isArray(r.program_days) ? r.program_days[0] : r.program_days;
    return {
      sessionId: r.id,
      date: r.scheduled_date,
      title: r.title,
      discipline: r.discipline,
      watchSteps: day?.watch_steps ?? null,
      dayNotes: day?.notes ?? null,
    };
  });

  // Her zones: what her coach set in Vela, else intervals.icu's, only for the sports this
  // week has, and only when intervals.icu answers.
  const vela = {
    thresholdHr: client?.threshold_hr ?? null,
    maxHr: client?.max_hr ?? null,
    thresholdPaceSecPerKm: client?.threshold_pace_s_per_km ?? null,
  };
  const fromVela = hasVelaZones(vela);
  const key = icuKey();
  const icuId = profile?.intervals_icu_id?.trim();
  const linked = Boolean(key && icuId && ICU_ID.test(icuId));
  const isRide = (s: { discipline: string; title: string }) =>
    appleActivityFor(s.discipline, s.title)?.activity === 'cycling';
  const needsRide = sessions.some(isRide);
  const zonesFor = async (sport: 'Run' | 'Ride'): Promise<AthleteZones | null> => {
    if (!linked) return null;
    const r = await icuGet<IcuSportSettingsLike>(key!, `/athlete/${icuId}/sport-settings/${sport}`);
    return r.ok ? athleteZones(r.data) : null;
  };
  const [run, ride] = await Promise.all([
    fromVela ? zonesFromVela(vela) : sessions.length ? zonesFor('Run') : null,
    needsRide ? zonesFor('Ride') : null,
  ]);

  const plans: WatchPlan[] = [];
  for (const s of sessions) {
    const plan = watchPlanFor(s, (isRide(s) ? ride : run) ?? NO_ZONES);
    if (plan) plans.push(plan);
  }

  const hasZones = (z: AthleteZones | null) =>
    Boolean(z && (z.hrZones || z.lthr || z.thresholdSpeed));
  return NextResponse.json({
    from,
    to,
    zones:
      fromVela && hasZones(run)
        ? 'vela'
        : hasZones(run) || hasZones(ride)
          ? 'intervals.icu'
          : 'watch',
    plans,
  });
}
