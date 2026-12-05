import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, Text, View } from 'react-native';
import { Body, Button, Card } from '@/components/kit';
import { useTheme } from '@/theme';
import { useCoachName } from '@/lib/session';
import { celebrate } from '@/lib/mascot';
import { useMetrics } from '@/lib/data';
import {
  isWatchOn,
  lastWatchSync,
  startWatch,
  stopWatch,
  syncWatch,
  watchAvailability,
  type WatchAvailability,
  type WatchLastSync,
} from '@/lib/appleWatch';
import {
  connectStrava,
  disconnectStrava,
  subscribeInAppleCalendar,
  subscribeInGoogleCalendar,
  stravaReturnMessage,
  syncStrava,
  useCalendarLinks,
  useStravaLink,
} from '@/lib/integrations';

const STRAVA_ORANGE = '#FC4C02';

/**
 * Where her training meets the rest of her phone.
 *
 * Strava: the button is orange and says "Connect with Strava" because Strava's brand
 * guidelines ask for exactly that. Calendar: two doors, because the two calendars open
 * differently — Apple subscribes from a webcal link on the spot, Google wants its own
 * add-by-URL page. Both get the same feed, with every session's exercises in the notes
 * and a link that marks the session done.
 */
export function ConnectionsCard() {
  const t = useTheme();
  const coach = useCoachName();
  const strava = useStravaLink();
  const calendar = useCalendarLinks();
  const [busy, setBusy] = useState<'connect' | 'sync' | 'disconnect' | null>(null);
  const router = useRouter();
  const params = useLocalSearchParams<{ strava?: string }>();

  // Back from Strava: say what happened, refresh the card, and clear the param so a
  // re-render does not say it twice.
  useEffect(() => {
    const message = stravaReturnMessage(params.strava);
    if (!message) return;
    void strava.reload();
    Alert.alert(message.title, message.body);
    router.setParams({ strava: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.strava]);

  async function onConnect() {
    setBusy('connect');
    const res = await connectStrava();
    setBusy(null);
    if (!res.ok) Alert.alert('Strava', res.error);
    // Otherwise Strava is now open in the browser; the deep link back lands on Profile,
    // which reads the outcome from its route params and reloads this card.
  }

  async function onSync() {
    setBusy('sync');
    const res = await syncStrava();
    setBusy(null);
    await strava.reload();
    if (res.imported > 0) celebrate('strava');
    if (res.error) Alert.alert('Could not sync', res.error);
    else
      Alert.alert(
        'Synced',
        res.imported === 0
          ? 'Nothing new on Strava.'
          : `${res.imported} new ${res.imported === 1 ? 'activity' : 'activities'}${res.matched ? `, ${res.matched} matched to your plan` : ''}.`,
      );
  }

  function onDisconnect() {
    Alert.alert('Disconnect Strava?', 'Activities already imported stay in your history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: async () => {
          setBusy('disconnect');
          const res = await disconnectStrava();
          setBusy(null);
          if (!res.ok) Alert.alert('Strava', res.error);
          else if (!res.deauthorized) {
            Alert.alert(
              'Disconnected here',
              'Strava did not confirm, so Vela may still be listed under Settings → My Apps on Strava. Remove it there too.',
            );
          }
          await strava.reload();
        },
      },
    ]);
  }

  return (
    <Card title="Connections">
      <View style={{ gap: 18 }}>
        <AppleHealthRow />

        <View style={{ height: 1, backgroundColor: t.border }} />

        <AppleWatchRow divider={<View style={{ height: 1, backgroundColor: t.border }} />} />

        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: STRAVA_ORANGE }}
            />
            <Body size={15} weight="medium" style={{ flex: 1 }}>
              Strava
            </Body>
            {strava.data && (
              <Body size={12} color={t.textMuted}>
                {strava.data.athleteName ?? 'Connected'}
              </Body>
            )}
          </View>
          <Body size={13} color={t.textSecondary} style={{ marginTop: 4, lineHeight: 18 }}>
            {strava.data
              ? `Runs and rides land here as sessions, with pace, heart rate, cadence and power for ${coach.ref}.${
                  strava.data.lastError ? `\nLast sync had a problem: ${strava.data.lastError}` : ''
                }`
              : 'Record a run on Strava and it counts as your session — pace, heart rate, cadence and power included.'}
          </Body>
          <View style={{ marginTop: 12 }}>
            {strava.data ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label={busy === 'sync' ? 'Syncing…' : 'Sync now'}
                    variant="secondary"
                    onPress={onSync}
                    disabled={busy !== null}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label={busy === 'disconnect' ? '…' : 'Disconnect'}
                    variant="secondary"
                    onPress={onDisconnect}
                    disabled={busy !== null}
                  />
                </View>
              </View>
            ) : (
              <Pressable
                onPress={onConnect}
                disabled={busy !== null}
                accessibilityRole="button"
                accessibilityLabel="Connect with Strava"
                style={({ pressed }) => ({
                  backgroundColor: STRAVA_ORANGE,
                  borderRadius: t.radius.pill,
                  paddingVertical: 15,
                  alignItems: 'center',
                  opacity: pressed || busy ? 0.85 : 1,
                })}
              >
                <Text style={{ fontFamily: t.font.displaySemi, fontSize: 15, color: '#FFFFFF' }}>
                  {busy === 'connect' ? 'Opening Strava…' : 'Connect with Strava'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={{ height: 1, backgroundColor: t.border }} />

        <View>
          <Body size={15} weight="medium">
            Your calendar
          </Body>
          <Body size={13} color={t.textSecondary} style={{ marginTop: 4, lineHeight: 18 }}>
            See every planned session in your own calendar, with the exercises in the notes and a
            link to mark the whole session done without opening the app.
          </Body>
          <Body size={12} color={t.textMuted} style={{ marginTop: 6, lineHeight: 17 }}>
            Your calendar app refreshes a subscribed calendar on its own schedule, so a new
            programme can take a while to appear. To see it now: in Apple Calendar, open Calendars
            and pull down; in Google Calendar it refreshes within a day.
          </Body>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Apple Calendar"
                variant="secondary"
                disabled={!calendar.data}
                onPress={() => calendar.data && subscribeInAppleCalendar(calendar.data)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Google Calendar"
                variant="secondary"
                disabled={!calendar.data}
                onPress={() => calendar.data && subscribeInGoogleCalendar(calendar.data)}
              />
            </View>
          </View>
        </View>
      </View>
    </Card>
  );
}

/**
 * Apple Health, as the first connection: where it stands, and the way in.
 *
 * The Health screen is where she grants access and syncs by hand; this row is the door
 * to it. Status is read from what actually arrived — the newest reading Vela holds from
 * Apple Health — rather than from the permission sheet, which iOS does not let an app
 * read back for read-only access.
 */
function AppleHealthRow() {
  const t = useTheme();
  const coach = useCoachName();
  const router = useRouter();
  // The same window the Health screen reads, so the two never disagree about whether
  // anything has arrived; an old last reading says so in words rather than as "not
  // connected".
  const metrics = useMetrics(['steps', 'resting_hr', 'hrv_ms', 'weight_kg', 'sleep_core_min'], 90);
  const latest = metrics.data
    .filter((m) => m.source === 'healthkit')
    .reduce<string | null>(
      (max, m) => (max === null || m.recordedAt > max ? m.recordedAt : max),
      null,
    );
  const connected = latest !== null;

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: connected ? t.status.good : t.textMuted,
          }}
        />
        <Body size={15} weight="medium" style={{ flex: 1 }}>
          Apple Health
        </Body>
        {connected && (
          <Body size={12} color={t.textMuted}>
            Last reading {sinceWords(latest)}
          </Body>
        )}
      </View>
      <Body size={13} color={t.textSecondary} style={{ marginTop: 4, lineHeight: 18 }}>
        {connected
          ? `Sleep, heart rate, HRV, steps and weight reach ${coach.ref} from Apple Health, and from any watch or app that writes to it.`
          : `Let Vela read sleep, heart rate, HRV, steps and weight from Apple Health, so ${coach.ref} sees how your body is coping, not just how the sessions went.`}
      </Body>
      <View style={{ marginTop: 12 }}>
        <Button
          label={connected ? 'Manage Apple Health' : 'Connect Apple Health'}
          variant={connected ? 'secondary' : 'primary'}
          onPress={() => router.push('/health')}
        />
      </View>
    </View>
  );
}

