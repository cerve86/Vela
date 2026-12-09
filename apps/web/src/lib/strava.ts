import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@vela/api/types';
import { disciplineForSport, matchPlannedSession } from '@vela/shared';

/**
 * Strava, server-side.
 *
 * The client secret never leaves this file's process: the app asks for an authorisation
 * URL, the athlete consents on Strava, and Strava sends the code here to be exchanged.
 * Tokens are stored by the service role in a table nothing signed-in can read.
 *
 * Importing runs as the client, through RLS. That is deliberate: a webhook or a "sync
 * now" tap both end up in `syncStrava` holding a client that IS her, and the only thing
 * the service role did was hand over her tokens.
 */

type Admin = SupabaseClient<Database>;
type AsUser = SupabaseClient<Database>;

export interface StravaConfig {
  clientId: string;
  clientSecret: string;
  verifyToken: string;
  apiBase: string;
  /** How many athletes Strava lets this application connect. See `athleteCapacity`. */
  athleteCapacity: number;
}

/**
 * Strava's cap on connected athletes, which Vela cannot read from Strava.
 *
 * A new Strava application may connect one athlete ("single player mode"); the owner can
 * raise that to ten in the API settings dashboard and beyond ten by submitting the app
 * for review. Strava does not expose the number, and the only sign of hitting it is an
 * error page the athlete lands on after she has already left the app. So the portal is
 * told the number and refuses, in words, before she leaves.
 */
export const DEFAULT_ATHLETE_CAPACITY = 1;

export function athleteCapacity(raw = process.env.STRAVA_ATHLETE_CAPACITY): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_ATHLETE_CAPACITY;
}

export function stravaConfig(): StravaConfig | null {
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    verifyToken: process.env.STRAVA_WEBHOOK_VERIFY_TOKEN ?? 'vela',
    apiBase: (process.env.STRAVA_API_BASE ?? 'https://www.strava.com').replace(/\/+$/, ''),
    athleteCapacity: athleteCapacity(),
  };
}

/**
 * Athletes currently holding one of the application's slots, as Vela counts them.
 *
 * Every link row is a distinct athlete (the athlete id is unique), and disconnecting
 * deletes the row after revoking at Strava. A link revoked on Strava's side but not here
 * still counts, which errs towards refusing early rather than sending her to the error
 * page; the coach can see the count in Settings.
 */
export async function connectedAthletes(admin: Admin): Promise<number> {
  const { count, error } = await admin
    .from('strava_links')
    .select('athlete_id', { count: 'exact', head: true });
  if (error) throw new Error(`Could not count Strava links: ${error.message}`);
  return count ?? 0;
}

/** True when a new athlete would be turned away by Strava's cap. */
export function atCapacity(connected: number, capacity: number): boolean {
  return connected >= capacity;
}

/** What the athlete is told when the cap is reached, and what her coach needs to do. */
export function capacityMessage(capacity: number): string {
  const slots = capacity === 1 ? 'one athlete' : `${capacity} athletes`;
  return `Strava lets Vela connect ${slots} at the moment and that room is taken. Ask your physiotherapist to have the limit raised, then tap Connect again.`;
}

/* ─────────────────────────────────────────────────────────────
 * The OAuth state: who is connecting, signed so the callback can trust it
 * ───────────────────────────────────────────────────────────── */

const STATE_TTL_MS = 10 * 60 * 1000;

export function signState(
  cfg: StravaConfig,
  clientId: string,
  userId: string,
  now = Date.now(),
): string {
  const body = `${clientId}.${userId}.${now + STATE_TTL_MS}`;
  const sig = createHmac('sha256', cfg.clientSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyState(
  cfg: StravaConfig,
  state: string,
  now = Date.now(),
): { clientId: string; userId: string } | null {
  const parts = state.split('.');
  if (parts.length !== 4) return null;
  const [clientId, userId, exp, sig] = parts as [string, string, string, string];
  const expected = createHmac('sha256', cfg.clientSecret)
    .update(`${clientId}.${userId}.${exp}`)
    .digest('base64url');
  // Byte lengths, not string lengths: timingSafeEqual throws on a byte-length mismatch,
  // and a multi-byte character can match the character count without matching the bytes.
  const given = Buffer.from(sig);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  if (Number(exp) < now) return null;
  return { clientId, userId };
}

export function authorizeUrl(cfg: StravaConfig, state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'read,activity:read_all',
    state,
  });
  return `${cfg.apiBase}/oauth/authorize?${params}`;
}

