import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TriangleAlert } from 'lucide-react';
import {
  METRIC_META,
  listActivities,
  listDailyReads,
  listMetrics,
  listSessions,
  type MetricType,
  type ScheduledSession,
  listClientPlans,
  listFlags,
  listWellness,
  gatedInBlock,
  raiseDeloadChecks,
  getPowerLadder,
  getFuelSettings,
  getClientGates,
  mondayOf,
} from '@vela/api';
import {
  adherenceBand,
  formatDistance,
  painColor,
  painLabel,
  tide,
  hrvGuidance,
  paceWords,
} from '@vela/shared';
import { adherenceStyle, palette } from '@vela/shared/tokens';
import { Card, PainDot, StatusPill } from '@/components/ui';
import { TimeSeriesPanels, type Panel, type Point } from '@/components/charts';
import { FillBar, Reading, ReadingGroup, ScaleBar } from '@/components/readings';
import { dateWindow } from '@/lib/series';
import { createServerSupabase } from '@/lib/supabase/server';
import { WeeklyPlanCard } from './WeeklyPlanCard';
import { GatesCard } from './GatesCard';
import { MovementGatesCard } from './MovementGatesCard';
import { FuelSettingsCard } from './FuelSettingsCard';
import { PowerLadderCard } from './PowerLadderCard';
import { ZonesCard } from './ZonesCard';
import { FlagsPanel } from '@/components/flags/FlagsPanel';
import { CompanionCard } from './CompanionCard';
import { loadCompanion } from './companion';

const VITALS: MetricType[] = ['weight_kg', 'resting_hr', 'hrv_ms', 'steps'];