/**
 * Apple Watch: her sessions in the watch's Workout app, with the pace and heart rate to
 * hold in each part. Shown only on an iPhone whose Vela can reach a watch; on iOS 16 it
 * says what it needs.
 */
function AppleWatchRow({ divider }: { divider: ReactNode }) {
  const t = useTheme();
  const coach = useCoachName();
  const [availability, setAvailability] = useState<WatchAvailability | null>(null);
  const [on, setOn] = useState(false);
  const [last, setLast] = useState<WatchLastSync | null>(null);
  const [busy, setBusy] = useState<'start' | 'sync' | 'stop' | null>(null);

  const load = useCallback(async () => {
    const [a, isOn, l] = await Promise.all([watchAvailability(), isWatchOn(), lastWatchSync()]);
    setAvailability(a);
    setOn(isOn);
    setLast(l);
  }, []);

  // On every visit to Profile: the app may have synced in the background since.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Android, Expo Go, or an older binary under an update: nothing to offer.
  if (
    !availability ||
    (availability.kind === 'unavailable' &&
      (availability.why === 'platform' || availability.why === 'build'))
  )
    return null;

  const ready = availability.kind === 'ready';
  const allowed = ready && availability.status.authorization === 'authorized';

  async function onStart() {
    setBusy('start');
    const res = await startWatch();
    setBusy(null);
    await load();
    if (!res.ok) Alert.alert('Apple Watch', res.error);
    else
      Alert.alert(
        'On your Apple Watch',
        res.last.onWatch === 0
          ? 'Nothing to send in the coming week. New sessions follow when you open Vela.'
          : `${countWords(res.last.onWatch)} in the Workout app on your watch. Scroll down to Vela, and start the day's session there.`,
      );
  }

  async function onSync() {
    setBusy('sync');
    const res = await syncWatch();
    setBusy(null);
    await load();
    if (!res.ok) Alert.alert('Could not update your watch', res.error);
  }

  function onStop() {
    Alert.alert('Turn off Apple Watch?', 'Vela’s sessions come off your watch.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Turn off',
        style: 'destructive',
        onPress: async () => {
          setBusy('stop');
          await stopWatch();
          setBusy(null);
          await load();
        },
      },
    ]);
  }

  let text: string;
  if (!ready)
    text =
      availability.why === 'ios'
        ? 'Sending sessions to an Apple Watch needs iOS 17 or later on this iPhone.'
        : 'This iPhone cannot send sessions to an Apple Watch.';
  else if (!on)
    text =
      'Your runs on your Apple Watch, with the pace and heart rate to hold in each part. They wait in the Workout app on their day.';
  else if (!allowed)
    text =
      'Vela can no longer send workouts to your watch. Allow it again in your iPhone’s Settings app, then tap Try again.';
  else if (!last) text = 'On. Your sessions are on their way to your watch.';
  else
    text =
      (last.onWatch === 0
        ? 'Nothing for the watch in the coming week.'
        : `${countWords(last.onWatch)} for the coming week in the Workout app on your watch, under Vela.`) +
      (last.planned > last.onWatch
        ? ' Apple lets an app keep only a few at a time, so the rest follow as the week goes on.'
        : '');

  const notes: string[] = [];
  if (ready && on && allowed && last) {
    if (last.dropped.length)
      notes.push(
        `Left off on the watch: ${last.dropped.slice(0, 3).join(', ')}${last.dropped.length > 3 ? '…' : ''}. These need your zones, which ${coach.ref} sets in Vela.`,
      );
    else if (last.zones === 'watch' && last.onWatch > 0)
      notes.push('Heart-rate zones are your watch’s own.');
    if (last.unguided > 0 && last.onWatch > 0)
      notes.push(
        `${countWords(last.unguided)} without steps from ${coach.ref}: timed only, no pace or heart rate.`,
      );
    notes.push(`Updated ${sinceMinutes(last.at)}. New changes reach the watch when you open Vela.`);
  }

  return (
    <>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: on && allowed ? t.status.good : t.textMuted,
            }}
          />
          <Body size={15} weight="medium" style={{ flex: 1 }}>
            Apple Watch
          </Body>
        </View>
        <Body size={13} color={t.textSecondary} style={{ marginTop: 4, lineHeight: 18 }}>
          {text}
        </Body>
        {notes.length > 0 && (
          <Body size={12} color={t.textMuted} style={{ marginTop: 6, lineHeight: 17 }}>
            {notes.join('\n')}
          </Body>
        )}
        {ready && (
          <View style={{ marginTop: 12 }}>
            {!on ? (
              <Button
                label={busy === 'start' ? 'Sending…' : 'Send my runs to Apple Watch'}
                onPress={onStart}
                disabled={busy !== null}
              />
            ) : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label={
                      busy === 'sync' || busy === 'start'
                        ? 'Updating…'
                        : allowed
                          ? 'Update now'
                          : 'Try again'
                    }
                    variant="secondary"
                    onPress={allowed ? onSync : onStart}
                    disabled={busy !== null}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label={busy === 'stop' ? '…' : 'Turn off'}
                    variant="secondary"
                    onPress={onStop}
                    disabled={busy !== null}
                  />
                </View>
              </View>
            )}
          </View>
        )}
      </View>
      {divider}
    </>
  );
}

function countWords(n: number): string {
  return `${n} ${n === 1 ? 'session' : 'sessions'}`;
}

function sinceMinutes(at: number): string {
  const min = Math.floor((Date.now() - at) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return sinceWords(new Date(at).toISOString());
}

function sinceWords(iso: string | null): string {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}
