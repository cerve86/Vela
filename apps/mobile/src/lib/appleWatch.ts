import { useEffect, useRef } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WatchPlan } from '@vela/shared';
import {
  VelaWatch,
  type WatchAuthorization,
  type WatchStatus,
  type WatchSyncResult,
} from '../../modules/vela-watch';
import { portal } from './integrations';
import { today } from './data';
import { useSession } from './session';
import { supabase } from './supabase';

/**
 * Her sessions on her Apple Watch, with the pacing and heart rate to hold.
 *
 * The portal turns the coming week into Apple workouts (warm-up, work and recovery
 * blocks, cool-down, heart-rate and pace alerts in her own zones) and the watch module
 * schedules them with WorkoutKit. They appear in the Workout app on the watch, under
 * Vela, on their day.
 *
 * She turns it on once in Profile. From then on it runs when the app opens and when it
 * comes back to the foreground, at most every fifteen minutes: WorkoutKit can only be
 * reached from the phone app, so a session her physio changes reaches the watch the next
 * time she opens Vela. The switch is per account on this phone, and signing out takes
 * Vela's workouts off the watch.
 */

const MIN_INTERVAL_MS = 15 * 60 * 1000;
const ON_KEY = 'vela.watch.on';
const LAST_KEY = 'vela.watch.lastSync';

export type WatchAvailability =
  | { kind: 'unavailable'; why: 'platform' | 'build' | 'ios' | 'device' }
  | { kind: 'ready'; status: WatchStatus };

/** What this phone can do, before anything is asked of her. */
export async function watchAvailability(): Promise<WatchAvailability> {
  if (Platform.OS !== 'ios') return { kind: 'unavailable', why: 'platform' };
  if (!VelaWatch) return { kind: 'unavailable', why: 'build' };
  try {
    const status = await VelaWatch.status();
    if (!status.supported) return { kind: 'unavailable', why: status.reason ?? 'device' };
    return { kind: 'ready', status };
  } catch {
    return { kind: 'unavailable', why: 'device' };
  }
}

async function userKey(prefix: string): Promise<string | null> {
  const userId = (await supabase.auth.getSession()).data.session?.user.id;
  return userId ? `${prefix}.${userId}` : null;
}

export async function isWatchOn(): Promise<boolean> {
  const key = await userKey(ON_KEY);
  return key ? (await AsyncStorage.getItem(key)) === '1' : false;
}

export interface WatchLastSync {
  at: number;
  onWatch: number;
  /** Plans in the window: more than `onWatch` when Apple's limit cut the week short. */
  planned: number;
  /** Sessions sent without any target, so she knows a run is untimed or unpaced. */
  unguided: number;
  /** Targets the watch could not take, e.g. "75-80% LTHR" without her zones. */
  dropped: string[];
  zones: WatchZones;
}

/**
 * Where her zones came from: what her coach set in Vela, her intervals.icu settings, or
 * none (the watch's own heart-rate zones, and no relative targets).
 */
export type WatchZones = 'vela' | 'intervals.icu' | 'watch';

export async function lastWatchSync(): Promise<WatchLastSync | null> {
  const key = await userKey(LAST_KEY);
  const raw = key ? await AsyncStorage.getItem(key) : null;
  try {
    return raw ? (JSON.parse(raw) as WatchLastSync) : null;
  } catch {
    return null;
  }
}

export type WatchOutcome =
  { ok: true; last: WatchLastSync; result: WatchSyncResult } | { ok: false; error: string };

interface WatchWeek {
  from: string;
  to: string;
  zones: WatchZones;
  plans: WatchPlan[];
}

/**
 * Makes the watch match her coming week. Only when she has turned it on.
 *
 * A failed read from the portal leaves the watch as it is: an empty answer is only
 * trusted when it came back as a real 200.
 */
