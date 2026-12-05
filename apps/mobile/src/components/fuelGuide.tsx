import { useCallback } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { ChevronRight, Utensils } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fuelForSession, type FuelCard } from '@vela/shared';
import { Body, Card, Display, Screen } from '@/components/kit';
import { FuelCardView, SessionFuel } from '@/components/fuelCard';
import { FuelCheckCard } from '@/components/fuelCheck';
import { useTheme } from '@/theme';
import { hasFoodLog, useCoachName, useSession } from '@/lib/session';
import {
  today as todayIso,
  useFuelCards,
  useLuteal,
  useNutrition,
  useWeek,
  useWeightKg,
} from '@/lib/data';

/**
 * Fuel: fuelling for training. Today's card from the session, or the plate reminder on a
 * day without one, and the supplement cards her coach has published. No diary and no
 * numbers on the face — amounts sit behind a tap, and not at all for a client flagged for
 * restrictive patterns. Where her coach has turned the food log on, one card opens it.
 */
export function FuelGuide() {
  const t = useTheme();
  const coach = useCoachName();
  const insets = useSafeAreaInsets();
  const { client } = useSession();
  const week = useWeek();
  const fuel = useFuelCards();
  const restrictive = client?.restrictivePattern === true;
  const weightKg = useWeightKg();
  const cycle = useLuteal();
  const luteal = cycle.luteal;

  useFocusEffect(
    useCallback(() => {
      fuel.reload();
      cycle.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const today = week.todaySession;
  // A day without a session: the plate card, the second-half-of-cycle cue when she is in it,
  // and the golden rule — amounts worked out (or taken off) as on a session day.
  const rest = fuelForSession(fuel.data, 'easy', { restrictive, weightKg, luteal, rest: true });
  const plate = rest.main;
  const supplements = fuel.data.filter((c) => c.kind === 'supplement' && c.published);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: t.space.lg,
          paddingTop: insets.top + t.space.md,
          paddingBottom: 120,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Display size={28}>Fuel for today</Display>
        {today ? (
          <SessionFuel
            cards={fuel.data}
            session={today}
            restrictive={restrictive}
            weightKg={weightKg}
            luteal={luteal}
            bare
          />
        ) : (
          <>
            {plate && <FuelCardView card={plate} label="No session today · Build the plate" />}
            {rest.extras.map((c) => (
              <FuelCardView key={c.key} card={c} />
            ))}
          </>
        )}

        {hasFoodLog(client) && <FoodLogCard />}

        <FuelCheckCard />

        {supplements.length > 0 && (
          <>
            <Body
              size={11}
              weight="medium"
              color={t.textSecondary}
              style={{ letterSpacing: 0.5, marginTop: 8 }}
            >
              SUPPLEMENTS
            </Body>
            {supplements.map((s) => (
              <SupplementCard key={s.key} card={s} />
            ))}
            <Body size={12} color={t.textMuted}>
              No doses here on purpose: {coach.ref} sets any amount with you.
            </Body>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function SupplementCard({ card }: { card: FuelCard }) {
  const t = useTheme();
  const strong = card.evidence === 'strong';
  return (
    <Card style={{ borderRadius: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Body size={15} weight="semibold" style={{ flex: 1 }}>
          {card.title}
        </Body>
        {card.evidence && (
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: strong ? 'rgba(14,159,110,0.14)' : 'rgba(27,79,216,0.12)',
            }}
          >
            <Body size={11} weight="medium" color={strong ? t.status.good : t.brand[600]}>
              {strong ? 'Strong evidence' : 'Emerging evidence'}
            </Body>
          </View>
        )}
        {card.tag ? (
          <Body size={11.5} color={t.textSecondary}>
            {card.tag}
          </Body>
        ) : null}
      </View>
      {card.face.cue ? (
        <Body size={13.5} style={{ marginTop: 6, lineHeight: 19 }}>
          {card.face.cue}
        </Body>
      ) : null}
    </Card>
  );
}

/**
 * The way into the food log, with today's total on it. A line, not the diary: Fuel stays
 * about fuelling, and what she ate is one tap away for the athletes who log it.
 */
function FoodLogCard() {
  const t = useTheme();
  const nutrition = useNutrition(1);
  const day = todayIso();

  useFocusEffect(
    useCallback(() => {
      nutrition.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const kcal = Math.round(nutrition.data.days.find((d) => d.day === day)?.kcal ?? 0);
  const target = nutrition.data.target?.kcal ?? null;
  const line = nutrition.loading
    ? '…'
    : kcal === 0
      ? 'Nothing logged today'
      : target
        ? `${kcal.toLocaleString('en-GB')} of ${target.toLocaleString('en-GB')} kcal today`
        : `${kcal.toLocaleString('en-GB')} kcal today`;

  return (
    <Link href="/food" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={`Food log: ${line}. Open it`}>
        <Card style={{ borderRadius: 22, paddingVertical: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: t.dark ? 'rgba(232,162,0,0.16)' : '#FFF6E3',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Utensils size={17} color={t.status.warning} strokeWidth={2.1} />
            </View>
            <View style={{ flex: 1 }}>
              <Body size={15} weight="semibold">
                Food log
              </Body>
              <Body size={12.5} color={t.textSecondary} style={{ marginTop: 2 }}>
                {line}
              </Body>
            </View>
            <ChevronRight size={16} color={t.brand[600]} strokeWidth={2.5} />
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}
