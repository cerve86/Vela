import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clock } from 'lucide-react-native';
import {
  activePlan,
  CHECKIN_PILL,
  FUEL_BARRIER_LABEL,
  FUEL_ENOUGH_LABEL,
  FUEL_FOLLOWED_LABEL,
  FUEL_GUT_LABEL,
  asksFuelCheck,
  fuelForSession,
  fuelTypeFor,
  painLabel,
  readinessGate,
  type FuelBarrier,
  type FuelEnough,
  type FuelFollowed,
} from '@vela/shared';
import {
  Body,
  Button,
  Card,
  Display,
  DosePill,
  PainScale,
  PlanTag,
  Screen,
} from '@/components/kit';
import { Prose } from '@/components/prose';
import { Rise, Tap } from '@/components/motion';
import { CelebrationCard } from '@/components/session-kit';
import { MoveRequestCard } from '@/components/moveRequest';
import { LeanExtras } from '@/components/leanItem';
import { SessionFuel } from '@/components/fuelCard';
import {
  ACUTE_OPTIONS,
  ChoiceChips,
  NumberScale,
  PAIN_LOCATIONS,
  READINESS_WORD,
  RPE_WORD,
} from '@/components/scales';
import { useTheme } from '@/theme';
import { useCoachName, useSession } from '@/lib/session';
import { useReachCoach } from '@/lib/contact';
import { useFuelCards, useLuteal, useSessionMeta, useSessionPlan, useWeightKg } from '@/lib/data';
import { clock, useSessionLog } from '@/lib/sessionLog';
import { freshnessFromToday, useTodayCheckin } from '@/lib/checkin';

/**
 * A session: before, during, after.
 *
 * Before, she says how fresh she feels (0–10, the gate; it starts from today's check-in when
 * she has done one, and she can change it), anything acute, the pelvic-floor
 * question when her physio has it on, and her symptom score. During, the movements are a
 * sheet to read — no ticking. After, how hard it was, how much of it she did, and how it
 * feels now. What she says before is written at once, because it decides today and raises
 * any flag for her physio; the report goes when she sends it.
 */
type Phase = 'pre' | 'during' | 'after' | 'held';

const readinessColor = (n: number) => (n <= 2 ? '#C4184A' : n <= 6 ? '#E8A200' : '#0E9F6E');
const rpeColor = (n: number) => (n <= 3 ? '#0E9F6E' : n <= 6 ? '#E8A200' : '#C4184A');

