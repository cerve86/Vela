import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveWellness } from '@vela/api';
import { wellnessFromCheckins } from '@vela/shared';
import { Body, Button, Card, Display, Screen } from '@/components/kit';
import { ChoiceChips } from '@/components/scales';
import { useTheme } from '@/theme';
import { useCoachName, useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { startOfWeek, today } from '@/lib/data';
import { useWeekCheckins } from '@/lib/checkin';

/**
 * The week's four questions: sleep, fatigue, soreness, stress, each 1–5.
 *
 * One scale direction for all four, 1 good and 5 bad, with the words on every chip, so
 * nobody has to remember which way round sleep goes. Her physio reads them beside her
 * readiness taps; nothing here changes a session on its own.
 *
 * Her daily check-ins already answer three of them (sleep, energy as tiredness, legs as
 * soreness), so those come filled in from the week's check-ins for her to confirm or
 * change, and stress, the one they don't cover, comes first. Filled in, never saved
 * unseen: what reaches her physio is what she sent.
 */
type Key = 'sleep' | 'fatigue' | 'soreness' | 'stress';

const QUESTIONS: { key: Key; title: string; words: [string, string, string, string, string] }[] = [
  {
    key: 'sleep',
    title: 'How have you slept this week?',
    words: ['Great', 'Good', 'OK', 'Poor', 'Very poor'],
  },
  {
    key: 'fatigue',
    title: 'How tired have you felt?',
    words: ['Fresh', 'Fine', 'Some days tired', 'Tired', 'Exhausted'],
  },
  {
    key: 'soreness',
    title: 'How sore are your muscles?',
    words: ['Not at all', 'A little', 'Some', 'Quite sore', 'Very sore'],
  },
  {
    key: 'stress',
    title: 'How stressed have you been?',
    words: ['Relaxed', 'A little', 'Some', 'Quite', 'Very'],
  },
];

export default function WellnessScreen() {
  const t = useTheme();
  const coach = useCoachName();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client } = useSession();
  const week = useWeekCheckins();
  const [answers, setAnswers] = useState<Partial<Record<Key, number>>>({});
  // The answers filled in from her check-ins that she has not tapped yet.
  const [filled, setFilled] = useState<Key[]>([]);
  // As they were filled in, for the order and the intro: a tap must not move a card.
  const [fromWeek, setFromWeek] = useState<Key[]>([]);
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded || week.loading) return;
    const from = wellnessFromCheckins(week.rows.map((r) => r.answers));
    // Only into answers she hasn't given while they loaded.
    const keys = (Object.keys(from) as (keyof typeof from)[]).filter(
      (k) => from[k] !== undefined && answers[k] === undefined,
    );
    setAnswers((a) => ({ ...Object.fromEntries(keys.map((k) => [k, from[k]])), ...a }));
    setFilled(keys);
    setFromWeek(keys);
    setSeeded(true);
  }, [seeded, week.loading, week.rows, answers]);
  // What she still has to answer first, then what her check-ins filled in.
  const ordered = [
    ...QUESTIONS.filter((q) => !fromWeek.includes(q.key)),
    ...QUESTIONS.filter((q) => fromWeek.includes(q.key)),
  ];
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete = QUESTIONS.every((q) => answers[q.key] !== undefined);

  async function save() {
    if (!client || !complete) return;
    setSaving(true);
    setError(null);
    const { error: saveError } = await saveWellness(supabase, client.id, startOfWeek(today()), {
      sleep: answers.sleep!,
      fatigue: answers.fatigue!,
      soreness: answers.soreness!,
      stress: answers.stress!,
    });
    setSaving(false);
    if (saveError) setError('Could not save that. Try again in a moment.');
    else router.back();
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: t.space.lg,
          paddingTop: Math.min(insets.top, 12) + t.space.lg,
          paddingBottom: t.space.xxl,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Display size={28}>This week</Display>
        <Body size={14} color={t.textSecondary} style={{ lineHeight: 20 }}>
          {fromWeek.length
            ? `${fromWeek.length === 3 ? 'Three' : fromWeek.length === 2 ? 'Two' : 'One'} of these come from your check-ins this week: change anything that’s off. Think about the week as a whole.`
            : `Four quick questions for ${coach.ref}. Think about the week as a whole.`}
        </Body>

        {ordered.map((q) => (
          <Card key={q.key} style={{ borderRadius: 22 }}>
            <Body size={15} weight="medium">
              {q.title}
            </Body>
            <View style={{ marginTop: 12 }}>
              <ChoiceChips
                options={q.words.map((w, i) => ({ value: String(i + 1), label: w }))}
                value={answers[q.key] !== undefined ? String(answers[q.key]) : null}
                onChange={(v) => {
                  setAnswers((a) => ({ ...a, [q.key]: Number(v) }));
                  setFilled((f) => f.filter((k) => k !== q.key));
                }}
              />
            </View>
            {filled.includes(q.key) && (
              <Body size={12} color={t.textSecondary} style={{ marginTop: 10 }}>
                From your check-ins this week. Tap to change.
              </Body>
            )}
          </Card>
        ))}

        {error && (
          <Body size={13} color={t.status.critical} style={{ textAlign: 'center' }}>
            {error}
          </Body>
        )}
        <Button
          label={saving ? 'Saving…' : `Send to ${coach.ref}`}
          disabled={!complete || saving}
          onPress={() => void save()}
        />
        <Button label="Not now" variant="secondary" onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}
