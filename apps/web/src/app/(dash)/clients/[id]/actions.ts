'use server';

import { revalidatePath } from 'next/cache';
import {
  friendlyError,
  listClientPlans,
  listFlags,
  logAudit,
  mondayOf,
  resolveFlag,
  saveClearedGates,
  saveFuelSettings,
  saveClientGates,
  sendMessage,
  setGateOverride,
  setPowerLevel,
  upsertClientPlan,
  type ClientGates,
  type ExerciseGate,
  type FuelSettings,
} from '@vela/api';
import {
  athleteZones,
  paceWords,
  parseIcuId,
  readPace,
  type IcuConnection,
  type IcuSportSettingsLike,
} from '@vela/shared';
import { ICU_ID, icuAthletes, icuCheck, icuGet, icuKey, type IcuAthlete } from '@/lib/intervals';
import {
  intervalsPushStatus,
  setIntervalsPush,
  syncIntervalsLater,
  type PushOutcome,
  type PushStatus,
} from '@/lib/intervalsPush';
import { createServerSupabase } from '@/lib/supabase/server';

export interface Result {
  ok: boolean;
  error?: string;
}

export async function loadWeeklyPlans(clientId: string) {
  const supabase = await createServerSupabase();
  return listClientPlans(supabase, clientId);
}

/**
 * Save the week's plan and tell her.
 *
 * The plan is read live on the phone, so saving is the delivery; the message is what
 * makes her look — a line from her physio in the thread she already watches, with the
 * unread badge that comes with it.
 */
export async function saveWeeklyPlanAction(
  clientId: string,
  weekStart: string,
  body: string,
): Promise<Result> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  const before = await listClientPlans(supabase, clientId, 60);
  const week = mondayOf(weekStart);
  const existed = before.some((p) => p.weekStart === week);

  const { error } = await upsertClientPlan(supabase, {
    coachId: user.id,
    clientId,
    weekStart: week,
    body,
    via: 'portal',
  });
  if (error) return { ok: false, error: friendlyError(error) };

  await sendMessage(supabase, {
    clientId,
    sender: 'coach',
    via: 'portal',
    body: existed
      ? `I've updated your plan for the week of ${pretty(week)} — it's on Today.`
      : `Your plan for the week of ${pretty(week)} is ready — it's on Today.`,
  });

  await logAudit(supabase, {
    actorId: user.id,
    action: 'plan.sent',
    entity: 'client',
    entityId: clientId,
    via: 'portal',
  });
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

function pretty(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/**
 * Answer a flag. For a hold the answer is what her session becomes today, which she then
 * sees on her phone; for the others it records that the coach has seen it.
 */
export async function resolveFlagAction(
  flagId: string,
  input: {
    resolution: string;
    adjustTo?: 'gentle' | 'low_impact' | 'strength' | 'as_planned';
    note?: string | null;
  },
): Promise<Result> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };
  const [flag] = (await listFlags(supabase, { open: true, limit: 200 })).filter(
    (f) => f.id === flagId,
  );
  if (!flag) return { ok: false, error: 'That flag is already resolved.' };
  const { error } = await resolveFlag(supabase, flag, input);
  if (error) return { ok: false, error: friendlyError(error) };
  await logAudit(supabase, {
    actorId: user.id,
    action: `flag.${input.adjustTo ?? input.resolution}`,
    entity: 'client',
    entityId: flag.clientId,
    via: 'portal',
  });
  revalidatePath(`/clients/${flag.clientId}`);
  revalidatePath('/clients');
  return { ok: true };
}