export default function SessionScreen() {
  const t = useTheme();
  const coach = useCoachName();
  const reach = useReachCoach();
  const router = useRouter();
  // Presented as a sheet, which never reaches the status bar.
  const insets = useSafeAreaInsets();
  const topPad = Math.min(insets.top, 12);

  const { client } = useSession();
  const { id: sessionId } = useLocalSearchParams<{ id: string }>();
  const plan = useSessionPlan(sessionId ?? null);
  const meta = useSessionMeta(sessionId ?? null);
  const log = useSessionLog(sessionId ?? null);
  const fuel = useFuelCards();
  const weightKg = useWeightKg();
  const { luteal } = useLuteal();

  const [phase, setPhase] = useState<Phase>('pre');
  const [readiness, setReadiness] = useState<number | null>(null);
  const [acute, setAcute] = useState<string>('none');
  const [pfFlag, setPfFlag] = useState<'no' | 'yes' | null>(null);
  const [painBefore, setPainBefore] = useState<number | null>(0);
  const [painLocation, setPainLocation] = useState<string | null>(null);
  const [rpe, setRpe] = useState<number | null>(null);
  const [completion, setCompletion] = useState<'all' | 'some' | 'none' | null>(null);
  const [painAfter, setPainAfter] = useState<number | null>(null);
  const [painAfterLocation, setPainAfterLocation] = useState<string | null>(null);
  const [fuelFollowed, setFuelFollowed] = useState<FuelFollowed | null>(null);
  const [fuelEnough, setFuelEnough] = useState<FuelEnough | null>(null);
  const [fuelGut, setFuelGut] = useState<number | null>(null);
  const [fuelBarrier, setFuelBarrier] = useState<FuelBarrier | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);

  // Freshness starts from today's check-in, so she isn't asked how she feels twice in a
  // morning. Once, before she has tapped it, and never over a session already started.
  const checkin = useTodayCheckin();
  const fromCheckin = useMemo(() => freshnessFromToday(checkin.today), [checkin.today]);
  const [freshFromCheckin, setFreshFromCheckin] = useState(false);
  const seededFresh = useRef(false);
  useEffect(() => {
    if (seededFresh.current || !fromCheckin || readiness !== null || log.started) return;
    seededFresh.current = true;
    setReadiness(fromCheckin.value);
    setFreshFromCheckin(true);
  }, [fromCheckin, readiness, log.started]);

  const loading = plan.loading || meta.loading || !log.restored;
  const title = meta.data?.title ?? 'Session';
  const dayNotes = meta.data?.dayNotes ?? null;
  const pfGate = client?.pfGate === true;
  const restrictive = client?.restrictivePattern === true;

  // A session that had a fuel card — long, quality or strength, published — asks after it
  // whether the fuelling worked. Not on a day she did none of it.
  const fuelType = meta.data
    ? fuelTypeFor({
        discipline: meta.data.discipline,
        title: meta.data.title,
        notes: meta.data.dayNotes,
        override: meta.data.fuelType,
      })
    : null;
  const fuelled =
    fuelType !== null &&
    asksFuelCheck(fuelType) &&
    fuelForSession(fuel.data, fuelType, { restrictive }).main?.kind === 'session';
  const asksFuel = fuelled && completion !== 'none';

  // Before she starts, the plan follows what she is tapping; once started, what she sent.
  const said = log.before;
  const active = activePlan(plan.data, {
    readiness: said?.readiness ?? readiness,
    pfFlag: said ? said.pfFlag : pfFlag === 'yes',
    acute: said?.acute ?? null,
    adjustedTo: meta.data?.adjustedTo ?? null,
    adjustedNote: meta.data?.adjustedNote ?? null,
  });

  // Movements behind a gate her physio has not cleared her through, left out until then.
  const waiting = plan.data.filter((i) => i.gateOpen === false).length;

  // Resuming lands where she left off.
  if (phase === 'pre' && log.started) setPhase('during');

  async function start() {
    if (readiness === null) {
      setNudge('Tap how fresh you feel first — it sets today.');
      return;
    }
    if (pfGate && pfFlag === null) {
      setNudge('Answer the pelvic-floor question first.');
      return;
    }
    setNudge(null);
    const isAcute = acute !== 'none';
    await log.begin({
      readiness,
      painBefore,
      painLocation: painBefore && painBefore > 0 ? painLocation : null,
      pfFlag: pfGate ? pfFlag === 'yes' : null,
      acute: isAcute ? acute : null,
      // The app's own tier, recorded only when the coach has not already decided the day:
      // her decision stands over the tap.
      adjustedTo:
        !isAcute && !meta.data?.adjustedTo && readinessGate(readiness) === 'reduced'
          ? 'reduced'
          : null,
    });
    setPhase(isAcute ? 'held' : 'during');
  }

  function finish(stopped: boolean) {
    if (stopped && completion === null) setCompletion('some');
    if (!stopped && completion === null) setCompletion('all');
    setPhase('after');
  }

  if (loading) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={t.brand[600]} />
        </View>
      </Screen>
    );
  }

  const pad = {
    padding: t.space.lg,
    paddingTop: topPad + t.space.lg,
    paddingBottom: t.space.xxl,
    gap: 14,
  };
  const label = (text: string) => (
    <Body size={11} weight="medium" color={t.textSecondary} style={{ letterSpacing: 0.5 }}>
      {text}
    </Body>
  );

  /* ── Held: an acute symptom ─────────────────────────────── */
  if (phase === 'held') {
    return (
      <Screen>
        <ScrollView contentContainerStyle={pad}>
          <Display size={28}>Rest today</Display>
          <Card style={{ borderRadius: 22 }}>
            <Body size={15} style={{ lineHeight: 22 }}>
              {coach.Ref} has been told and will be in touch. Nothing to do now but rest.
            </Body>
          </Card>
          <Button label="Done" onPress={() => router.back()} />
        </ScrollView>
      </Screen>
    );
  }

  /* ── Before you start ───────────────────────────────────── */
  if (phase === 'pre') {
    return (
      <Screen>
        <ScrollView contentContainerStyle={pad} showsVerticalScrollIndicator={false}>
          {label('BEFORE YOU START')}
          <Display size={28}>{title}</Display>

          {dayNotes && (
            <Card style={{ borderRadius: 22 }}>
              {label('WHAT TO DO')}
              <View style={{ marginTop: 10 }}>
                <Prose body={dayNotes} />
              </View>
            </Card>
          )}

          {meta.data && (
            <SessionFuel
              cards={fuel.data}
              session={meta.data}
              restrictive={restrictive}
              weightKg={weightKg}
              luteal={luteal}
            />
          )}

          <Rise>
            <Card style={{ borderRadius: 22 }}>
              {label('HOW FRESH DO YOU FEEL RIGHT NOW?')}
              <View style={{ marginTop: 12 }}>
                <NumberScale
                  value={readiness}
                  onChange={(v) => {
                    seededFresh.current = true;
                    setFreshFromCheckin(false);
                    setReadiness(v);
                  }}
                  low="Empty"
                  high="Fresh"
                  word={READINESS_WORD}
                  color={readinessColor}
                  label="Readiness"
                />
              </View>
              {freshFromCheckin && fromCheckin && (
                <Body size={12} color={t.textSecondary} style={{ marginTop: 10, lineHeight: 17 }}>
                  Set from today’s check-in ({CHECKIN_PILL[fromCheckin.band]}). Tap to change.
                </Body>
              )}
              {readiness !== null && acute === 'none' && (
                <View style={{ marginTop: 14, gap: 4 }}>
                  <PlanTag label={active.tag} tone={active.tone} />
                  <Body size={13} color={t.textSecondary} style={{ lineHeight: 19 }}>
                    {active.note}
                  </Body>
                </View>
              )}
            </Card>
          </Rise>

          <Rise delay={40}>
            <Card style={{ borderRadius: 22 }}>
              {label('ANY OF THESE TODAY?')}
              <View style={{ marginTop: 12 }}>
                <ChoiceChips
                  options={[...ACUTE_OPTIONS]}
                  value={acute}
                  onChange={setAcute}
                  tone={acute === 'none' ? undefined : t.status.critical}
                />
              </View>
            </Card>
          </Rise>

          {pfGate && (
            <Rise delay={60}>
              <Card style={{ borderRadius: 22 }}>
                {label('PELVIC FLOOR')}
                <Body size={14} style={{ marginTop: 8, lineHeight: 20 }}>
                  Any heaviness, dragging or leaking today?
                </Body>
                <View style={{ marginTop: 12 }}>
                  <ChoiceChips
                    options={[
                      { value: 'no', label: 'No' },
                      { value: 'yes', label: 'Yes' },
                    ]}
                    value={pfFlag}
                    onChange={setPfFlag}
                  />
                </View>
              </Card>
            </Rise>
          )}

          <Rise delay={80}>
            <Card style={{ borderRadius: 22 }}>
              {label('SYMPTOM BEFORE TRAINING')}
              <View style={{ marginTop: 12 }}>
                <PainScale value={painBefore} onChange={setPainBefore} />
              </View>
              {painBefore !== null && painBefore > 0 && (
                <View style={{ marginTop: 12 }}>
                  <Body size={12.5} color={t.textSecondary} style={{ marginBottom: 8 }}>
                    Where?
                  </Body>
                  <ChoiceChips
                    options={[...PAIN_LOCATIONS]}
                    value={painLocation}
                    onChange={setPainLocation}
                  />
                </View>
              )}
            </Card>
          </Rise>

          {nudge && (
            <Body size={13} color={t.status.warning} style={{ textAlign: 'center' }}>
              {nudge}
            </Body>
          )}
          <Button
            label={acute !== 'none' ? `Tell ${coach.ref}` : 'Start'}
            onPress={() => void start()}
          />
          <Button label="Not now" variant="secondary" onPress={() => router.back()} />
          {meta.data && <MoveRequestCard session={meta.data} />}
        </ScrollView>
      </Screen>
    );
  }

  /* ── During: a sheet to read ────────────────────────────── */
  if (phase === 'during') {
    return (
      <Screen>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            paddingHorizontal: t.space.lg,
            paddingTop: topPad + t.space.md,
            paddingBottom: 14,
            borderBottomWidth: 1,
            borderBottomColor: t.border,
            backgroundColor: t.page,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: t.font.displaySemi,
                fontSize: 18,
                letterSpacing: -0.5,
                color: t.textPrimary,
              }}
            >
              {title}
            </Text>
            <Body size={12.5} color={t.textSecondary}>
              {active.tag}
            </Body>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingVertical: 4,
              paddingHorizontal: 9,
              borderRadius: t.radius.pill,
              backgroundColor: t.dark ? t.brand[900] : '#12172B',
            }}
          >
            <Clock size={11} color={t.brand[300]} strokeWidth={2.8} />
            <Text
              style={{
                fontFamily: t.font.displaySemi,
                fontSize: 12.5,
                color: '#FFFFFF',
                fontVariant: ['tabular-nums'],
              }}
            >
              {clock(log.elapsed)}
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: t.space.lg, paddingBottom: 80, gap: 12 }}
          showsVerticalScrollIndicator={false}
        >
          {(dayNotes || active.items.length === 0) && (
            <Card style={{ borderRadius: 22 }}>
              {label('WHAT TO DO')}
              <View style={{ marginTop: 10 }}>
                {dayNotes ? <Prose body={dayNotes} /> : null}
                {active.items.length === 0 && (
                  <Body
                    size={14}
                    color={t.textSecondary}
                    style={{ marginTop: dayNotes ? 8 : 0, lineHeight: 20 }}
                  >
                    {active.note}
                  </Body>
                )}
              </View>
            </Card>
          )}

          {active.items.map((item, idx) => (
            <Rise key={item.itemId} delay={idx * 40}>
              <Card style={{ borderRadius: 22, paddingVertical: 18 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: t.font.displaySemi,
                      fontSize: 17,
                      letterSpacing: -0.4,
                      color: t.textPrimary,
                      flex: 1,
                    }}
                  >
                    {item.exerciseName}
                  </Text>
                  <DosePill>
                    {item.sets} × {item.reps}
                    {!active.dropLoad && item.targetLoadKg ? ` · ${item.targetLoadKg} kg` : ''}
                  </DosePill>
                </View>
                {item.cues[0] ? (
                  <Body
                    size={12.5}
                    color={t.textSecondary}
                    style={{ marginTop: 5, fontStyle: 'italic' }}
                  >
                    {item.cues[0]}
                  </Body>
                ) : null}
                {item.notes ? (
                  <Body size={13} style={{ marginTop: 6, lineHeight: 19 }}>
                    {item.notes}
                  </Body>
                ) : null}
                <Body size={12} color={t.textMuted} style={{ marginTop: 6 }}>
                  Rest {item.restSec}s between sets
                </Body>
                <LeanExtras item={item} />
              </Card>
            </Rise>
          ))}

          {waiting > 0 && (
            <Body size={12.5} color={t.textSecondary} style={{ textAlign: 'center' }}>
              {`${waiting === 1 ? 'One movement waits' : `${waiting} movements wait`} for ${coach.poss} go-ahead.`}
            </Body>
          )}

          {meta.data?.heatFinish && (
            <Card style={{ borderRadius: 22 }}>
              {label('HEAT FINISH')}
              <Body size={14} style={{ marginTop: 8, lineHeight: 20 }}>
                Within 10 minutes of finishing: a sauna, or a bath at about 40 °C, for 20 to 30
                minutes.
              </Body>
            </Card>
          )}

          <Button label={`Done — tell ${coach.ref} how it went`} onPress={() => finish(false)} />
          <Tap
            onPress={() => finish(true)}
            style={{
              borderWidth: 1.5,
              borderColor: t.dark ? 'rgba(196,24,74,0.5)' : 'rgba(196,24,74,0.35)',
              borderRadius: t.radius.tile,
              paddingVertical: 16,
              alignItems: 'center',
            }}
          >
            <Body size={15} weight="medium" color={t.status.critical}>
              Something&apos;s not right — stop here
            </Body>
          </Tap>
        </ScrollView>
      </Screen>
    );
  }

  /* ── After: the report ──────────────────────────────────── */
  const sent = log.sendState === 'sent';
  return (
    <Screen>
      <ScrollView contentContainerStyle={pad} showsVerticalScrollIndicator={false}>
        {sent ? (
          <CelebrationCard
            title={completion === 'none' ? 'Sent' : 'Done'}
            message={`${clock(log.elapsed)} on the clock. ${coach.Ref} sees this now.`}
          />
        ) : (
          <Display size={26}>How did it go?</Display>
        )}

        {!sent && (
          <>
            <Rise>
              <Card style={{ borderRadius: 22 }}>
                {label('HOW HARD WAS THAT, OVERALL?')}
                <View style={{ marginTop: 12 }}>
                  <NumberScale
                    value={rpe}
                    onChange={setRpe}
                    low="Rest"
                    high="Maximal"
                    word={RPE_WORD}
                    color={rpeColor}
                    label="Effort"
                  />
                </View>
              </Card>
            </Rise>

            <Rise delay={40}>
              <Card style={{ borderRadius: 22 }}>
                {label('HOW MUCH OF IT DID YOU DO?')}
                <View style={{ marginTop: 12 }}>
                  <ChoiceChips
                    options={[
                      { value: 'all', label: 'All of it' },
                      { value: 'some', label: 'Some of it' },
                      { value: 'none', label: 'None today' },
                    ]}
                    value={completion}
                    onChange={setCompletion}
                  />
                </View>
              </Card>
            </Rise>

            <Rise delay={80}>
              <Card style={{ borderRadius: 22 }}>
                {label('HOW DOES IT FEEL NOW?')}
                <Body size={12.5} color={t.textMuted} style={{ marginTop: 4 }}>
                  Before you started:{' '}
                  {said?.painBefore == null ? 'not recorded' : painLabel(said.painBefore)}
                </Body>
                <View style={{ marginTop: 12 }}>
                  <PainScale value={painAfter} onChange={setPainAfter} />
                </View>
                {painAfter !== null && painAfter > 0 && (
                  <View style={{ marginTop: 12 }}>
                    <Body size={12.5} color={t.textSecondary} style={{ marginBottom: 8 }}>
                      Where?
                    </Body>
                    <ChoiceChips
                      options={[...PAIN_LOCATIONS]}
                      value={painAfterLocation ?? said?.painLocation ?? null}
                      onChange={setPainAfterLocation}
                    />
                  </View>
                )}
              </Card>
            </Rise>

            {asksFuel && (
              <Rise delay={120}>
                <Card style={{ borderRadius: 22 }}>
                  {label('DID YOU FUEL AS PLANNED?')}
                  <View style={{ marginTop: 12 }}>
                    <ChoiceChips
                      options={choices(FUEL_FOLLOWED_LABEL)}
                      value={fuelFollowed}
                      onChange={setFuelFollowed}
                    />
                  </View>
                  {fuelFollowed !== null && fuelFollowed !== 'yes' && (
                    <View style={{ marginTop: 12 }}>
                      <Body size={12.5} color={t.textSecondary} style={{ marginBottom: 8 }}>
                        What got in the way?
                      </Body>
                      <ChoiceChips
                        options={choices(FUEL_BARRIER_LABEL)}
                        value={fuelBarrier}
                        onChange={setFuelBarrier}
                      />
                    </View>
                  )}
                  <Body
                    size={12.5}
                    color={t.textSecondary}
                    style={{ marginTop: 16, marginBottom: 8 }}
                  >
                    Was it enough for the session?
                  </Body>
                  <ChoiceChips
                    options={choices(FUEL_ENOUGH_LABEL)}
                    value={fuelEnough}
                    onChange={setFuelEnough}
                  />
                  <Body
                    size={12.5}
                    color={t.textSecondary}
                    style={{ marginTop: 16, marginBottom: 8 }}
                  >
                    Your stomach during it?
                  </Body>
                  <ChoiceChips
                    options={FUEL_GUT_LABEL.map((l, i) => ({ value: String(i), label: l }))}
                    value={fuelGut === null ? null : String(fuelGut)}
                    onChange={(v) => setFuelGut(Number(v))}
                  />
                </Card>
              </Rise>
            )}
          </>
        )}

        {sent ? (
          <Button label="Done" onPress={() => router.back()} />
        ) : (
          <>
            {log.sendState === 'failed' && (
              <Card fill={t.dark ? 'rgba(196,24,74,0.12)' : '#FDEBF4'} style={{ borderRadius: 22 }}>
                <Body size={13.5} weight="semibold" color={t.status.critical}>
                  Couldn&apos;t reach Vela
                </Body>
                <Body size={12.5} color={t.textSecondary} style={{ marginTop: 4, lineHeight: 18 }}>
                  Your answers are saved on this phone — nothing is lost. Try again when you have
                  signal.
                </Body>
              </Card>
            )}
            {nudge && (
              <Body size={13} color={t.status.warning} style={{ textAlign: 'center' }}>
                {nudge}
              </Body>
            )}
            <Button
              label={
                log.sendState === 'sending'
                  ? 'Sending…'
                  : log.sendState === 'failed'
                    ? 'Try again'
                    : `Send to ${coach.ref}`
              }
              disabled={log.sendState === 'sending'}
              onPress={() => {
                if (rpe === null || completion === null) {
                  setNudge('Tap how hard it was and how much you did.');
                  return;
                }
                if (asksFuel && (fuelFollowed === null || fuelEnough === null)) {
                  setNudge(`Tell ${coach.ref} how your fuelling went.`);
                  return;
                }
                setNudge(null);
                void log.send({
                  rpe,
                  completion,
                  painAfter,
                  painLocation:
                    painAfter && painAfter > 0
                      ? (painAfterLocation ?? said?.painLocation ?? null)
                      : null,
                  fuel: asksFuel
                    ? {
                        followed: fuelFollowed,
                        enough: fuelEnough,
                        gut: fuelGut,
                        barrier: fuelFollowed !== 'yes' ? fuelBarrier : null,
                      }
                    : null,
                });
              }}
            />
            <Button
              label={
                reach.contact.channel === 'messages'
                  ? 'Say something about it'
                  : reach.contact.group
                    ? 'Tell the WhatsApp group'
                    : `Tell ${coach.ref} on WhatsApp`
              }
              hint={reach.hint}
              variant="secondary"
              onPress={() => reach.open({ sessionId, title })}
            />
            <Button label="Keep for later" variant="secondary" onPress={() => router.back()} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

/** A label map as chip options, in its own order. */
function choices<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}
