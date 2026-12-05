-- The data export, complete (5 December 2026).
--
-- The privacy page promises "a copy of everything held about you", and the export in the
-- app (packages/api exportMyData) gave her seven tables: her profile, her client row,
-- consents, the weekly questions, cycle context, period starts and the food log. Her
-- sessions, check-ins, measurements, messages and the rest were missing. Two things kept it
-- from simply reading more tables from the phone:
--
--   * Some of what is held about her she cannot read under her own policies: the flags her
--     answers raised for her coach, and what her coach did on her record (the audit log).
--   * The API returns at most 1,000 rows a read, and a year of Apple Health readings is
--     more than that, so a plain select would cut her measurements short without a word.
--
-- So the export is one function, run as its owner and scoped to the caller: everything
-- about the signed-in athlete, as one JSON document. Secrets are left out: her Strava
-- tokens, and her calendar feed's token (when it was made and revoked is in).
--
-- Read-only. When a table that holds her data is added, add it here too.

create or replace function public.export_my_data () returns jsonb language plpgsql stable security definer
set
  search_path = public,
  pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_client uuid;
  v_out jsonb;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select c.id into v_client from public.clients c where c.profile_id = v_user;

  v_out := jsonb_build_object(
    'exportedAt', now(),
    'about', 'Everything Vela holds about you, as your coach''s practice keeps it. Times are UTC. '
      || 'Left out on purpose: the keys that connect Strava and your calendar feed, which are '
      || 'passwords rather than information about you.',
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_user),
    'client', (select to_jsonb(c) from public.clients c where c.id = v_client),
    'consents', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.granted_at)
      from public.consents t where t.client_id = v_client), '[]'::jsonb),

    -- Training: what her coach planned, and what she did.
    'programmes', coalesce((
      select jsonb_agg(to_jsonb(a) || jsonb_build_object('programme', pr.name) order by a.start_date)
      from public.assignments a left join public.programs pr on pr.id = a.program_id
      where a.client_id = v_client), '[]'::jsonb),
    'weeklyPlans', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.week_start)
      from public.client_plans t where t.client_id = v_client), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(
        to_jsonb(s) || jsonb_build_object('plan', (
          select (to_jsonb(d) - 'program_id') || jsonb_build_object('movements', coalesce((
            select jsonb_agg(jsonb_build_object(
              'exercise', e.name, 'block', i.block, 'sets', i.sets, 'reps', i.reps,
              'tempo', i.tempo, 'rest_sec', i.rest_sec, 'target_load_kg', i.target_load_kg,
              'target_rpe', i.target_rpe, 'notes', i.notes) order by i.order_index)
            from public.program_items i left join public.exercises e on e.id = i.exercise_id
            where i.program_day_id = d.id), '[]'::jsonb))
          from public.program_days d where d.id = s.program_day_id))
        order by s.scheduled_date, s.created_at)
      from public.sessions s where s.client_id = v_client), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.started_at)
      from public.activities t where t.client_id = v_client), '[]'::jsonb),
    'moveRequests', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.move_requests t where t.client_id = v_client), '[]'::jsonb),
    'powerLevel', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.power_level_log t where t.client_id = v_client), '[]'::jsonb),
    'exercisePriorities', coalesce((
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('exercise', e.name) order by e.name)
      from public.client_exercise_priority t left join public.exercises e on e.id = t.exercise_id
      where t.client_id = v_client), '[]'::jsonb),
    'movementAssessments', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.assessed_at)
      from public.companion_movement_profiles t where t.client_id = v_client), '[]'::jsonb),
    'challenges', coalesce((
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('challenge', ch.name) order by t.joined_at)
      from public.challenge_participants t left join public.challenges ch on ch.id = t.challenge_id
      where t.client_id = v_client), '[]'::jsonb),

    -- How she is: check-ins, the weekly questions, measurements.
    'checkIns', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.read_on, t.created_at)
      from public.daily_reads t where t.client_id = v_client), '[]'::jsonb),
    'companionCheckIns', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.log_date, t.created_at)
      from public.companion_readiness t where t.client_id = v_client), '[]'::jsonb),
    'wellness', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.week_start)
      from public.wellness_checks t where t.client_id = v_client), '[]'::jsonb),
    'measurements', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.recorded_at)
      from public.metrics t where t.client_id = v_client), '[]'::jsonb),
    'cycle', (select to_jsonb(t) from public.cycle_context t where t.client_id = v_client),
    'periodStarts', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.started_on)
      from public.period_starts t where t.client_id = v_client), '[]'::jsonb),

    -- Food.
    'foodLogs', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.logged_on, t.created_at)
      from public.food_logs t where t.client_id = v_client), '[]'::jsonb),
    'nutritionTargets', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.effective_from)
      from public.nutrition_targets t where t.client_id = v_client), '[]'::jsonb),
    'nutritionChecks', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.companion_nutrition_shares t where t.client_id = v_client), '[]'::jsonb)
  );

  -- A second object: jsonb_build_object takes at most 100 arguments.
  v_out := v_out || jsonb_build_object(
    'messages', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.messages t where t.client_id = v_client), '[]'::jsonb),
    -- What her answers raised for her coach, and what her coach did with it.
    'coachFlags', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.coach_flags t where t.client_id = v_client), '[]'::jsonb),
    'companionProfile', (
      select to_jsonb(t) - 'intervals_sync_lock'
      from public.companion_profiles t where t.client_id = v_client),
    'intervalsCalendar', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.event_date)
      from public.intervals_events t where t.client_id = v_client), '[]'::jsonb),
    'strava', (select to_jsonb(t) from public.strava_links t where t.client_id = v_client),
    'calendarFeed', coalesce((
      select jsonb_agg(jsonb_build_object('created_at', t.created_at, 'revoked_at', t.revoked_at)
        order by t.created_at)
      from public.calendar_tokens t where t.client_id = v_client), '[]'::jsonb),
    -- What was done on her account and record, by her or by her coach.
    'auditLog', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.occurred_at)
      from public.audit_log t
      where t.actor_id = v_user
        or (t.entity = 'client' and t.entity_id = v_client::text)
        or (t.entity = 'profile' and t.entity_id = v_user::text)), '[]'::jsonb)
  );

  return v_out;
end;
$$;

comment on function public.export_my_data () is 'Everything held about the signed-in user, as one JSON document: the app''s data export (GDPR Art. 15/20, packages/api exportMyData). Scoped to auth.uid(); her Strava and calendar-feed tokens are left out. Add a table here when one holding her data is added.';

revoke all on function public.export_my_data () from public;

grant execute on function public.export_my_data () to authenticated;
