import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Card } from '@/components/kit';
import { useTheme } from '@/theme';

/**
 * The week's questions on Today, while they are unanswered: the one place the app asks
 * how the training is going, not just what was done.
 *
 * The daily check-in is not here: it is the verdict at the top of Today, where tapping it
 * opens the check-in. This card is the weekly reflection (app/wellness.tsx), which her
 * check-ins mostly fill in already, so it only asks her to confirm.
 *
 * The sentence is built from the week so far and the goal she gave, so it reads as a
 * question about her rather than a prompt about the app.
 */
export function CheckInCard({
  completed,
  due,
  goal,
  hasWrittenPlan = false,
}: {
  completed: number;
  due: number;
  goal: string | null;
  /** On a written programme or a weekly plan, "no sessions" is not "a quiet week". */
  hasWrittenPlan?: boolean;
}) {
  const t = useTheme();
  const router = useRouter();

  const week =
    due === 0
      ? hasWrittenPlan
        ? "This week's plan is written out for you."
        : 'Nothing prescribed for this week.'
      : completed === due
        ? `${completed} of ${due} sessions done this week — every one of them.`
        : `${completed} of ${due} sessions done this week.`;
  const ask = goal
    ? `How is the training feeling, and how close does “${goal}” feel right now?`
    : 'How is the training feeling, and how is the coaching going for you?';

  return (
    <Card fill={t.dark ? 'rgba(124,58,237,0.16)' : t.tint.lilac} style={{ borderRadius: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#7C3AED' }} />
        <Body size={11} weight="medium" color={t.textSecondary} style={{ letterSpacing: 0.6 }}>
          THIS WEEK&apos;S QUESTIONS
        </Body>
      </View>
      <Text
        style={{
          fontFamily: t.font.regular,
          fontSize: 16.5,
          lineHeight: 24,
          color: t.textPrimary,
          marginTop: 10,
        }}
      >
        {week} {ask}
      </Text>
      <Pressable
        onPress={() => router.push('/wellness')}
        accessibilityRole="button"
        style={({ pressed }) => ({
          marginTop: 16,
          backgroundColor: '#7C3AED',
          borderRadius: t.radius.pill,
          paddingVertical: 15,
          alignItems: 'center',
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Text style={{ fontFamily: t.font.displaySemi, fontSize: 15.5, color: '#FFFFFF' }}>
          Answer this week&apos;s questions →
        </Text>
      </Pressable>
    </Card>
  );
}
