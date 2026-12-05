import { useCallback, useState } from 'react';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activePlan, planMinutes, stateCounts } from '@vela/shared';
import {
  Body,
  Button,
  Card,
  ChipRow,
  Display,
  DosePill,
  Pill,
  PlanRow,
  PlanTag,
  Screen,
  StatTile,
} from '@/components/kit';
import { VelaIcon } from '@/components/brand';
import { HeroBand } from '@/components/hero';
import { Mascot, TrendGauge, type MascotMood } from '@/components/mascot';
import { CheckInCard } from '@/components/checkin';
import { CoachMessageCard } from '@/components/coachMessage';
import { Prose } from '@/components/prose';
import { Illustration } from '@/components/Illustration';
import { useTheme } from '@/theme';
import { useCoachName, useSession } from '@/lib/session';
import { useUpdateNeeded } from '@/lib/appVersion';
import {
  addDays,
  localDay,
  today,
  useNutrition,
  useSessionPlan,
  useSessionsBetween,
  useUpcoming,
  useWeek,
  weekAdherence,
  useAssignedProgram,
  useWeeklyPlan,
  useWellnessThisWeek,
} from '@/lib/data';
import { useDailyRead } from '@/lib/daily';
import { checkinVerdict, useTodayCheckin } from '@/lib/checkin';
import { syncHealthNow } from '@/lib/healthSync';
import { useVitality } from '@/lib/vitality';
import { useActivities } from '@/lib/integrations';
import { ActivityCard } from '@/components/activity-card';

/**
 * Today: four things, in the order she needs them.
 *
 * 1. How today is, in words: the mascot, one sentence, and the check-in's verdict ("Ease
 *    in · sleep was short"), or the way to check in.
 * 2. Today's session, with Start.
 * 3. Her coach's message, while it is unread.
 * 4. This week, in one card: the calendar, the week's plan and a written programme.
 *
 * Then what waits on her (the week's questions), the last recorded activity, and the
 * return-to-running check for a postpartum athlete. The check-in still gates the
 * prescription; it just says so in words now, and Start is no longer below the fold.
 */
