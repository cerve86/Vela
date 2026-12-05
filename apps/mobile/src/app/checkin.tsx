import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { AccessibilityInfo, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { saveCheckin } from '@vela/api';
import {
  CHECKIN_PILL,
  CHECKIN_QUESTIONS,
  checkinAnswered,
  checkinRead,
  checkinReadiness,
  lastSessionFromRpe,
  type CheckinAnswer,
  type CheckinAnswers,
} from '@vela/shared';
import { Body, Button, Card, Screen } from '@/components/kit';
import { ChoiceChips } from '@/components/scales';
import { useTheme } from '@/theme';
import { useCoachName, useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { addDays, today, useSessionsBetween } from '@/lib/data';
import { useDailyRead } from '@/lib/daily';
import { useVitality } from '@/lib/vitality';
import { checkinContext, useTodayCheckin } from '@/lib/checkin';
import { celebrate } from '@/lib/mascot';

/**
 * The daily check-in: sleep, legs, energy and how the last session felt.
 *
 * The same four questions as the companion, with the same suggestion from the answers
 * (packages/shared checkin.ts), saved to the same row, so she never answers twice. On a
 * rest day it is two. Her HRV week can make the suggestion gentler, never harder than she
 * feels. It sets where today's session starts; she can still change that before she starts.
 */
export default function CheckinScreen() {
  const t = useTheme();
  const coach = useCoachName();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client } = useSession();
  const day = today();

  const saved = useTodayCheckin();
  const sessions = useSessionsBetween(addDays(day, -14), addDays(day, 7));
  const daily = useDailyRead();
  const vitality = useVitality(null);

  const ctx = useMemo(() => checkinContext(sessions.data, day), [sessions.data, day]);
  const [answers, setAnswers] = useState<CheckinAnswers>({});
  // "Last session felt", filled in from the effort she logged, until she taps it.
  const [effortFilled, setEffortFilled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Her saved answers first; then the logged effort, only into an empty answer and only
  // once the saved check-in has loaded, so it can never overwrite one she gave.
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded || saved.loading || sessions.loading) return;
    const start: CheckinAnswers = { ...(saved.today?.answers ?? {}) };
    if (start.last_session === undefined && answers.last_session === undefined && ctx.effort) {
      start.last_session = lastSessionFromRpe(ctx.effort.rpe);
      setEffortFilled(true);
    }
    setAnswers((a) => ({ ...start, ...a }));
    setSeeded(true);
  }, [seeded, saved.loading, saved.today, sessions.loading, ctx.effort, answers]);

  const g = vitality.guidance;
  const done = checkinAnswered(answers, ctx.keys);
  const read = done
    ? checkinRead(answers, ctx.keys, {
        prevHard: ctx.prevHard,
        hrv: g ? { stance: g.stance, firm: g.firm } : null,
      })
    : null;
  const again = saved.today !== null;

  async function save() {
    if (!client || !read) return;
    setSaving(true);
    setError(null);
    // Only the questions asked today: on a rest day legs and the last session stay as
    // they were.
    const given: CheckinAnswers = {};
    for (const k of ctx.keys) given[k] = answers[k];
    const { error: saveError } = await saveCheckin(supabase, {
      clientId: client.id,
      logDate: day,
      answers: given,
      verdict: ctx.restDay ? 'rest' : read.band,
    });
    if (saveError) {
      setSaving(false);
      setError('Not saved. Check your connection and try again.');
      return;
    }
    // The readiness Today, the recovery score and her coach's chart read. A read locked
    // earlier in this window (and past its fifteen minutes) stands; the check-in itself
    // has today's answers either way.
    const readiness = checkinReadiness(given, ctx.keys, read.band);
    if (daily.amendable) await daily.amend(readiness);
    else if (daily.read.reads[daily.openWindow] === undefined) await daily.lock(readiness);
    setSaving(false);
    if (!again) celebrate('read');
    router.back();
  }

  const effortLine = ctx.effort
    ? `Filled in from the effort you logged after ${ctx.effort.title} (${ctx.effort.rpe}/10). Tap to change.`
    : null;
  const lead = read?.reasons.length
    ? read.reasons.join(', ').replace(/^./, (x) => x.toUpperCase()) + '. '
    : '';
  const pill = read ? (ctx.restDay ? 'Rest day' : CHECKIN_PILL[read.band]) : '';
  const message = !read
    ? ''
    : ctx.restDay
      ? read.felt === 'go'
        ? 'Enjoy it.'
        : `${lead}Rest and gentle mobilisation today, and an early night.`
      : read.band === 'go'
        ? 'Today’s training as written.'
        : read.band === 'ease'
          ? `${lead}Trim today a little: a bit shorter, or a bit easier.`
          : `${lead}Keep today easy, or rest and do some gentle mobilisation.`;

  // Said aloud when her own tap changes it, not when her saved answers load.
  const touched = useRef(false);
  const spoken = useRef('');
  useEffect(() => {
    if (!touched.current || !read || spoken.current === pill + message) return;
    spoken.current = pill + message;
    AccessibilityInfo.announceForAccessibility(`${pill}. ${message}`);
  }, [read, pill, message]);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.space.lg,
          paddingTop: insets.top + t.space.md,
          paddingBottom: t.space.xxl,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back to Today"
            style={({ pressed }) => ({
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: t.surface,
              borderWidth: 1,
              borderColor: t.border,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ scale: pressed ? 0.965 : 1 }],
            })}
          >
            <ChevronLeft size={16} color={t.textPrimary} strokeWidth={2.5} />
          </Pressable>
          {ctx.restDay && (
            <Body size={12.5} weight="medium" color={t.textSecondary}>
              Rest day
            </Body>
          )}
        </View>

        <Text
          accessibilityRole="header"
          style={{
            fontFamily: t.font.displaySemi,
            fontSize: 32,
            letterSpacing: -1.1,
            lineHeight: 35,
            color: t.textPrimary,
            marginTop: 6,
          }}
        >
          {again ? 'Update your\ncheck-in' : 'How are you\ntoday?'}
        </Text>
        <Body size={13.5} color={t.textSecondary} style={{ marginTop: -6, lineHeight: 19 }}>
          {ctx.restDay
            ? 'Rest day, so just two questions.'
            : 'A few taps and Vela suggests how to take today. A nudge, never an order.'}
        </Body>

        {CHECKIN_QUESTIONS.filter((q) => ctx.keys.includes(q.key)).map((q) => {
          const filled = q.key === 'last_session' && effortFilled;
          return (
            <Card key={q.key} style={{ borderRadius: 22 }}>
              <Body size={15} weight="medium">
                {q.name}
              </Body>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={q.name}
                accessibilityHint={filled && effortLine ? effortLine : undefined}
                style={{ marginTop: 12 }}
              >
                <ChoiceChips
                  options={q.options.map((label, i) => ({ value: String(i), label }))}
                  value={answers[q.key] !== undefined ? String(answers[q.key]) : null}
                  onChange={(v) => {
                    touched.current = true;
                    if (q.key === 'last_session') setEffortFilled(false);
                    setAnswers((a) => ({ ...a, [q.key]: Number(v) as CheckinAnswer }));
                  }}
                />
              </View>
              {filled && effortLine && (
                <Body size={12} color={t.textSecondary} style={{ marginTop: 10, lineHeight: 17 }}>
                  {effortLine}
                </Body>
              )}
            </Card>
          );
        })}

        {read && (
          <Card fill={t.dark ? 'rgba(37,99,235,0.14)' : t.brand[50]} style={{ borderRadius: 22 }}>
            <View
              style={{
                alignSelf: 'flex-start',
                backgroundColor: t.brand[600],
                borderRadius: t.radius.pill,
                paddingVertical: 5,
                paddingHorizontal: 12,
              }}
            >
              <Body size={12.5} weight="medium" color="#FFFFFF">
                {pill}
              </Body>
            </View>
            <Body size={14.5} style={{ marginTop: 10, lineHeight: 21 }}>
              {message}
            </Body>
            {!ctx.restDay && (
              <Body size={12.5} color={t.textSecondary} style={{ marginTop: 8, lineHeight: 18 }}>
                Today’s session starts from this. You can change it before you start.
              </Body>
            )}
          </Card>
        )}

        {error && (
          <Body size={13} color={t.status.critical} style={{ textAlign: 'center' }}>
            {error}
          </Body>
        )}
        <Button
          label={saving ? 'Saving…' : again ? 'Update check-in' : 'Save check-in'}
          disabled={!done || saving || !seeded}
          onPress={() => void save()}
        />

        <Body size={11} color={t.textMuted} style={{ textAlign: 'center', lineHeight: 16 }}>
          {coach.Ref} sees your check-in.
        </Body>
      </ScrollView>
    </Screen>
  );
}
