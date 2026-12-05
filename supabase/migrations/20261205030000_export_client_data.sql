-- A coach's copy of one athlete's data (5 December 2026).
--
-- The privacy page tells an athlete she can ask the practice for a copy of everything held
-- about her, and until now only she could make one (Export my data in the app). Her coach
-- can now download the same document from the athlete's page in the portal, to answer
-- that request or to hand it on when the athlete moves practice.
--
-- One document, two doors:
--
--   client_data_export(client, profile)  builds it. Not callable from the API at all: it
--                                        takes any client id, so only the two functions
--                                        below, which check who is asking, reach it.
--   export_my_data()                     the athlete's own (20261205020000), now through it.
--   export_client_data(client)           her coach's, for her own athletes only, and every
--                                        download is written to the audit log.
--
-- When a table that holds her data is added, add it to client_data_export.

create or replace function public.client_data_export (p_client uuid, p_profile uuid) returns jsonb language plpgsql stable
set
  search_path = public,
  pg_temp as $$
declare
  v_out jsonb;
begin
  v_out := jsonb_build_object(
    'exportedAt', now(),
    'about', 'Everything Vela holds about you, as your coach''s practice keeps it. Times are UTC. '
      || 'Left out on purpose: the keys that connect Strava and your calendar feed, which are '
      || 'passwords rather than information about you.',
    'profile', (select to_jsonb(p) from public.profiles p where p.id = p_profile),
    'client', (select to_jsonb(c) from public.clients c where c.id = p_client),
    'consents', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.granted_at)
      from public.consents t where t.client_id = p_client), '[]'::jsonb),

    -- Training: what her coach planned, and what she did.
    'programmes', coalesce((
      select jsonb_agg(to_jsonb(a) || jsonb_build_object('programme', pr.name) order by a.start_date)
      from public.assignments a left join public.programs pr on pr.id = a.program_id
      where a.client_id = p_client), '[]'::jsonb),
    'weeklyPlans', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.week_start)
      from public.client_plans t where t.client_id = p_client), '[]'::jsonb),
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
      from public.sessions s where s.client_id = p_client), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.started_at)
      from public.activities t where t.client_id = p_client), '[]'::jsonb),
    'moveRequests', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.move_requests t where t.client_id = p_client), '[]'::jsonb),
    'powerLevel', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.power_level_log t where t.client_id = p_client), '[]'::jsonb),
    'exercisePriorities', coalesce((
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('exercise', e.name) order by e.name)
      from public.client_exercise_priority t left join public.exercises e on e.id = t.exercise_id
      where t.client_id = p_client), '[]'::jsonb),
    'movementAssessments', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.assessed_at)
      from public.companion_movement_profiles t where t.client_id = p_client), '[]'::jsonb),
    'challenges', coalesce((
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('challenge', ch.name) order by t.joined_at)
      from public.challenge_participants t left join public.challenges ch on ch.id = t.challenge_id
      where t.client_id = p_client), '[]'::jsonb),

    -- How she is: check-ins, the weekly questions, measurements.
    'checkIns', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.read_on, t.created_at)
      from public.daily_reads t where t.client_id = p_client), '[]'::jsonb),
    'companionCheckIns', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.log_date, t.created_at)
      from public.companion_readiness t where t.client_id = p_client), '[]'::jsonb),
    'wellness', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.week_start)
      from public.wellness_checks t where t.client_id = p_client), '[]'::jsonb),
    'measurements', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.recorded_at)
      from public.metrics t where t.client_id = p_client), '[]'::jsonb),
    'cycle', (select to_jsonb(t) from public.cycle_context t where t.client_id = p_client),
    'periodStarts', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.started_on)
      from public.period_starts t where t.client_id = p_client), '[]'::jsonb),

    -- Food.
    'foodLogs', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.logged_on, t.created_at)
      from public.food_logs t where t.client_id = p_client), '[]'::jsonb),
    'nutritionTargets', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.effective_from)
      from public.nutrition_targets t where t.client_id = p_client), '[]'::jsonb),
    'nutritionChecks', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.companion_nutrition_shares t where t.client_id = p_client), '[]'::jsonb)
  );

  -- A second object: jsonb_build_object takes at most 100 arguments.
  v_out := v_out || jsonb_build_object(
    'messages', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.messages t where t.client_id = p_client), '[]'::jsonb),
    -- What her answers raised for her coach, and what her coach did with it.
    'coachFlags', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at)
      from public.coach_flags t where t.client_id = p_client), '[]'::jsonb),
    'companionProfile', (
      select to_jsonb(t) - 'intervals_sync_lock'
      from public.companion_profiles t where t.client_id = p_client),
    'intervalsCalendar', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.event_date)
      from public.intervals_events t where t.client_id = p_client), '[]'::jsonb),
    'strava', (select to_jsonb(t) from public.strava_links t where t.client_id = p_client),
    'calendarFeed', coalesce((
      select jsonb_agg(jsonb_build_object('created_at', t.created_at, 'revoked_at', t.revoked_at)
        order by t.created_at)
      from public.calendar_tokens t where t.client_id = p_client), '[]'::jsonb),
    -- What was done on her account and record, by her or by her coach.
    'auditLog', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.occurred_at)
      from public.audit_log t
      where t.actor_id = p_profile
        or (t.entity = 'client' and t.entity_id = p_client::text)
        or (t.entity = 'profile' and t.entity_id = p_profile::text)), '[]'::jsonb)
  );

  return v_out;
end;
$$;

comment on function public.client_data_export (uuid, uuid) is 'Everything held about one athlete (client id, and her profile id, which is null before she has signed in), as one JSON document. Not callable from the API: reached only through export_my_data() and export_client_data(uuid), which check the caller. Add a table here when one holding her data is added.';

-- Supabase grants new functions to authenticated by default; this one takes any id, so
-- nobody calls it directly.
revoke all on function public.client_data_export (uuid, uuid) from public, anon, authenticated;

create or replace function public.export_my_data () returns jsonb language plpgsql stable security definer
set
  search_path = public,
  pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_client uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select c.id into v_client from public.clients c where c.profile_id = v_user;
  return public.client_data_export(v_client, v_user);
end;
$$;

create or replace function public.export_client_data (p_client_id uuid) returns jsonb language plpgsql security definer
set
  search_path = public,
  pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_profile uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.is_coach_of(p_client_id) then
    raise exception 'not your athlete' using errcode = '42501';
  end if;

  select c.profile_id into v_profile from public.clients c where c.id = p_client_id;

  -- Before the read, so the copy shows its own download.
  insert into public.audit_log (actor_id, action, entity, entity_id, via)
  values (v_user, 'client.exported', 'client', p_client_id::text, 'portal');

  return public.client_data_export(p_client_id, v_profile);
end;
$$;

comment on function public.export_client_data (uuid) is 'One athlete''s complete data, for her own coach only (42501 otherwise): the portal''s "Download her data", the same document as her export_my_data(). Each call is written to the audit log as client.exported.';

revoke all on function public.export_client_data (uuid) from public, anon;

grant execute on function public.export_client_data (uuid) to authenticated;