export default function TodayScreen() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client } = useSession();
  const coach = useCoachName();
  const updateNeeded = useUpdateNeeded();
  const wellness = useWellnessThisWeek();

  const week = useWeek();
  const assigned = useAssignedProgram();
  const weekly = useWeeklyPlan();
  const upcoming = useUpcoming(3);
  const plan = useSessionPlan(week.todaySession?.id ?? null);
  const nutrition = useNutrition(1);
  const daily = useDailyRead();
  const checkin = useTodayCheckin();
  const vitality = useVitality(daily.current);
  const activities = useActivities(7);
  /** Today's session came from a recorded activity rather than the plan: no prescription to show. */
  const recorded = Boolean(
    week.todaySession && activities.data.some((a) => a.sessionId === week.todaySession!.id),
  );

  // Coming back from a finished session must not leave "Start session" on screen. The
  // logging screen writes the outcome and pops, so this tab has to refetch on focus
  // rather than trusting the data it loaded on mount.
  useFocusEffect(
    useCallback(() => {
      week.reload();
      nutrition.reload();
      wellness.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const [refreshing, setRefreshing] = useState(false);

  /**
   * Pull to refresh.
   *
   * Everything on this screen is a read of something that can change from elsewhere — a
   * session logged on another device, a plan the coach just assigned, an overnight
   * HealthKit backfill — so the gesture reloads all of it rather than one thing.
   *
   * The spinner is held until every read settles. Dropping it on the first response makes
   * the pull feel broken when the slowest number arrives a beat after the spinner leaves.
   */
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        week.reload(),
        nutrition.reload(),
        daily.reload(),
        checkin.reload(),
        plan.reload(),
        // A pull is an explicit ask, so it bypasses the automatic sync's interval and
        // re-reads Apple Health before the dials redraw. Without this the gesture claimed
        // to pick up "an overnight backfill" and did nothing of the kind — it reloaded the
        // same rows the backfill had not yet been imported into.
        syncHealthNow().then(() => vitality.reload()),
        assigned.reload(),
        weekly.reload(),
      ]);
    } finally {
      setRefreshing(false);
    }
    // Depends on the reloaders rather than on nothing. With an empty list this captured the
    // closures as they were at mount — and at mount `client` is still null, so every one of
    // them was a no-op that returned immediately and refreshed precisely nothing.
  }, [
    week.reload,
    nutrition.reload,
    daily.reload,
    checkin.reload,
    plan.reload,
    vitality.reload,
    assigned.reload,
    weekly.reload,
  ]);

  // Her name as her coach wrote it on the invite; the email's first word only as a last
  // resort, which is how "Marta.rossi" once greeted Marta.
  const fallback = client?.email.split('@')[0]?.split('.')[0] || 'there';
  const name = client?.firstName ?? fallback.charAt(0).toUpperCase() + fallback.slice(1);
  const descriptive =
    assigned.data?.kind === 'descriptive' && assigned.data.body ? assigned.data : null;
  const writtenPlan = Boolean(weekly.data) || assigned.data?.kind === 'descriptive';
  const todayIso = today();
  // The calendar's week, Monday to Sunday, as a programme's is.
  const calendarWeek = useSessionsBetween(mondayOfIso(todayIso), addDays(mondayOfIso(todayIso), 6));

  // Today's session as the readiness tap before it, or the coach's answer, made it.
  const todays = week.todaySession;
  const active = activePlan(plan.data, {
    readiness: todays?.readinessBefore ?? null,
    pfFlag: todays?.pfFlag ?? null,
    acute: todays?.acuteSymptom ?? null,
    adjustedTo: todays?.adjustedTo ?? null,
    adjustedNote: todays?.adjustedNote ?? null,
  });
  const mins = planMinutes(active.items.map((i) => ({ sets: i.sets, restSec: i.restSec })));

  const started = week.todaySession?.status === 'in_progress';
  const done = week.todaySession?.status === 'completed';

  // `useNutrition(1)` windows to today alone, so `days` holds at most one row. Reading the
  // rolled-up day rather than summing entries here keeps one definition of a daily total.
  const dayTotals = nutrition.data.days.find((d) => d.day === todayIso);
  const kcal = Math.round(dayTotals?.kcal ?? 0);
  // Counting is her coach's choice, off unless turned on, and never with a restrictive flag.
  // Off, Today says nothing about food: fuelling for the session is on the Fuel tab.
  const counting = client?.calorieTracking === true && client.restrictivePattern !== true;
  const target = nutrition.data.target?.kcal ?? null;
  const kcalWords = target
    ? `${Math.max(0, target - kcal).toLocaleString('en-GB')} kcal left`
    : kcal
      ? `${kcal.toLocaleString('en-GB')} kcal today`
      : 'No meals logged yet';
  const weekSoFar = weekAdherence(week.data);
  const verdict = checkin.today ? checkinVerdict(checkin.today) : null;

  /**
   * How the day is trending, as one figure: recovery when it has been read, otherwise
   * her own read, otherwise nothing. Above the middle mark she is up for it; below it she
   * is tired — the arc turns orange and the mascot is asleep before a single number says so.
   */
  const trend: number | null =
    vitality.recovery.score !== null
      ? vitality.recovery.score / 100
      : daily.current !== null
        ? daily.current / 4
        : null;
  const mascotMood: MascotMood = trend !== null && trend < 0.5 ? 'sleep' : 'greeting';

  /** A section of the This week card, set off from the one above it. */
  const section = {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.border,
  } as const;

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.space.lg,
          paddingBottom: t.space.xxl * 3,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={t.brand[600]}
            colors={[t.brand[600]]}
          />
        }
      >
        {updateNeeded && (
          <Card style={{ borderRadius: 18, paddingVertical: 14, marginTop: insets.top + 8 }}>
            <Body size={14} weight="semibold">
              A newer Vela is waiting
            </Body>
            <Body size={13} color={t.textSecondary} style={{ marginTop: 3, lineHeight: 18 }}>
              {coach.Ref} has added things to your programme that this version can&apos;t show. Open
              TestFlight and update Vela to see all of it.
            </Body>
          </Card>
        )}

        {/*
          1. How today is, in words. The mascot and the sentence, then the verdict: what her
          check-in suggested and why, or the way to check in. No percentages: "Recovery 62%"
          asked her to interpret a number; "Ease in · sleep was short" doesn't.
        */}
        <HeroBand>
          <View style={{ paddingTop: insets.top + 10, alignItems: 'center' }}>
            <TrendGauge
              value={trend}
              size={200}
              tone={trend !== null && trend >= 0.5 ? t.status.good : t.status.seriousFill}
            >
              <Mascot mood={mascotMood} size={138} />
            </TrendGauge>

            <Text
              style={{
                fontFamily: t.font.regular,
                fontSize: 15,
                lineHeight: 21,
                color: t.textPrimary,
                textAlign: 'center',
                marginTop: 4,
                paddingHorizontal: 8,
              }}
            >
              {/* The HRV decision-tree read is the coach's: it goes to the portal and the
                  coach's Claude, never to this screen. Here, a greeting or the recovery note. */}
              {vitality.recovery.score === null
                ? greeting(name, daily.current, done, Boolean(week.todaySession), writtenPlan)
                : vitality.recovery.note}
            </Text>

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 8,
                marginTop: 14,
                marginBottom: 8,
              }}
            >
              {verdict ? (
                <Pressable
                  onPress={() => router.push('/checkin')}
                  accessibilityRole="button"
                  accessibilityLabel={`Today: ${verdict}. Update your check-in`}
                  hitSlop={6}
                >
                  <Pill tone="brand">{verdict}</Pill>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => router.push('/checkin')}
                  accessibilityRole="button"
                  accessibilityLabel="Check in: how are you today?"
                  style={({ pressed }) => ({
                    backgroundColor: t.brand[600],
                    borderRadius: t.radius.pill,
                    paddingVertical: 8,
                    paddingHorizontal: 16,
                    transform: [{ scale: pressed ? 0.965 : 1 }],
                  })}
                >
                  <Body size={13.5} weight="medium" color="#FFFFFF">
                    Check in · how are you today?
                  </Body>
                </Pressable>
              )}
              {counting && (
                <Pressable
                  onPress={() => router.push('/(tabs)/nutrition')}
                  accessibilityRole="button"
                  accessibilityLabel={`${kcalWords}. Open your food log`}
                  hitSlop={6}
                >
                  <Pill tone="accent">{kcalWords}</Pill>
                </Pressable>
              )}
            </View>
          </View>
        </HeroBand>

        {/* 2. Today's session, with Start. On a written plan with nothing on the calendar
            there is no card here: the week is in the This week card below. */}
        {week.loading ? (
          <Card>
            <ActivityIndicator color={t.brand[600]} />
          </Card>
        ) : week.todaySession ? (
          <Card style={{ borderRadius: 22, paddingVertical: 22 }}>
            <PlanTag label={active.tag} tone={active.tone} />

            <Display size={24} style={{ marginTop: 12 }}>
              {week.todaySession.title}
            </Display>
            <Body size={13.5} color={t.textSecondary} style={{ marginTop: 4, lineHeight: 19 }}>
              {active.note}
            </Body>

            {week.todaySession.dayNotes && !recorded && (
              <View style={{ marginTop: 14 }}>
                <Prose body={week.todaySession.dayNotes} />
              </View>
            )}

            {recorded ? (
              <Body size={13} color={t.textSecondary} style={{ marginTop: 14 }}>
                Recorded on Strava — the details are in the activity card below.
              </Body>
            ) : active.items.length === 0 ? null : (
              <>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
                  <StatTile label="TIME" value={String(mins)} unit="min" dark flex={1.3} />
                  <StatTile label="MOVES" value={String(active.items.length)} />
                  <StatTile label="SETS" value={String(active.setCount)} />
                </View>

                <View style={{ marginTop: 12, gap: 6 }}>
                  {active.items.map((i) => (
                    <PlanRow
                      key={i.itemId}
                      name={i.exerciseName}
                      dose={
                        `${i.sets} × ${i.reps}` +
                        (!active.dropLoad && i.targetLoadKg ? ` · ${i.targetLoadKg} kg` : '')
                      }
                    />
                  ))}
                </View>
              </>
            )}

            <View style={{ marginTop: 22 }}>
              {done ? (
                <ChipRow>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: t.status.good,
                    }}
                  />
                  <Body size={13} color={t.textSecondary} style={{ flex: 1 }}>
                    Logged and sent to {coach.ref}. Nothing else needed today.
                  </Body>
                </ChipRow>
              ) : (
                <Link href={`/session/${week.todaySession.id}`} asChild>
                  <Button label={started ? 'Resume session' : 'Start session'} />
                </Link>
              )}
            </View>
          </Card>
        ) : writtenPlan ? null : (
          <Card title="Rest day" style={{ borderRadius: 22 }}>
            <View style={{ alignItems: 'center', marginBottom: t.space.md }}>
              <Illustration name="rest" width={168} />
            </View>
            <Body size={14} color={t.textSecondary}>
              Nothing scheduled today. Rest is part of the programme, not a gap in it.
            </Body>
            {upcoming.data.length > 0 && (
              <View style={{ marginTop: t.space.lg, gap: 6 }}>
                <Body size={11} weight="bold" color={t.textMuted} style={{ letterSpacing: 0.5 }}>
                  COMING UP
                </Body>
                {upcoming.data.map((s) => (
                  <View
                    key={s.id}
                    style={{
                      backgroundColor: t.softFill,
                      borderRadius: t.radius.md,
                      paddingVertical: 11,
                      paddingHorizontal: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <Body size={15} weight="medium" style={{ flex: 1 }}>
                      {s.title}
                    </Body>
                    <DosePill>{friendlyDate(s.scheduledDate, todayIso)}</DosePill>
                  </View>
                ))}
              </View>
            )}
          </Card>
        )}

        {/* 3. Her coach's message, while it is unread. */}
        <CoachMessageCard />

        {/*
          4. This week, in one card: the calendar's tally and the way into it, the plan the
          coach wrote for the week (on the portal or from the coach's Claude, read live), and
          a written programme. Three cards before; one question ("what is my week?") now.
        */}
        <Card style={{ borderRadius: 22, paddingVertical: 18 }}>
          <Link href={{ pathname: '/calendar', params: { view: 'week', date: todayIso } }} asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`This week: ${calendarLine(assigned.data, calendarWeek.data, todayIso)}. Open your calendar`}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    backgroundColor: t.brand[50],
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{ fontFamily: t.font.displaySemi, fontSize: 15, color: t.brand[600] }}
                  >
                    {Number(todayIso.slice(8, 10))}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Body size={15} weight="semibold">
                    This week
                  </Body>
                  <Body size={12.5} color={t.textSecondary} style={{ marginTop: 2 }}>
                    {calendarLine(assigned.data, calendarWeek.data, todayIso)}
                  </Body>
                </View>
                <ChevronRight size={16} color={t.brand[600]} strokeWidth={2.5} />
              </View>
            </Pressable>
          </Link>

          {weekly.data && (
            <Link href="/weekly" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Read this week's plan"
                style={section}
              >
                <PlanTag
                  label={weeklyLabel(weekly.data.weekStart, todayIso, coach.ref)}
                  tone={t.brand[600]}
                />
                <Body size={15} style={{ marginTop: 10, lineHeight: 21 }} numberOfLines={5}>
                  {weekly.data.body}
                </Body>
                <Body size={12} color={t.textMuted} style={{ marginTop: 8 }}>
                  {`Updated ${friendlyDate(localDay(weekly.data.updatedAt), todayIso)}${
                    weekly.data.via === 'assistant' ? ' · drafted with an assistant' : ''
                  }`}
                </Body>
                <Body size={13} weight="medium" color={t.brand[600]} style={{ marginTop: 8 }}>
                  Read it through →
                </Body>
              </Pressable>
            </Link>
          )}

          {/* A written programme: the text is the plan. Under a weekly plan it folds to a
              line, since the week's plan is the thing to read. */}
          {descriptive && (
            <Link href="/program" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Read your programme"
                style={section}
              >
                {weekly.data ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Body size={13} color={t.textSecondary} style={{ flex: 1 }} numberOfLines={1}>
                      Your programme · {descriptive.name}
                    </Body>
                    <Body size={13} weight="medium" color={t.brand[600]}>
                      Read →
                    </Body>
                  </View>
                ) : (
                  <>
                    <PlanTag label="YOUR PROGRAMME" tone={t.brand[600]} />
                    <Display size={20} style={{ marginTop: 10 }}>
                      {descriptive.name}
                    </Display>
                    <Body
                      size={14}
                      color={t.textSecondary}
                      style={{ marginTop: 6, lineHeight: 20 }}
                      numberOfLines={4}
                    >
                      {descriptive.body}
                    </Body>
                    <Body size={13} weight="medium" color={t.brand[600]} style={{ marginTop: 12 }}>
                      Read it through →
                    </Body>
                  </>
                )}
              </Pressable>
            </Link>
          )}
        </Card>

        {/* The week's questions, while they wait. The daily check-in is the verdict above. */}
        {!wellness.loading && wellness.data === null && Boolean(client) && (
          <CheckInCard
            completed={weekSoFar.completed}
            due={weekSoFar.due}
            goal={client?.goal ?? null}
            hasWrittenPlan={writtenPlan}
          />
        )}

        {activities.data[0] && (
          <ActivityCard
            activity={activities.data[0]}
            note={
              activities.data[0].sessionId &&
              week.todaySession &&
              activities.data[0].sessionId === week.todaySession.id
                ? `Counted as today's ${week.todaySession.title.toLowerCase()}.`
                : activities.data[0].sessionId
                  ? 'Counted as a session in your plan.'
                  : undefined
            }
          />
        )}

        {client?.weeksPostpartum != null && (
          <Link href="/readiness" asChild>
            <Pressable accessibilityRole="button">
              <Card
                fill={t.dark ? 'rgba(92,135,247,0.12)' : t.tint.peach}
                style={{ borderRadius: 22 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.lg }}>
                  <VelaIcon name="readiness" size={28} color={t.brand[600]} strokeWidth={2} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: t.font.displaySemi,
                        fontSize: 15,
                        letterSpacing: -0.3,
                        color: t.textPrimary,
                      }}
                    >
                      {client.weeksPostpartum >= 12
                        ? 'Return to running: ready to check?'
                        : 'Return to running, from week 12'}
                    </Text>
                    <Body size={12} color={t.textSecondary} style={{ marginTop: 2 }}>
                      {client.weeksPostpartum >= 12
                        ? `Seven load tests and four strength tests, with ${coach.ref}`
                        : `You're at week ${client.weeksPostpartum} — we'll build the base first`}
                    </Body>
                  </View>
                </View>
              </Card>
            </Pressable>
          </Link>
        )}
      </ScrollView>
    </Screen>
  );
}

