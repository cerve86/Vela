import { requireOptionalNativeModule } from 'expo';

/**
 * The Swift side (ios/VelaWatchModule.swift): Vela's sessions as WorkoutKit workouts,
 * scheduled on the athlete's Apple Watch.
 *
 * Optional: a build without the module (Expo Go, Android, web, an older binary under an
 * OTA update) gets `null`, and every caller treats that as "not on this phone".
 */

export type WatchAuthorization =
  'notDetermined' | 'restricted' | 'denied' | 'authorized' | 'unknown' | 'unsupported';

export interface WatchStatus {
  supported: boolean;
  /** Why not: `ios` before iOS 17, `device` when WorkoutKit says no (an iPad, a simulator). */
  reason?: 'ios' | 'device';
  authorization?: WatchAuthorization;
  /** How many workouts Apple lets one app keep on the watch. */
  limit?: number;
  /** How many of Vela's are there now (only once authorized). */
  scheduled?: number;
}

export interface WatchSyncResult {
  added: number;
  removed: number;
  kept: number;
  /** Plans the watch could not take (an unknown sport, a bad id). */
  skipped: string[];
  onWatch: number;
  limit: number;
}

interface VelaWatchNative {
  status(): Promise<WatchStatus>;
  requestAuthorization(): Promise<WatchAuthorization>;
  /** JSON of WatchPlan[] from the portal; the watch is made to match it. */
  sync(json: string): Promise<WatchSyncResult>;
  removeAll(): Promise<void>;
}

export const VelaWatch = requireOptionalNativeModule<VelaWatchNative>('VelaWatch');