/* ─────────────────────────────────────────────────────────────
 * Strava's API, the three calls this needs
 * ───────────────────────────────────────────────────────────── */

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scope?: string;
  athlete?: { id: number; firstname?: string; lastname?: string };
}

async function tokenCall(cfg: StravaConfig, body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(`${cfg.apiBase}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: cfg.clientId, client_secret: cfg.clientSecret, ...body }),
  });
  if (!res.ok) throw await refused(res, 'token', true);
  return (await res.json()) as TokenResponse;
}

/**
 * Said to her when Strava turns Vela away as an application, not her account.
 *
 * From mid-2026 Strava serves a Standard-tier application only while the account that
 * owns it has a Strava subscription. When that lapses, connecting still works but every
 * read answers 403 (the application's status "Inactive"), so she would otherwise see a
 * bare "403" after doing everything right. Nothing she does changes it; the next
 * successful sync reaches back to her last good one, so nothing is lost meanwhile.
 */
export const STRAVA_PAUSED =
  "Strava has paused Vela's access to activities, so nothing can sync for now. It isn't anything on your side. Once it's back, Sync now brings in what you missed.";

/**
 * Strava's refusal, as a sentence she can act on. Every one of these reaches her: the
 * Sync now alert and the Strava card both show the sync's error as it is.
 *
 * `tokenCall` marks the OAuth endpoint, where a revoked or unknown refresh token answers
 * 400 rather than 401.
 */
export function stravaRefusal(status: number, body: string, tokenCall = false): string {
  if (status === 403 && /limit of connected athletes/i.test(body))
    return "Vela has reached Strava's limit on connected athletes. Your coach can raise it; until then nothing can sync.";
  if (status === 403) return STRAVA_PAUSED;
  if (status === 401 || (tokenCall && status === 400))
    return 'Strava no longer lets Vela read your activities. Tap Disconnect, then connect again.';
  if (status === 429) return 'Strava is busy right now. Try Sync now again in 15 minutes.';
  return `Strava had a problem (${status}). Try Sync now again later.`;
}

/** Logs what Strava actually said, for us, and returns her sentence as the error. */
async function refused(res: Response, what: string, tokenCall = false): Promise<Error> {
  const body = await res.text().catch(() => '');
  console.error(`[vela] strava ${what} call refused: ${res.status} ${body.slice(0, 300)}`);
  return new Error(stravaRefusal(res.status, body, tokenCall));
}

export function exchangeCode(cfg: StravaConfig, code: string) {
  return tokenCall(cfg, { code, grant_type: 'authorization_code' });
}

export function refreshTokens(cfg: StravaConfig, refreshToken: string) {
  return tokenCall(cfg, { refresh_token: refreshToken, grant_type: 'refresh_token' });
}

/** Revokes Vela at Strava. False when Strava did not confirm — the caller should say so. */
export async function deauthorize(cfg: StravaConfig, accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(`${cfg.apiBase}/oauth/deauthorize`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** A summary activity as Strava lists it — only the fields that are read. */
export interface StravaActivity {
  id: number;
  /** Whose it is. Set on a single-activity read; used to refuse one that is not hers. */
  athlete?: { id: number };
  name: string;
  sport_type: string;
  start_date: string;
  start_date_local: string;
  timezone?: string;
  elapsed_time: number;
  moving_time: number;
  distance?: number;
  total_elevation_gain?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  average_watts?: number;
  max_watts?: number;
  weighted_average_watts?: number;
  average_speed?: number;
  calories?: number;
  suffer_score?: number;
  map?: { summary_polyline?: string };
}

/** One activity by id — what a webhook names, and all a webhook needs. */
export async function fetchActivity(
  cfg: StravaConfig,
  accessToken: string,
  id: number,
): Promise<StravaActivity | null> {
  const res = await fetch(`${cfg.apiBase}/api/v3/activities/${id}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw await refused(res, 'activity');
  return (await res.json()) as StravaActivity;
}

export async function fetchActivities(
  cfg: StravaConfig,
  accessToken: string,
  afterEpoch: number,
): Promise<StravaActivity[]> {
  const all: StravaActivity[] = [];
  for (let page = 1; page <= 10; page++) {
    const params = new URLSearchParams({
      after: String(afterEpoch),
      per_page: '100',
      page: String(page),
    });
    const res = await fetch(`${cfg.apiBase}/api/v3/athlete/activities?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) throw await refused(res, 'activities');
    const batch = (await res.json()) as StravaActivity[];
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

/* ─────────────────────────────────────────────────────────────
 * Importing — as the client, through RLS
 * ───────────────────────────────────────────────────────────── */

/** The token row, refreshed if it is about to expire. */
export async function usableAccessToken(
  cfg: StravaConfig,
  admin: Admin,
  clientId: string,
): Promise<string | null> {
  const { data: row } = await admin
    .from('strava_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('client_id', clientId)
    .maybeSingle();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() - 60_000 > Date.now()) return row.access_token;

  const fresh = await refreshTokens(cfg, row.refresh_token);
  await admin
    .from('strava_tokens')
    .update({
      access_token: fresh.access_token,
      refresh_token: fresh.refresh_token,
      expires_at: new Date(fresh.expires_at * 1000).toISOString(),
    })
    .eq('client_id', clientId);
  return fresh.access_token;
}

export interface SyncResult {
  imported: number;
  matched: number;
  skipped: number;
  error: string | null;
}

async function failLink(admin: Admin, clientId: string, result: SyncResult): Promise<SyncResult> {
  await admin.from('strava_links').update({ last_error: result.error }).eq('client_id', clientId);
  return result;
}

/**
 * Pulls what is new since the last sync and files it.
 *
 * Re-running is safe, and so is running twice at once: see `importActivities`. The first
 * sync reaches back 60 days so the record starts with context; later ones overlap the
 * last sync by a week so an activity uploaded late is still caught.
 */
export async function syncStrava(
  cfg: StravaConfig,
  admin: Admin,
  asUser: AsUser,
  clientId: string,
): Promise<SyncResult> {
  const result: SyncResult = { imported: 0, matched: 0, skipped: 0, error: null };

  const { data: link } = await admin
    .from('strava_links')
    .select('last_synced_at')
    .eq('client_id', clientId)
    .maybeSingle();
  const accessToken = await usableAccessToken(cfg, admin, clientId).catch((e: Error) => {
    result.error = e.message;
    return null;
  });
  if (!accessToken) {
    result.error ??= 'Strava is not connected.';
    return failLink(admin, clientId, result);
  }

  const since = link?.last_synced_at
    ? new Date(link.last_synced_at).getTime() - 7 * 86_400_000
    : Date.now() - 60 * 86_400_000;

  let activities: StravaActivity[];
  try {
    activities = await fetchActivities(cfg, accessToken, Math.floor(since / 1000));
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e);
    return failLink(admin, clientId, result);
  }

  await importActivities(asUser, clientId, activities, result);
  await admin
    .from('strava_links')
    .update({ last_synced_at: new Date().toISOString(), last_error: result.error })
    .eq('client_id', clientId);
  return result;
}

/** True while her access token still works at Strava; false once it answers 401. */
export async function tokenStillValid(
  cfg: StravaConfig,
  admin: Admin,
  clientId: string,
): Promise<boolean> {
  const accessToken = await usableAccessToken(cfg, admin, clientId).catch(() => null);
  if (!accessToken) return false;
  try {
    const res = await fetch(`${cfg.apiBase}/api/v3/athlete`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.status !== 401;
  } catch {
    // Unreachable is not revoked: keep the link and let the next sync find out.
    return true;
  }
}

/**
 * A webhook names one activity: fetch that one, file it, and touch nothing else.
 *
 * `athleteId` is the link's own record of whose account this is. Strava returns other
 * people's public activities to any valid token, so an activity that is not hers is
 * dropped rather than filed into her history.
 */
export async function syncStravaActivity(
  cfg: StravaConfig,
  admin: Admin,
  asUser: AsUser,
  clientId: string,
  activityId: number,
  athleteId?: number,
): Promise<SyncResult> {
  const result: SyncResult = { imported: 0, matched: 0, skipped: 0, error: null };
  const accessToken = await usableAccessToken(cfg, admin, clientId).catch((e: Error) => {
    result.error = e.message;
    return null;
  });
  if (!accessToken) {
    result.error ??= 'Strava is not connected.';
    return failLink(admin, clientId, result);
  }
  let activity: StravaActivity | null;
  try {
    activity = await fetchActivity(cfg, accessToken, activityId);
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e);
    return failLink(admin, clientId, result);
  }
  if (activity && athleteId !== undefined && activity.athlete?.id !== athleteId) activity = null;
  if (activity) await importActivities(asUser, clientId, [activity], result);
  await admin.from('strava_links').update({ last_error: result.error }).eq('client_id', clientId);
  return result;
}

/**
 * Files activities as the client, through RLS.
 *
 * The activity row is written first, with no session, and only then is a session matched
 * or created and attached. The activity's Strava id is unique per source, so the insert is
 * the lock: two syncs racing on the same upload — a webhook retry against the original, or
 * the callback's first import against the first webhook — both try to insert the activity,
 * one loses on the unique key and stops there, and no orphan session is ever created. If
 * the session step fails the activity still exists, unattached, which is the honest state
 * rather than a duplicate.
 */
export async function importActivities(
  asUser: AsUser,
  clientId: string,
  activities: StravaActivity[],
  result: SyncResult,
): Promise<void> {
  if (activities.length === 0) return;

  const dates = activities.map((a) => a.start_date_local.slice(0, 10)).sort();
  const { data: planned } = await asUser
    .from('sessions')
    .select('id, scheduled_date, discipline, status')
    .eq('client_id', clientId)
    .gte('scheduled_date', dates[0]!)
    .lte('scheduled_date', dates[dates.length - 1]!)
    .in('status', ['scheduled', 'in_progress'])
    .order('scheduled_date', { ascending: true });
  // The unclaimed planned sessions. An entry is removed once an activity claims it, so two
  // activities on one day cannot both complete the same session.
  const open = (planned ?? []).map((s) => ({
    id: s.id,
    scheduledDate: s.scheduled_date,
    discipline: s.discipline,
    status: s.status,
  }));

  for (const a of [...activities].sort((x, y) => x.start_date.localeCompare(y.start_date))) {
    const localDate = a.start_date_local.slice(0, 10);
    const completedAt = new Date(
      new Date(a.start_date).getTime() + a.elapsed_time * 1000,
    ).toISOString();

    const { data: inserted, error: actError } = await asUser
      .from('activities')
      .insert({
        client_id: clientId,
        session_id: null,
        source: 'strava',
        external_id: String(a.id),
        sport_type: a.sport_type,
        name: a.name,
        started_at: a.start_date,
        local_date: localDate,
        elapsed_sec: a.elapsed_time,
        moving_sec: a.moving_time,
        distance_m: a.distance ?? null,
        elevation_gain_m: a.total_elevation_gain ?? null,
        avg_hr: a.average_heartrate ?? null,
        max_hr: a.max_heartrate ?? null,
        avg_cadence: a.average_cadence ?? null,
        avg_watts: a.average_watts ?? null,
        max_watts: a.max_watts ?? null,
        weighted_watts: a.weighted_average_watts ?? null,
        avg_speed_mps: a.average_speed ?? null,
        calories: a.calories ?? null,
        suffer_score: a.suffer_score ?? null,
        polyline: a.map?.summary_polyline ?? null,
        raw: a as unknown as Database['public']['Tables']['activities']['Insert']['raw'],
      })
      .select('id')
      .single();
    if (actError || !inserted) {
      if (actError?.code === '23505') result.skipped++;
      else result.error = actError?.message ?? 'Could not record the activity.';
      continue;
    }

    let sessionId = matchPlannedSession({ sportType: a.sport_type, localDate }, open);
    if (sessionId) {
      const { error } = await asUser
        .from('sessions')
        .update({
          status: 'completed',
          completed_at: completedAt,
          duration_sec: a.moving_time,
          logged_via: 'strava',
        })
        .eq('id', sessionId);
      if (error) sessionId = null;
      else {
        result.matched++;
        open.splice(
          open.findIndex((o) => o.id === sessionId),
          1,
        );
      }
    }
    if (!sessionId) {
      const { data: created, error } = await asUser
        .from('sessions')
        .insert({
          client_id: clientId,
          title: a.name,
          discipline: disciplineForSport(a.sport_type),
          scheduled_date: localDate,
          status: 'completed',
          started_at: a.start_date,
          completed_at: completedAt,
          duration_sec: a.moving_time,
          logged_via: 'strava',
        })
        .select('id')
        .single();
      if (error || !created) {
        result.error = error?.message ?? 'Could not create the session.';
        continue;
      }
      sessionId = created.id;
    }

    await asUser.from('activities').update({ session_id: sessionId }).eq('id', inserted.id);
    result.imported++;
  }
}