/**
 * The one sentence on the day, before recovery has been read.
 *
 * Warm but flat, per the handoff — no exclamation marks and no hype. It states the
 * situation and stops; the session card does the explaining.
 */
function greeting(
  name: string,
  readiness: number | null,
  done: boolean,
  hasSession: boolean,
  writtenPlan: boolean,
): string {
  if (done) return `That's it logged, ${name}. Nothing else needed today.`;
  // On a written plan nothing sits on the calendar by the day; the week is in the text.
  if (!hasSession && writtenPlan)
    return `Your week is written out below, ${name}. Read it when you're ready.`;
  if (!hasSession) return `No session today, ${name}. Rest counts as programme.`;
  if (readiness === null)
    return `Morning, ${name}. Tell me how today feels and I'll set the session.`;
  if (readiness <= 1) return `Gently today, ${name}. Something is better than the full thing.`;
  if (readiness >= 4) return `You're in good shape today, ${name}. There's room if you want it.`;
  return `Good to see you, ${name}. Today is ready when you are.`;
}

/** "FROM FRANCESCA", or which week the plan is for when it is not this one. */
function weeklyLabel(weekStart: string, todayIso: string, coachRef: string): string {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(y!, (m ?? 1) - 1, d ?? 1);
  const monday = addDays(todayIso, -((dt.getDay() + 6) % 7));
  const from = `FROM ${coachRef.toUpperCase()}`;
  if (weekStart === monday) return from;
  const date = friendlyDate(weekStart, todayIso).toUpperCase();
  return weekStart > monday ? `STARTS ${date} · ${from}` : `WEEK OF ${date} · ${from}`;
}

function friendlyDate(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'Today';
  if (iso === addDays(todayIso, 1)) return 'Tomorrow';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y!, (m ?? 1) - 1, d ?? 1);
  return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Week 2 of 5 · 3 done, 1 missed, 2 to come", or what can be said with less. */
function calendarLine(
  program: { kind: string; startDate: string; durationWeeks: number } | null,
  weekSessions: { scheduledDate: string; status: string; programDayId: string | null }[],
  todayIso: string,
): string {
  const c = stateCounts(weekSessions, todayIso);
  const tally = `${c.done} done, ${c.missed} missed, ${c.planned} to come`;
  if (program && program.kind === 'structured') {
    const weekNo =
      Math.floor(
        (new Date(`${todayIso}T00:00:00Z`).getTime() -
          new Date(`${program.startDate}T00:00:00Z`).getTime()) /
          86_400_000 /
          7,
      ) + 1;
    if (weekNo >= 1 && weekNo <= program.durationWeeks)
      return `Week ${weekNo} of ${program.durationWeeks} · ${tally}`;
  }
  return c.done + c.missed + c.planned > 0 ? tally : 'Nothing on the calendar';
}

function mondayOfIso(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDays(iso, d === 0 ? -6 : 1 - d);
}