export async function syncWatch(): Promise<WatchOutcome> {
  if (!VelaWatch) return { ok: false, error: 'This version of Vela cannot reach a watch.' };
  if (!(await isWatchOn())) return { ok: false, error: 'Apple Watch is off.' };

  const res = await portal<WatchWeek & { error?: string }>(
    `/api/app/watch-workouts?from=${today()}`,
  ).catch(() => null);
  if (!res) return { ok: false, error: 'No connection. Your watch keeps what it has.' };
  if (!res.ok || !Array.isArray(res.body?.plans))
    return { ok: false, error: res.body?.error ?? 'Could not read your plan.' };

  const week = res.body;
  let result: WatchSyncResult;
  try {
    result = await VelaWatch.sync(JSON.stringify(week.plans));
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'The watch did not answer.' };
  }

  const last: WatchLastSync = {
    at: Date.now(),
    onWatch: result.onWatch,
    planned: week.plans.length,
    unguided: week.plans.filter((p) => !p.guided).length,
    dropped: [...new Set(week.plans.flatMap((p) => p.dropped))],
    zones: week.zones,
  };
  const key = await userKey(LAST_KEY);
  if (key) await AsyncStorage.setItem(key, JSON.stringify(last)).catch(() => {});
  return { ok: true, last, result };
}

/**
 * Turns it on: Apple's own permission sheet, then the first sync.
 *
 * `denied` cannot be asked again from the app; only the iPhone's Settings app can change
 * it, so the message says so.
 */
export async function startWatch(): Promise<
  WatchOutcome | { ok: false; error: string; authorization: WatchAuthorization }
> {
  if (!VelaWatch) return { ok: false, error: 'This version of Vela cannot reach a watch.' };
  const key = await userKey(ON_KEY);
  if (!key) return { ok: false, error: 'Sign in first.' };
  let authorization: WatchAuthorization;
  try {
    authorization = await VelaWatch.requestAuthorization();
  } catch {
    authorization = 'unknown';
  }
  if (authorization !== 'authorized') {
    return {
      ok: false,
      authorization,
      error:
        authorization === 'denied' || authorization === 'restricted'
          ? 'Vela is not allowed to send workouts to your watch. You can allow it again in your iPhone’s Settings app.'
          : 'Vela needs your permission to send workouts to your Apple Watch.',
    };
  }
  await AsyncStorage.setItem(key, '1');
  return syncWatch();
}

/** Turns it off: Vela's workouts come off the watch, and stay off. */
export async function stopWatch(): Promise<void> {
  const on = await userKey(ON_KEY);
  const last = await userKey(LAST_KEY);
  if (on) await AsyncStorage.removeItem(on).catch(() => {});
  if (last) await AsyncStorage.removeItem(last).catch(() => {});
  await VelaWatch?.removeAll().catch(() => {});
}

/**
 * Before signing out: whoever uses the phone next must not find her sessions on the
 * watch. Her switch stays, so signing back in puts them back.
 */
export async function clearWatchForSignOut(): Promise<void> {
  await VelaWatch?.removeAll().catch(() => {});
}

async function syncIfDue(): Promise<void> {
  try {
    if (!VelaWatch) return;
    const lastKey = await userKey(LAST_KEY);
    if (!lastKey) return;
    if (!(await isWatchOn())) {
      // Workouts Vela left on the watch while this account has it off belong to someone
      // who signed out without the app clearing them, or to a switch-off that failed
      // halfway. WorkoutKit only shows Vela its own, so clearing them touches nothing else.
      const status = await VelaWatch.status();
      if (status.authorization === 'authorized' && (status.scheduled ?? 0) > 0)
        await VelaWatch.removeAll();
      return;
    }
    const last = await lastWatchSync();
    if (last && Date.now() - last.at < MIN_INTERVAL_MS) return;
    await syncWatch();
  } catch {
    // A background convenience: Profile is where a failure is reported, because there
    // she asked.
  }
}

/**
 * Mount once, inside the authenticated tree, next to the Apple Health sync. Armed only
 * for a consented client, like every other read of her plan.
 */
export function useAppleWatchAutoSync(): void {
  const { client, hasConsent } = useSession();
  const armed = Platform.OS === 'ios' && Boolean(VelaWatch) && Boolean(client) && hasConsent;
  const wasActive = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    if (!armed) return;
    void syncIfDue();
    const sub = AppState.addEventListener('change', (next) => {
      const returning = wasActive.current.match(/inactive|background/) && next === 'active';
      wasActive.current = next;
      if (returning) void syncIfDue();
    });
    return () => sub.remove();
  }, [armed, client?.id]);
}