/** ISO date `n` days before today, UTC — the same basis as `dateWindow`. */
function daysBack(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Full timestamp `n` days back, for `recorded_at` comparisons. */
function sinceTimestamp(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString();
}

/**
 * Sessions that have already come due: everything before today, plus anything she has
 * finished or explicitly skipped. Work still ahead of her is not a miss — the app scores
 * her week the same way, and the two views disagreeing would be worse than either.
 */
function adherenceOver(sessions: ScheduledSession[], since: string, todayIso: string) {
  // Prescribed sessions only: a recorded ride on a rest day is activity, not adherence.
  const window = sessions.filter((s) => s.scheduledDate >= since && s.programDayId !== null);
  const due = window.filter(
    (s) => s.scheduledDate < todayIso || s.status === 'completed' || s.status === 'skipped',
  );
  const completed = due.filter((s) => s.status === 'completed').length;
  return { completed, due: due.length, ratio: due.length === 0 ? 0 : completed / due.length };
}

export default async function ClientOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const { data: client } = await supabase
    .from('clients')
    .select('id, email, first_name_hint')
    .eq('id', id)
    .maybeSingle();
  if (!client) notFound();

  const todayIso = new Date().toISOString().slice(0, 10);
  const since28 = daysBack(27);

  await raiseDeloadChecks(supabase);
  const [
    sessions,
    metrics,
    reads,
    activities,
    plans,
    flags,
    gates,
    wellness,
    gated,
    fuelSettings,
    ladder,
    companion,
    zones,
  ] = await Promise.all([
    listSessions(supabase, { clientId: id, from: since28 }),
    listMetrics(supabase, {
      clientId: id,
      // Cardio load is not a vital on the page; it is the training load the HRV read needs.
      types: [...VITALS, 'cardio_load'],
      since: sinceTimestamp(28),
    }),
    listDailyReads(supabase, { clientId: id, from: daysBack(6) }),
    listActivities(supabase, { clientId: id, from: since28 }),
    listClientPlans(supabase, id),
    listFlags(supabase, { clientId: id, open: true }),
    getClientGates(supabase, id),
    listWellness(supabase, id, 4),
    gatedInBlock(supabase, id),
    getFuelSettings(supabase, id),
    getPowerLadder(supabase, id),
    loadCompanion(supabase, id, daysBack(13)),
    // On its own: a failed read leaves the card empty, not the page missing.
    supabase
      .from('clients')
      .select('threshold_hr, max_hr, threshold_pace_s_per_km')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => ({
        thresholdHr: data?.threshold_hr ? String(data.threshold_hr) : '',
        maxHr: data?.max_hr ? String(data.max_hr) : '',
        thresholdPace: data?.threshold_pace_s_per_km ? paceWords(data.threshold_pace_s_per_km) : '',
      })),
  ]);
  const firstName = client.first_name_hint?.trim() || client.email.split('@')[0] || 'her';

  const week = adherenceOver(sessions, daysBack(6), todayIso);

  /**
   * The week's HRV through the training decision tree — the same read the client sees
   * under her gauge, here in the framework's own words for the physiotherapist. Daily
   * series by local day of the reading; load is cardio load where the watch gives it and
   * sets done otherwise, as on the phone.
   */
  const daily = (type: string, reduce: 'mean' | 'sum') => {
    const acc = new Map<string, { total: number; n: number }>();
    for (const m of metrics.filter((m) => m.type === type)) {
      const day = m.recordedAt.slice(0, 10);
      const e = acc.get(day) ?? { total: 0, n: 0 };
      e.total += m.value;
      e.n += 1;
      acc.set(day, e);
    }
    return [...acc].map(([day, v]) => ({
      day,
      value: reduce === 'mean' ? v.total / v.n : v.total,
    }));
  };
  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const setsByDay = new Map<string, number>();
  for (const s of completedSessions)
    setsByDay.set(s.scheduledDate, (setsByDay.get(s.scheduledDate) ?? 0) + (s.setsDone ?? 0));
  const cardioLoad = daily('cardio_load', 'sum');
  const readToday = reads.find((r) => r.readOn === todayIso) ?? null;
  const guidance = hrvGuidance({
    today: todayIso,
    hrv: daily('hrv_ms', 'mean'),
    restingHr: daily('resting_hr', 'mean'),
    load:
      cardioLoad.length >= 3 ? cardioLoad : [...setsByDay].map(([day, value]) => ({ day, value })),
    sessions: completedSessions.map((s) => ({
      day: s.scheduledDate,
      discipline: s.discipline,
      rpe: null,
    })),
    readiness: readToday ? readToday.readiness : null,
  });
  const band = adherenceBand(week.ratio);

  // Pain lives on the session, so it is real today. Volume load needs set-by-set logs,
  // which arrive with the Phase 3 offline outbox — until then the panel would be an
  // empty axis pretending to be a measurement, so it is not drawn.
  const painScores = sessions
    .filter((s) => s.scheduledDate >= daysBack(6) && s.painAfter !== null)
    .map((s) => s.painAfter as number);
  const avgPain =
    painScores.length === 0
      ? null
      : Math.round((painScores.reduce((a, b) => a + b, 0) / painScores.length) * 10) / 10;

  const latest = (type: MetricType) => {
    const of = metrics.filter((m) => m.type === type);
    return of.length ? of[of.length - 1]! : null;
  };

  const weights = metrics.filter((m) => m.type === 'weight_kg');
  const weightDelta =
    weights.length >= 2
      ? Math.round((weights[weights.length - 1]!.value - weights[0]!.value) * 10) / 10
      : null;

  const xLabels = dateWindow(28);
  const painByDate = new Map(
    sessions
      .filter((s) => s.painAfter !== null)
      .map((s) => [s.scheduledDate, s.painAfter as number]),
  );
  const beforeByDate = new Map(
    sessions
      .filter((s) => s.painBefore !== null)
      .map((s) => [s.scheduledDate, s.painBefore as number]),
  );

  /**
   * Both halves of the pair, on one axis.
   *
   * Plotting only the after-score was the weaker chart: 4/10 after means one thing when she
   * started at 2 and something else entirely when she started at 5. The gap is the reading,
   * so both lines are drawn and the eye does the subtraction.
   *
   * The two colours are the pair already validated for this app in both light and dark —
   * blue against pink, which clears CVD separation and the normal-vision floor. Two series
   * also means the panel renders its legend, so identity never rests on colour alone.
   */
  const painPanel: Panel[] = [
    {
      id: 'pain',
      label: 'Symptoms before and after each session (0–10)',
      domain: [0, 10],
      height: 160,
      format: { style: 'fixed', decimals: 0 },
      series: [
        {
          id: 'before',
          label: 'Before',
          color: 'var(--series-1)',
          kind: 'line',
          points: xLabels.map((d) => ({ x: d, y: beforeByDate.get(d) ?? null })),
          connectGaps: true,
        },
        {
          id: 'after',
          label: 'After',
          // Slot 2 is the validated partner for slot 1 now, so a page no longer has to
          // reach past the order to find a pair that separates. See tokens.ts `series`.
          color: 'var(--series-2)',
          kind: 'line',
          points: xLabels.map((d) => ({ x: d, y: painByDate.get(d) ?? null })),
          connectGaps: true,
        },
      ],
    },
  ];

  /**
   * The one thing worth surfacing above everything else, or nothing at all.
   *
   * Derived only from columns that exist: a high score after a session, a score that rose
   * sharply across one, or a run of missed work. The symptom flag the prototype leans on
   * ("she flagged heaviness") is not stored yet — it lives in the daily read on the device
   * — so it is not claimed here.
   */
  const alert = (() => {
    /**
     * A blocking symptom outranks everything else on this page.
     *
     * This is the signal the prototype's banner was built around and the one the screen
     * could not use until daily_reads existed. Heaviness, dragging or leaking means the app
     * withdrew her impact work on its own — the coach needs to know that happened, and why,
     * before she reads a single adherence figure.
     */
    const blocking = reads.filter((r) => ['Heaviness', 'Dragging', 'Leaking'].includes(r.symptom));
    if (blocking.length > 0) {
      const latest = blocking[blocking.length - 1]!;
      return {
        tone: 'critical' as const,
        title: `Needs your eye — she reported ${latest.symptom.toLowerCase()}`,
        body: `Logged on her ${latest.window} read${
          blocking.length > 1
            ? `, and on ${blocking.length - 1} other read${blocking.length > 2 ? 's' : ''} this week`
            : ''
        }. The app withdrew the impact work for that day on its own. Readiness was ${tide[latest.readiness]?.label.toLowerCase() ?? 'unrecorded'}.`,
      };
    }

    const finished = sessions
      .filter((s) => s.status === 'completed' && s.painAfter !== null)
      .sort((a, b) => (a.scheduledDate < b.scheduledDate ? 1 : -1));
    const last = finished[0];

    if (last && (last.painAfter as number) >= 6) {
      return {
        tone: 'critical' as const,
        title: `Needs your eye — ${last.painAfter}/10 after ${last.title}`,
        body: `She finished the session and reported ${painLabel(last.painAfter as number).toLowerCase()} symptoms afterwards${
          last.painBefore !== null ? `, from ${last.painBefore}/10 before` : ''
        }. Worth a look before the next one is due.`,
      };
    }

    if (last && last.painBefore !== null && (last.painAfter as number) - last.painBefore >= 3) {
      return {
        tone: 'warning' as const,
        title: 'Symptoms rose sharply during her last session',
        body: `${last.painBefore}/10 before, ${last.painAfter}/10 after ${last.title}. The absolute number is fine; the jump is the part worth reading.`,
      };
    }

    const missed = sessions.filter(
      (s) =>
        s.scheduledDate < todayIso && s.status === 'scheduled' && s.scheduledDate >= daysBack(13),
    );
    if (missed.length >= 2) {
      return {
        tone: 'warning' as const,
        title: `${missed.length} sessions passed without being logged`,
        body: 'Could be a quiet fortnight, could be something she has not said. A message is usually quicker than guessing.',
      };
    }

    return null;
  })();

  /**
   * Slots filled, not entries logged.
   *
   * Counting rows gave "50 of 28 slots", which is not a typo so much as two different
   * measures wearing one label — a slot holds as many entries as she cares to add, so the
   * numerator outran its own denominator. What the panel is asking is how many of the
   * week's 28 meal slots got anything at all.
   */
  const { data: mealRows } = await supabase
    .from('food_logs')
    .select('logged_on, meal')
    .eq('client_id', id)
    .gte('logged_on', daysBack(6));

  const mealsLogged = new Set((mealRows ?? []).map((m) => `${m.logged_on}:${m.meal}`)).size;

  /** The four weeks ending today, oldest first: adherence and completions per week. */
  const weekWindows = [3, 2, 1, 0].map((n) => ({ from: daysBack(n * 7 + 6), to: daysBack(n * 7) }));
  const weeklyAdherence: Point[] = weekWindows.map((w) => {
    const a = adherenceOver(
      sessions.filter((s) => s.scheduledDate <= w.to),
      w.from,
      todayIso,
    );
    return { x: w.to, y: a.due === 0 ? null : a.ratio };
  });
  const prescribed = sessions.filter((s) => s.programDayId !== null);
  const weeklyCompleted: Point[] = weekWindows.map((w) => ({
    x: w.to,
    y: prescribed.filter(
      (s) => s.scheduledDate >= w.from && s.scheduledDate <= w.to && s.status === 'completed',
    ).length,
  }));
  const scheduled7 = prescribed.filter(
    (s) => s.scheduledDate >= daysBack(6) && s.scheduledDate <= todayIso,
  ).length;
  const missedFortnight = sessions.filter(
    (s) =>
      s.scheduledDate < todayIso && s.status === 'scheduled' && s.scheduledDate >= daysBack(13),
  ).length;
  const lastCompleted = prescribed.filter((s) => s.status === 'completed').at(-1) ?? null;
  const painAfterPoints: Point[] = xLabels.map((d) => ({ x: d, y: painByDate.get(d) ?? null }));
  const painBeforePoints: Point[] = xLabels.map((d) => ({ x: d, y: beforeByDate.get(d) ?? null }));

  const vitalPoints = (type: MetricType): Point[] => {
    const byDay = new Map<string, number>();
    for (const m of metrics.filter((m) => m.type === type))
      byDay.set(m.recordedAt.slice(0, 10), m.value);
    return xLabels.map((d) => ({ x: d, y: byDay.get(d) ?? null }));
  };

  const activities7 = activities.filter((a) => a.localDate >= daysBack(6));
  const distance7 = activities7.reduce((n, a) => n + (a.distanceM ?? 0), 0);
  const distanceByDay = new Map<string, number>();
  for (const a of activities)
    distanceByDay.set(
      a.localDate,
      (distanceByDay.get(a.localDate) ?? 0) + (a.distanceM ?? 0) / 1000,
    );
  const distancePoints: Point[] = xLabels.map((d) => ({
    x: d,
    y: distanceByDay.has(d) ? Math.round(distanceByDay.get(d)! * 10) / 10 : null,
  }));

  const latestRead = reads.at(-1) ?? null;
  const checkedInDays = new Set(reads.map((r) => r.readOn)).size;
  const readinessPoints: Point[] = dateWindow(7).map((d) => {
    const ofDay = reads.filter((r) => r.readOn === d);
    return { x: d, y: ofDay.length ? ofDay[ofDay.length - 1]!.readiness : null };
  });
  const blockingReads = reads.filter((r) =>
    ['Heaviness', 'Dragging', 'Leaking'].includes(r.symptom),
  );

  const companionCard = {
    // Promoted for four weeks, the same window as the roster's alert; after that the flag
    // still shows inside the card, in its usual place.
    urgent: companion.share?.energy === 'flag' && companion.share.sharedAt.slice(0, 10) >= since28,
    node: (
      <CompanionCard clientId={id} firstName={firstName} data={companion} todayIso={todayIso} />
    ),
  };

  const recent = sessions
    .filter((s) => s.status !== 'scheduled' || s.scheduledDate < todayIso)
    .slice(-6)
    .reverse();

  return (
    <div className="space-y-4">
      {alert && (
        <div
          className="surface flex items-center gap-4 rounded-[22px] p-6"
          style={{ background: 'var(--surface)' }}
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            style={{ background: 'var(--ghost)' }}
          >
            <TriangleAlert
              size={20}
              strokeWidth={2.2}
              aria-hidden
              style={{
                color: alert.tone === 'critical' ? palette.status.critical : palette.status.warning,
              }}
            />
          </span>
          <div className="min-w-0 flex-1">
            <div className="display-face text-lg font-semibold">{alert.title}</div>
            <p className="mt-0.5 text-sm ink-2">{alert.body}</p>
          </div>
          <Link
            href={`/clients/${id}/training`}
            className="display-face shrink-0 rounded-full px-4 py-2.5 text-sm font-medium text-white transition-transform hover:-translate-y-px"
            style={{ background: palette.brand[600] }}
          >
            Review sessions
          </Link>
        </div>
      )}

      <FlagsPanel flags={flags} />

      {/* An energy flag from her nutrition check belongs up here with the other decisions. */}
      {companionCard.urgent && companionCard.node}

      <WeeklyPlanCard
        clientId={id}
        firstName={firstName}
        thisWeek={mondayOf(todayIso)}
        plans={plans}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <GatesCard clientId={id} gates={gates} />
        <MovementGatesCard
          clientId={id}
          assignmentId={gated.assignmentId}
          cleared={gated.cleared}
          overrides={gated.overrides}
          waiting={gated.waiting}
        />
        <FuelSettingsCard clientId={id} settings={fuelSettings} />
        <ZonesCard clientId={id} saved={zones} linked={Boolean(companion.icuId)} />
        <PowerLadderCard
          clientId={id}
          ladder={ladder}
          gatesCleared={gated.cleared.includes('pelvic_floor') && gated.cleared.includes('shin')}
        />
        <Card title="Wellness, weekly">
          {wellness.length === 0 ? (
            <p className="text-sm ink-2">
              No answers yet. She is asked four questions once a week from her check-in card.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs ink-3">
                    <th className="pb-2 font-medium">Week of</th>
                    <th className="pb-2 font-medium">Sleep</th>
                    <th className="pb-2 font-medium">Fatigue</th>
                    <th className="pb-2 font-medium">Soreness</th>
                    <th className="pb-2 font-medium">Stress</th>
                  </tr>
                </thead>
                <tbody className="tnum">
                  {wellness.map((w) => (
                    <tr
                      key={w.weekStart}
                      className="border-t"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-2">{w.weekStart}</td>
                      {[w.sleep, w.fatigue, w.soreness, w.stress].map((v, i) => (
                        <td
                          key={i}
                          className="py-2"
                          style={{
                            color: v >= 4 ? palette.status.critical : undefined,
                            fontWeight: v >= 4 ? 600 : undefined,
                          }}
                        >
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs ink-3">
                1 is good and 5 is bad for all four; 4 or 5 is shown in red.
              </p>
            </div>
          )}
        </Card>
      </div>

      {!companionCard.urgent && companionCard.node}

      <ReadingGroup title="Training" hint="Last 7 days · trends over 4 weeks">
        <Reading
          size="full"
          label="Adherence"
          value={week.due === 0 ? '—' : `${Math.round(week.ratio * 100)}%`}
          unit={week.due === 0 ? undefined : `${week.completed}/${week.due}`}
          bar={
            week.due === 0 ? undefined : (
              <FillBar ratio={week.ratio} color={adherenceStyle[band].color} />
            )
          }
          caption={week.due === 0 ? 'Nothing due yet this week' : adherenceStyle[band].label}
          captionColor={week.due === 0 ? undefined : adherenceStyle[band].color}
          trend={{ points: weeklyAdherence, color: adherenceStyle[band].color, domain: [0, 1] }}
          href={`/clients/${id}/training`}
        />
        <Reading
          size="full"
          label="Pain after sessions"
          value={avgPain === null ? '—' : avgPain.toFixed(1)}
          unit={avgPain === null ? undefined : '/10'}
          bar={
            avgPain === null ? undefined : (
              <ScaleBar ratio={avgPain / 10} color={painColor(avgPain)} />
            )
          }
          caption={
            avgPain === null
              ? 'No sessions scored this week'
              : `${painLabel(avgPain)} · ${painScores.length} session${painScores.length === 1 ? '' : 's'}`
          }
          captionColor={avgPain === null ? undefined : painColor(avgPain)}
          trend={{ points: painAfterPoints, color: 'var(--series-2)', domain: [0, 10] }}
          href={`/clients/${id}/training`}
        />
        <Reading
          size="full"
          label="Sessions this week"
          value={String(scheduled7)}
          unit="scheduled"
          caption={
            missedFortnight >= 1
              ? `${missedFortnight} passed unlogged in 14 days`
              : 'Everything due has been logged'
          }
          captionColor={missedFortnight >= 2 ? palette.status.warning : undefined}
          trend={{ points: weeklyCompleted, color: 'var(--series-1)' }}
          href={`/clients/${id}/training`}
        />
        {activities.length > 0 ? (
          <Reading
            size="full"
            label="Recorded activity"
            value={formatDistance(distance7) ?? '0 km'}
            unit="this week"
            caption={`${activities7.length} ${activities7.length === 1 ? 'activity' : 'activities'} · via Strava`}
            trend={{ points: distancePoints, color: '#FC4C02' }}
            href={`/clients/${id}/training`}
            linkLabel="Activities"
          />
        ) : (
          <Reading
            size="full"
            label="Last completed session"
            value={lastCompleted ? shortDate(lastCompleted.scheduledDate) : '—'}
            caption={lastCompleted ? lastCompleted.title : 'None yet'}
            trend={{ points: painBeforePoints, color: 'var(--series-1)', domain: [0, 10] }}
            href={`/clients/${id}/training`}
            linkLabel="Session history"
          />
        )}
      </ReadingGroup>

      <Card title="Symptoms" action={<span className="text-xs ink-3">Last 28 days</span>}>
        {painByDate.size === 0 ? (
          // An empty 0–10 axis reads like something failed to load. Say what is actually
          // true: she has not finished a session yet, so there is no score to plot.
          <p className="text-sm ink-2">
            No pain scores yet. Each session she finishes records one before and one after, and the
            gap between them is what tells you whether the load is right.
          </p>
        ) : (
          <>
            <TimeSeriesPanels xLabels={xLabels} panels={painPanel} />
            <p className="mt-2 text-xs ink-3">
              The gap between the two lines is the reading, not either number on its own.
            </p>
          </>
        )}
      </Card>

      <ReadingGroup title="Body" hint="Latest reading · 28-day trend">
        <Reading
          size="full"
          label="HRV read"
          value={guidance ? GUIDANCE_WORD[guidance.stance] : '—'}
          caption={
            guidance
              ? `${guidance.advice} ${guidance.summary}.`
              : 'Needs about ten mornings of HRV before this week can be read against her range.'
          }
          captionColor={guidance ? GUIDANCE_COLOR[guidance.stance] : undefined}
        />
        {VITALS.map((type) => {
          const m = latest(type);
          const meta = METRIC_META[type];
          return (
            <Reading
              key={type}
              size="full"
              label={meta.label}
              value={
                m
                  ? m.value.toLocaleString('en-GB', {
                      minimumFractionDigits: meta.decimals,
                      maximumFractionDigits: meta.decimals,
                    })
                  : '—'
              }
              unit={m && meta.unit ? meta.unit : undefined}
              caption={
                m
                  ? `${sourceWord(m.source)} · ${sinceWords(m.recordedAt)}${
                      type === 'weight_kg' && weightDelta !== null
                        ? ` · ${weightDelta > 0 ? '+' : ''}${weightDelta} kg in 28 days`
                        : ''
                    }`
                  : 'No readings in 28 days'
              }
              trend={{ points: vitalPoints(type), color: VITAL_COLOR[type] }}
              href={`/clients/${id}/vitals`}
            />
          );
        })}
      </ReadingGroup>

      <ReadingGroup title="Daily habits" hint="Last 7 days">
        <Reading
          size="full"
          label="Latest read"
          value={latestRead ? (tide[latestRead.readiness]?.label ?? '—') : '—'}
          bar={
            latestRead ? (
              <ScaleBar
                ratio={latestRead.readiness / 4}
                color={readinessColor(latestRead.readiness)}
              />
            ) : undefined
          }
          caption={
            latestRead
              ? `${cap(latestRead.window)} read · ${latestRead.symptom || 'no symptoms'}`
              : 'No reads yet'
          }
          captionColor={latestRead ? readinessColor(latestRead.readiness) : undefined}
          trend={{ points: readinessPoints, color: 'var(--series-5)', domain: [0, 4] }}
        />
        {/*
          One check-in a day now, in the app or the companion (packages/shared checkin.ts),
          where there used to be three reads. A second check-in the same day (an update)
          still writes a read, so this counts days, not reads.
        */}
        <Reading
          size="full"
          label="Days checked in"
          value={String(checkedInDays)}
          unit="of 7"
          bar={<FillBar ratio={checkedInDays / 7} color="var(--series-5)" />}
          caption={
            checkedInDays === 0
              ? 'One check-in a day, in the app or the companion'
              : `${Math.round((checkedInDays / 7) * 100)}% of the week`
          }
        />
        <Reading
          size="full"
          label="Meals logged"
          value={String(mealsLogged)}
          unit="of 28 slots"
          bar={<FillBar ratio={mealsLogged / 28} color="var(--series-3)" />}
          caption={
            !fuelSettings.calorieTracking || fuelSettings.restrictivePattern
              ? 'Food log off: Fuel shows fuelling only'
              : mealsLogged === 0
                ? 'Four slots a day'
                : `${Math.round((mealsLogged / 28) * 100)}% of the week's slots`
          }
          href={`/clients/${id}/nutrition`}
        />
        <Reading
          size="full"
          label="Symptom flags"
          value={String(blockingReads.length)}
          unit={blockingReads.length === 1 ? 'read' : 'reads'}
          caption={
            blockingReads.length === 0
              ? 'No heaviness, dragging or leaking'
              : `Latest: ${blockingReads.at(-1)!.symptom.toLowerCase()} on her ${blockingReads.at(-1)!.window} read`
          }
          captionColor={blockingReads.length > 0 ? palette.status.critical : undefined}
        />
      </ReadingGroup>

      <div>
        <Card title="Recent sessions">
          {recent.length === 0 ? (
            <p className="text-sm ink-2">Nothing scheduled in the last 28 days.</p>
          ) : (
            <ul className="divide-y">
              {recent.map((s) => (
                <li key={s.id} className="flex items-center gap-4 py-2.5">
                  <div className="w-24 shrink-0">
                    <div className="tnum text-sm">
                      {new Date(`${s.scheduledDate}T00:00:00Z`).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        timeZone: 'UTC',
                      })}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{s.title}</div>
                  </div>
                  <div className="w-20 shrink-0">
                    <PainDot score={s.painAfter} />
                  </div>
                  <div className="w-24 shrink-0 text-right">
                    {s.status === 'completed' ? (
                      <StatusPill tone="good">Completed</StatusPill>
                    ) : s.status === 'skipped' ? (
                      <StatusPill tone="warning">Skipped</StatusPill>
                    ) : (
                      <StatusPill tone="critical">Missed</StatusPill>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Her data">
        <p className="text-sm ink-2">
          Everything Vela holds about her, as one file: the same as Export my data in her app. For
          when she asks your practice for a copy. Each download is recorded.
        </p>
        <a
          href={`/api/clients/${id}/export.json`}
          download
          className="mt-3 inline-block text-sm font-medium underline"
        >
          Download her data (JSON)
        </a>
      </Card>
    </div>
  );
}

const VITAL_COLOR: Record<MetricType, string> = {
  weight_kg: 'var(--series-1)',
  resting_hr: 'var(--series-2)',
  hrv_ms: 'var(--series-4)',
  steps: 'var(--series-3)',
} as Record<MetricType, string>;

function sourceWord(source: string): string {
  return source === 'healthkit' ? 'Apple Health' : source === 'manual' ? 'Manual' : 'Coach';
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** "today", "yesterday", "3 days ago" — the resolution a coach actually reads. */
function sinceWords(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 14) return 'last week';
  return `${Math.floor(days / 7)} weeks ago`;
}

/** Readiness 0–4 to a status colour; the word beside it comes from `tide`. */
function readinessColor(r: number): string {
  return (
    [
      palette.status.critical,
      palette.status.serious,
      palette.status.warning,
      palette.status.good,
      palette.status.good,
    ][r] ?? 'var(--ink-muted)'
  );
}

/** One word for the stance, and a colour that says which way it leans. */
const GUIDANCE_WORD = {
  push: 'Room to add',
  hold: 'On track',
  ease: 'Ease off',
  rest: 'Rest',
  check: 'Check',
} as const;
const GUIDANCE_COLOR = {
  push: palette.status.good,
  hold: undefined,
  ease: palette.status.warning,
  rest: palette.status.critical,
  check: palette.status.serious,
} as const;