/** Her pain thresholds and the pelvic-floor gate, as the coach sets them. */
export async function saveGatesAction(clientId: string, gates: ClientGates): Promise<Result> {
  const supabase = await createServerSupabase();
  const clean: ClientGates = {
    pfGate: gates.pfGate,
    painThresholds: gates.painThresholds
      .filter((t) => t.location.trim() && Number.isFinite(t.max))
      .map((t) => ({
        location: t.location.trim().toLowerCase(),
        max: Math.max(0, Math.min(10, Math.round(t.max))),
      })),
  };
  const { error } = await saveClientGates(supabase, clientId, clean);
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/** The movement gates the coach has cleared this client through. */
export async function saveClearedGatesAction(
  clientId: string,
  gates: ExerciseGate[],
): Promise<Result> {
  const supabase = await createServerSupabase();
  const { error } = await saveClearedGates(
    supabase,
    clientId,
    gates.filter((g) => g === 'pelvic_floor' || g === 'shin'),
  );
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/** Lets gated movements of one block through before the gate is cleared, or stops them. */
export async function setGateOverrideAction(
  clientId: string,
  assignmentId: string,
  gate: ExerciseGate,
  on: boolean,
): Promise<Result> {
  const supabase = await createServerSupabase();
  const { error } = await setGateOverride(supabase, assignmentId, gate, on);
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/** Restrictive-pattern flag and calorie tracking, for one client. */
export async function saveFuelSettingsAction(
  clientId: string,
  settings: FuelSettings,
): Promise<Result> {
  const supabase = await createServerSupabase();
  const { error } = await saveFuelSettings(supabase, clientId, settings);
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/** Moves her on the power ladder. The database refuses a jump or an uncleared gate. */
export async function setPowerLevelAction(
  clientId: string,
  level: number,
  note: string,
): Promise<Result> {
  const supabase = await createServerSupabase();
  const { error } = await setPowerLevel(supabase, clientId, level, note);
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/**
 * Her race, for the countdown on the companion's Progress. Both empty clears it. Upserted
 * with only these columns, so her intervals.icu id and weight on the same row are kept.
 */
export async function saveCompanionRaceAction(
  clientId: string,
  race: { name: string; date: string },
): Promise<Result> {
  const name = race.name.trim().slice(0, 80) || null;
  const date = race.date.trim() || null;
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))))
    return { ok: false, error: 'That date does not look right.' };
  if (name && !date) return { ok: false, error: 'Add the race date too, for the countdown.' };
  const supabase = await createServerSupabase();
  const { error } = await supabase.from('companion_profiles').upsert(
    {
      client_id: clientId,
      race_name: name,
      race_date: date,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'client_id' },
  );
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

export type IntervalsAthlete = IcuAthlete & {
  /** The first name of the other client this intervals.icu athlete is already linked to. */
  linkedTo: string | null;
};

/** Where her intervals.icu link stands, for the Companion card. */
export type IntervalsCheck =
  /** No INTERVALS_API_KEY on the deployment: nothing can be read for anyone yet. */
  | { state: 'no-key'; icuId: string | null }
  /** intervals.icu refused the key itself. */
  | { state: 'bad-key'; icuId: string | null }
  /** No id on file: the athletes she could be, with the likely one first. */
  | {
      state: 'unlinked';
      athletes: IntervalsAthlete[];
      suggested: string | null;
      listFailed: boolean;
    }
  /** An id on file that intervals.icu won't share: the coaching request isn't accepted yet. */
  | { state: 'denied'; icuId: string }
  | { state: 'error'; icuId: string | null }
  | {
      state: 'connected';
      icuId: string;
      name: string | null;
      conn: IcuConnection;
      /** Whether her sessions go to her intervals.icu calendar, and how that last went. */
      push: PushStatus;
    };

const lower = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/**
 * Reads her intervals.icu link live: whether intervals.icu shares her data, and what is
 * actually arriving (readings, activities, anything Strava keeps back). With no link yet,
 * lists the coach's intervals.icu athletes, suggesting the one whose email (or name)
 * matches hers, so the coach picks rather than types an id.
 */
export async function checkIntervalsAction(clientId: string): Promise<IntervalsCheck> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { state: 'error', icuId: null };

  // RLS: the coach reads her own clients' rows only, so "linked" means linked by her.
  const [{ data: client }, { data: linked }] = await Promise.all([
    supabase
      .from('clients')
      .select('email, first_name_hint, last_name_hint')
      .eq('id', clientId)
      .maybeSingle(),
    supabase
      .from('companion_profiles')
      .select('client_id, intervals_icu_id, clients(email, first_name_hint)')
      .not('intervals_icu_id', 'is', null),
  ]);
  if (!client) return { state: 'error', icuId: null };
  const icuId = linked?.find((p) => p.client_id === clientId)?.intervals_icu_id?.trim() || null;

  const key = icuKey();
  if (!key) return { state: 'no-key', icuId };

  if (icuId) {
    const [check, push] = await Promise.all([
      icuCheck(key, icuId),
      intervalsPushStatus(supabase, clientId),
    ]);
    // The calendar runs nine weeks ahead; a day without changes moves that edge on.
    if (push.sending && (!push.syncedAt || Date.now() - Date.parse(push.syncedAt) > 20 * 3600_000))
      syncIntervalsLater(supabase, clientId);
    if (check.state === 'connected') return { ...check, icuId, push };
    if (check.state === 'denied') return { state: 'denied', icuId };
    return { state: check.state, icuId };
  }

  const list = await icuAthletes(key);
  if (!list.ok) {
    if (list.state === 'bad-key') return { state: 'bad-key', icuId: null };
    return { state: 'unlinked', athletes: [], suggested: null, listFailed: true };
  }
  const takenBy = new Map(
    (linked ?? [])
      .filter((p) => p.client_id !== clientId && p.intervals_icu_id)
      .map((p) => [
        p.intervals_icu_id!.trim().toLowerCase(),
        p.clients?.first_name_hint?.trim() || p.clients?.email?.split('@')[0] || 'another client',
      ]),
  );
  const athletes = list.athletes.map((a) => ({
    ...a,
    linkedTo: takenBy.get(a.id.toLowerCase()) ?? null,
  }));
  const free = athletes.filter((a) => !a.linkedTo);
  const full = lower(`${client.first_name_hint ?? ''} ${client.last_name_hint ?? ''}`);
  const first = lower(client.first_name_hint);
  const byFirst = first ? free.filter((a) => lower(a.name).split(/\s+/)[0] === first) : [];
  const suggested =
    free.find((a) => a.email && lower(a.email) === lower(client.email)) ??
    (full ? free.find((a) => lower(a.name) === full) : undefined) ??
    (byFirst.length === 1 ? byFirst[0] : undefined);
  return { state: 'unlinked', athletes, suggested: suggested?.id ?? null, listFailed: false };
}

/**
 * Links her to an intervals.icu athlete: the id, or a pasted intervals.icu link with it
 * in. One intervals.icu athlete links to one client, so two athletes can never read each
 * other's watch. Upserted with only this column, so her race and weight are kept.
 */
export async function linkIntervalsAction(clientId: string, input: string): Promise<Result> {
  const icuId = parseIcuId(input);
  if (!icuId)
    return {
      ok: false,
      error: "That doesn't look like an intervals.icu athlete ID. It looks like i12345.",
    };
  const supabase = await createServerSupabase();
  const { data: other } = await supabase
    .from('companion_profiles')
    .select('client_id, clients(email, first_name_hint)')
    .eq('intervals_icu_id', icuId)
    .neq('client_id', clientId)
    .limit(1)
    .maybeSingle();
  if (other) {
    const who = other.clients?.first_name_hint?.trim() || other.clients?.email || 'another client';
    return { ok: false, error: `That intervals.icu athlete is already linked to ${who}.` };
  }
  const { error } = await supabase
    .from('companion_profiles')
    .upsert(
      { client_id: clientId, intervals_icu_id: icuId, updated_at: new Date().toISOString() },
      { onConflict: 'client_id' },
    );
  if (error) return { ok: false, error: friendlyError(error.message) };
  // Already sending? Her sessions move to the newly linked calendar.
  syncIntervalsLater(supabase, clientId);
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/**
 * Unlinks her: the companion goes back to what Vela itself holds (Strava, Apple Health),
 * sending stops, and the upcoming sessions Vela put on her intervals.icu calendar come
 * off it.
 */
export async function unlinkIntervalsAction(clientId: string): Promise<Result> {
  const supabase = await createServerSupabase();
  const { error } = await supabase
    .from('companion_profiles')
    .update({
      intervals_icu_id: null,
      intervals_push: false,
      updated_at: new Date().toISOString(),
    })
    .eq('client_id', clientId);
  if (error) return { ok: false, error: friendlyError(error.message) };
  await setIntervalsPush(supabase, clientId, false);
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/**
 * Starts or stops sending her sessions to her intervals.icu calendar, and syncs at once:
 * the outcome says what happened, the status what is there now.
 */
export async function setIntervalsPushAction(
  clientId: string,
  send: boolean,
): Promise<{ outcome: PushOutcome; push: PushStatus }> {
  const supabase = await createServerSupabase();
  const outcome = await setIntervalsPush(supabase, clientId, send);
  const push = await intervalsPushStatus(supabase, clientId);
  revalidatePath(`/clients/${clientId}`);
  return { outcome, push };
}

/* ============ training zones ============ */

/** Her three numbers as the card shows them: bpm, bpm, and pace as "4:30". Empty when unset. */
export interface ZoneFields {
  thresholdHr: string;
  maxHr: string;
  thresholdPace: string;
}

const wholeIn = (text: string, lo: number, hi: number): number | null | 'bad' => {
  const t = text.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : 'bad';
};

/**
 * Her threshold heart rate, maximum and threshold pace. Her watch draws her zones from them
 * (zonesFromVela); any left empty is simply not set. The same limits as the database's.
 */
export async function saveZonesAction(clientId: string, fields: ZoneFields): Promise<Result> {
  const thresholdHr = wholeIn(fields.thresholdHr, 100, 220);
  if (thresholdHr === 'bad')
    return { ok: false, error: 'Threshold heart rate is a whole number from 100 to 220 bpm.' };
  const maxHr = wholeIn(fields.maxHr, 120, 230);
  if (maxHr === 'bad')
    return { ok: false, error: 'Maximum heart rate is a whole number from 120 to 230 bpm.' };
  if (thresholdHr && maxHr && maxHr <= thresholdHr)
    return { ok: false, error: 'Her maximum has to be above her threshold heart rate.' };
  const paceText = fields.thresholdPace.trim();
  const pace = paceText ? readPace(paceText) : null;
  if (paceText && (pace === null || pace < 143 || pace > 667))
    return {
      ok: false,
      error: 'Threshold pace is minutes and seconds per km, like 4:30, from 2:23 to 11:07.',
    };

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };
  // RLS: only her own coach's update touches the row, so no row back means not hers.
  const { data, error } = await supabase
    .from('clients')
    .update({ threshold_hr: thresholdHr, max_hr: maxHr, threshold_pace_s_per_km: pace })
    .eq('id', clientId)
    .select('id');
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (!data?.length) return { ok: false, error: 'Could not save.' };
  await logAudit(supabase, {
    actorId: user.id,
    action: 'zones.set',
    entity: 'client',
    entityId: clientId,
    via: 'portal',
  });
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

/**
 * Her numbers as intervals.icu has them (her Run settings), to fill the card in. Nothing is
 * saved: the coach looks them over and saves. Only for an athlete linked there.
 */
export async function zonesFromIntervalsAction(
  clientId: string,
): Promise<{ ok: true; fields: ZoneFields } | { ok: false; error: string }> {
  const supabase = await createServerSupabase();
  // RLS: her coach reads her row; anyone else reads nothing.
  const { data: profile } = await supabase
    .from('companion_profiles')
    .select('intervals_icu_id')
    .eq('client_id', clientId)
    .maybeSingle();
  const icuId = profile?.intervals_icu_id?.trim();
  if (!icuId || !ICU_ID.test(icuId))
    return { ok: false, error: 'She is not linked to intervals.icu.' };
  const key = icuKey();
  if (!key) return { ok: false, error: 'intervals.icu is not set up on this portal.' };
  const r = await icuGet<IcuSportSettingsLike>(key, `/athlete/${icuId}/sport-settings/Run`);
  if (!r.ok)
    return {
      ok: false,
      error:
        r.status === 401 || r.status === 403
          ? 'intervals.icu would not share her settings.'
          : 'intervals.icu did not answer. Try again in a minute.',
    };
  const z = athleteZones(r.data);
  if (!z.lthr && !z.maxHr && !z.thresholdSpeed)
    return { ok: false, error: 'Her intervals.icu Run settings have no threshold or maximum yet.' };
  return {
    ok: true,
    fields: {
      thresholdHr: z.lthr ? String(Math.round(z.lthr)) : '',
      maxHr: z.maxHr ? String(Math.round(z.maxHr)) : '',
      thresholdPace: z.thresholdSpeed ? paceWords(1000 / z.thresholdSpeed) : '',
    },
  };
}
