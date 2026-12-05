-- CP1 gate: two clients must not be able to see each other, and a coach must not be
-- able to see another coach's clients.
--
-- Every negative assertion is paired with a POSITIVE one. Without that pairing this
-- whole file passes for the wrong reason: if a GRANT is missing, every query returns
-- zero rows for everybody, and "the other client sees nothing" is satisfied by an
-- app that is simply broken. That exact failure happened during CP1 — the roster was
-- empty because no privileges had been granted, not because RLS was working.
--
-- Run with:  supabase test db
begin;

select
  plan (280);

-- Fixtures -----------------------------------------------------------------
-- Token columns must be '' rather than NULL or GoTrue cannot scan the row.
insert into
  auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change_token_current,
    email_change,
    phone_change,
    phone_change_token,
    reauthentication_token
  )
values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'coach.a@test.local', now(), '', '', '', '', '', '', '', ''),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'coach.b@test.local', now(), '', '', '', '', '', '', '', ''),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'client.one@test.local', now(), '', '', '', '', '', '', '', ''),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'client.two@test.local', now(), '', '', '', '', '', '', '', '');

update public.profiles set role = 'coach' where id in (
  '00000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-0000000000a2'
);

insert into
  public.coaches (id, practice_name)
values
  ('00000000-0000-4000-8000-0000000000a1', 'Practice A'),
  ('00000000-0000-4000-8000-0000000000a2', 'Practice B');

insert into
  public.clients (id, profile_id, coach_id, email, status)
values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'client.one@test.local', 'active'),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000a2', 'client.two@test.local', 'active');

insert into
  public.consents (client_id, type, policy_version)
values
  ('00000000-0000-4000-8000-0000000000f1', 'health_data_processing', 'test'),
  ('00000000-0000-4000-8000-0000000000f2', 'health_data_processing', 'test');

-- Client One ---------------------------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.clients),
  1::bigint,
  'client one sees exactly one client row (positive control)'
);

select is (
  (select count(*) from public.clients where id = '00000000-0000-4000-8000-0000000000f1'),
  1::bigint,
  'client one CAN see their own row'
);

select is (
  (select count(*) from public.clients where id = '00000000-0000-4000-8000-0000000000f2'),
  0::bigint,
  'client one cannot see client two'
);

select is (
  (select count(*) from public.consents),
  1::bigint,
  'client one sees only their own consent records'
);

-- Client Two ---------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.clients where id = '00000000-0000-4000-8000-0000000000f2'),
  1::bigint,
  'client two CAN see their own row'
);

select is (
  (select count(*) from public.clients where id = '00000000-0000-4000-8000-0000000000f1'),
  0::bigint,
  'client two cannot see client one'
);

-- Coach A ------------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.clients),
  1::bigint,
  'coach A sees exactly their own one client'
);

select is (
  (select count(*) from public.clients where coach_id = '00000000-0000-4000-8000-0000000000a1'),
  1::bigint,
  'coach A CAN see their own client (positive control)'
);

select is (
  (select count(*) from public.clients where coach_id = '00000000-0000-4000-8000-0000000000a2'),
  0::bigint,
  'coach A cannot see coach B clients'
);

select is (
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-0000000000c1'),
  1::bigint,
  'coach A CAN read the profile of their own client'
);

select is (
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-0000000000c2'),
  0::bigint,
  'coach A cannot read the profile of coach B''s client'
);

select is (
  (select count(*) from public.consents),
  1::bigint,
  'coach A sees consent records for their own client only'
);

-- Coach B ------------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.clients),
  1::bigint,
  'coach B sees exactly their own one client'
);

-- Anonymous ----------------------------------------------------------------
set local role anon;

select throws_ok (
  'select count(*) from public.clients',
  '42501',
  null,
  'anonymous is denied outright, not merely filtered to zero rows'
);


-- Exercise library ---------------------------------------------------------
-- Back to the owner role to seed fixtures: the previous block left us as `anon`, and
-- as `authenticated` the WITH CHECK would rightly refuse a row owned by another coach.
reset role;

insert into
  public.exercises (coach_id, name, category, equipment)
values
  ('00000000-0000-4000-8000-0000000000a1', 'A-only Exercise', 'strength', 'Barbell'),
  ('00000000-0000-4000-8000-0000000000a2', 'B-only Exercise', 'strength', 'Barbell');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.exercises where name = 'A-only Exercise'),
  1::bigint,
  'coach A CAN see their own custom exercise (positive control)'
);

select is (
  (select count(*) from public.exercises where name = 'B-only Exercise'),
  0::bigint,
  'coach A cannot see coach B custom exercise'
);

select isnt (
  (select count(*) from public.exercises where coach_id is null),
  0::bigint,
  'the shipped library is visible to a coach'
);

select is (
  (select count(*) from public.exercises where coach_id = '00000000-0000-4000-8000-0000000000a2'),
  0::bigint,
  'coach A sees no rows owned by coach B at all'
);


-- Programmes and sessions --------------------------------------------------
reset role;

insert into public.programs (id, coach_id, name, duration_weeks)
values
  ('00000000-0000-4000-8000-00000000d0a1', '00000000-0000-4000-8000-0000000000a1', 'A Programme', 2),
  ('00000000-0000-4000-8000-00000000d0a2', '00000000-0000-4000-8000-0000000000a2', 'B Programme', 2);

-- Explicit ids: a later test needs to name client one's session while acting AS client
-- two, and a subquery would be filtered by RLS to NULL — which would make the function
-- raise 'session not found' and the test pass for entirely the wrong reason.
insert into public.sessions (id, client_id, title, scheduled_date)
values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000f1', 'A client session', current_date),
  ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000f2', 'B client session', current_date);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.programs),
  1::bigint,
  'coach A sees only their own programme (positive control included)'
);

select is (
  (select count(*) from public.sessions),
  1::bigint,
  'coach A sees sessions for their client only'
);

-- The client herself -------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.sessions),
  1::bigint,
  'client one CAN see her own sessions'
);

select is (
  (select count(*) from public.programs),
  0::bigint,
  'a client reads no programme she is not assigned — she reads sessions, not prescriptions'
);

-- Assigned, she reads that one programme and still no other: a written programme is a
-- piece of text she has to be able to open.
reset role;

insert into public.assignments (coach_id, client_id, program_id, start_date)
values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-00000000d0a1', current_date);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.programs),
  1::bigint,
  'client one reads the programme she is assigned'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.programs),
  0::bigint,
  'client two reads nothing from that assignment'
);

-- A read can be changed for fifteen minutes, by its own client only -------------------
reset role;
insert into public.daily_reads (id, client_id, read_on, read_window, readiness)
values ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000f1', current_date, 'morning', 2);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';
update public.daily_reads set readiness = 3 where id = '00000000-0000-4000-8000-0000000000d1';
select is ((select readiness from public.daily_reads where id = '00000000-0000-4000-8000-0000000000d1'), 3::smallint, 'client one changes her own fresh read');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';
update public.daily_reads set readiness = 0 where id = '00000000-0000-4000-8000-0000000000d1';
reset role;
select is ((select readiness from public.daily_reads where id = '00000000-0000-4000-8000-0000000000d1'), 3::smallint, 'client two cannot touch it');
delete from public.daily_reads where id = '00000000-0000-4000-8000-0000000000d1';

-- Weekly plans: a coach writes for her own clients, a client reads her own ------------
reset role;

insert into public.client_plans (coach_id, client_id, week_start, body)
values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f1', '2026-09-07', 'Three easy sessions.');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';
select is ((select count(*) from public.client_plans), 1::bigint, 'coach A sees the plan she wrote');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';
select is ((select count(*) from public.client_plans), 0::bigint, 'coach B sees no plan of client one');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';
select is ((select count(*) from public.client_plans), 1::bigint, 'client one reads her own weekly plan');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';
select is ((select count(*) from public.client_plans), 0::bigint, 'client two reads nothing of it');


-- API keys -----------------------------------------------------------------
-- A key is a coach's credential and nothing but hers: not visible to another coach,
-- not mintable on her behalf.
reset role;

insert into public.api_keys (coach_id, name, key_hash, prefix)
values
  ('00000000-0000-4000-8000-0000000000a1', 'Claude on the laptop', 'hash-a', 'vela_aaaa');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.api_keys),
  1::bigint,
  'coach A sees her own key (positive control)'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.api_keys),
  0::bigint,
  'coach B sees none of coach A''s keys'
);

select throws_ok (
  $$insert into public.api_keys (coach_id, name, key_hash, prefix)
    values ('00000000-0000-4000-8000-0000000000a1', 'planted', 'hash-x', 'vela_xxxx')$$,
  '42501',
  null,
  'and cannot mint a key that would act as coach A'
);


-- A verified account whose invitation was never accepted --------------------
-- She tapped the link in the invitation email, or typed the code on the sign-in
-- screen: Supabase confirmed her either way, and nothing linked the client row. The
-- app now calls accept_my_invite on every door, so this asserts what that call does
-- for exactly that state — and that it does nothing a second time.
reset role;

insert into
  auth.users (
    id, instance_id, aud, role, email, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change_token_current,
    email_change, phone_change, phone_change_token, reauthentication_token
  )
values
  ('00000000-0000-4000-8000-0000000000c9', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranded@test.local', now(), '', '', '', '', '', '', '', '');

-- Name hints as the portal sends them: the form's optional last name arrives as '',
-- never NULL. accept_my_invite copies hints onto a blank profile, and profiles.last_name
-- is NOT NULL — a NULL hint here would fail the call for a reason unrelated to the test.
insert into public.clients (id, coach_id, email, status, first_name_hint, last_name_hint)
values
  ('00000000-0000-4000-8000-0000000000f9', '00000000-0000-4000-8000-0000000000a1', 'stranded@test.local', 'invited', 'Stranded', '');

insert into public.client_invites (coach_id, client_id, email, token_hash, expires_at)
values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f9', 'stranded@test.local', 'stranded-hash', now() + interval '1 day');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c9';

select is (
  (select public.accept_my_invite()),
  '00000000-0000-4000-8000-0000000000f9'::uuid,
  'a verified user with a pending invitation is linked by accept_my_invite'
);

select is (
  (select status from public.clients where id = '00000000-0000-4000-8000-0000000000f9'),
  'active',
  'and her client row is active and hers to read'
);

select throws_ok (
  $$select public.accept_my_invite()$$,
  'P0002',
  null,
  'a second call finds no pending invitation and changes nothing'
);


-- Activities, Strava links and calendar tokens -----------------------------
reset role;

insert into public.activities (client_id, source, external_id, sport_type, name, started_at, local_date, elapsed_sec, moving_sec)
values
  ('00000000-0000-4000-8000-0000000000f1', 'strava', 'act-1', 'Run', 'Easy run', now(), current_date, 1800, 1750),
  ('00000000-0000-4000-8000-0000000000f2', 'strava', 'act-2', 'Run', 'Tempo', now(), current_date, 2400, 2300);

insert into public.strava_links (client_id, profile_id, athlete_id, athlete_name)
values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 1001, 'Client One');

insert into public.strava_tokens (client_id, access_token, refresh_token, expires_at)
values
  ('00000000-0000-4000-8000-0000000000f1', 'access', 'refresh', now() + interval '6 hours');

-- A programme day with a known id: a client cannot read program_days, so a subquery for
-- one would come back NULL and the insert below would pass for the wrong reason.
insert into public.program_days (id, program_id, week_no, day_no, title)
values
  ('00000000-0000-4000-8000-00000000dd01', '00000000-0000-4000-8000-00000000d0a1', 1, 1, 'Day one');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.activities),
  1::bigint,
  'client one sees her own activity and not client two''s'
);

select is (
  (select count(*) from public.strava_links),
  1::bigint,
  'and can see that her Strava is connected'
);

select throws_ok (
  $$select count(*) from public.strava_tokens$$,
  '42501',
  null,
  'but her tokens are not readable by anyone signed in, herself included'
);

select is (
  (select length(public.ensure_calendar_token())),
  48,
  'she can mint a calendar token'
);

select is (
  (select public.ensure_calendar_token()),
  (select token from public.calendar_tokens),
  'and calling again returns the same one'
);

select throws_ok (
  $$update public.calendar_tokens set profile_id = '00000000-0000-4000-8000-0000000000a1'$$,
  '42501',
  null,
  'but she cannot point her token at another user — the feed would mint a session as them'
);

select lives_ok (
  $$insert into public.sessions (client_id, title, discipline, scheduled_date, status, logged_via)
    values ('00000000-0000-4000-8000-0000000000f1', 'Evening ride', 'run', current_date, 'completed', 'strava')$$,
  'she can file a session for a recorded activity'
);

select throws_ok (
  $$insert into public.sessions (client_id, title, discipline, scheduled_date, status, logged_via)
    values ('00000000-0000-4000-8000-0000000000f1', 'Made up', 'strength', current_date - 3, 'completed', 'app')$$,
  '42501',
  null,
  'but not a session that claims to be app-logged training'
);

select throws_ok (
  $$insert into public.sessions (client_id, title, discipline, scheduled_date, status, logged_via, program_day_id)
    values ('00000000-0000-4000-8000-0000000000f1', 'Fake plan', 'strength', current_date, 'completed', 'strava',
      '00000000-0000-4000-8000-00000000dd01')$$,
  '42501',
  null,
  'nor one attached to a programme day she did not receive'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.activities),
  1::bigint,
  'coach A reads her client''s activity only'
);


-- A second invitation moves the person rather than failing --------------------
-- Client one is linked to practice A. Practice B invites the same address; accepting
-- releases the old row and links the new one, instead of dying on the unique key.
reset role;

insert into public.clients (id, coach_id, email, status, first_name_hint, last_name_hint)
values
  ('00000000-0000-4000-8000-0000000000f5', '00000000-0000-4000-8000-0000000000a2', 'client.one@test.local', 'invited', 'One', '');

insert into public.client_invites (coach_id, client_id, email, token_hash, expires_at)
values
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000f5', 'client.one@test.local', 'move-hash', now() + interval '1 day');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

-- A password reset must never move her practice on its own: the move is refused until
-- she says so, and the refusal names both practices.
select throws_ok (
  $$select public.accept_my_invite()$$,
  'P0003',
  'You are already a client of Practice A. Confirm if you want to move to Practice B.',
  'a person already linked elsewhere is not moved without saying so'
);

select is (
  (select public.accept_my_invite(true)),
  '00000000-0000-4000-8000-0000000000f5'::uuid,
  'and can accept the new invitation once she confirms the move'
);

select is (
  (select profile_id from public.clients where id = '00000000-0000-4000-8000-0000000000f5'),
  '00000000-0000-4000-8000-0000000000c1'::uuid,
  'and is now the new practice''s client'
);

reset role;

select is (
  (select profile_id from public.clients where id = '00000000-0000-4000-8000-0000000000f1'),
  null,
  'while the old row keeps its history with no login attached'
);

-- Put her back where the rest of this file expects her.
update public.clients set profile_id = null where id = '00000000-0000-4000-8000-0000000000f5';
update public.clients set profile_id = '00000000-0000-4000-8000-0000000000c1' where id = '00000000-0000-4000-8000-0000000000f1';

-- A user whose profile never got made still gets in -------------------------
-- The sign-up trigger is meant to create the profile; on the hosted project a client
-- reached accept_my_invite without one. The function makes it itself.
insert into
  auth.users (
    id, instance_id, aud, role, email, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change_token_current,
    email_change, phone_change, phone_change_token, reauthentication_token, raw_user_meta_data
  )
values
  ('00000000-0000-4000-8000-0000000000c8', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'noprofile@test.local', now(), '', '', '', '', '', '', '', '', '{"first_name":"Margot","last_name":"C"}');
delete from public.profiles where id = '00000000-0000-4000-8000-0000000000c8';

insert into public.clients (id, coach_id, email, status, first_name_hint, last_name_hint)
values
  ('00000000-0000-4000-8000-0000000000f8', '00000000-0000-4000-8000-0000000000a1', 'noprofile@test.local', 'invited', 'Margot', 'C');

insert into public.client_invites (coach_id, client_id, email, token_hash, expires_at)
values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f8', 'noprofile@test.local', 'noprofile-hash', now() + interval '1 day');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c8';

select is (
  (select public.accept_my_invite()),
  '00000000-0000-4000-8000-0000000000f8'::uuid,
  'a user with no profile row can still accept'
);

select is (
  (select first_name || ' ' || role::text from public.profiles where id = '00000000-0000-4000-8000-0000000000c8'),
  'Margot client',
  'and the profile is created for her on the way'
);

reset role;


-- Metrics and health import -------------------------------------------------
reset role;

insert into public.metrics (client_id, recorded_at, type, value, source, external_id)
values
  ('00000000-0000-4000-8000-0000000000f1', now(), 'weight_kg', 66.4, 'healthkit', 'hk-a-1'),
  ('00000000-0000-4000-8000-0000000000f2', now(), 'weight_kg', 71.2, 'healthkit', 'hk-b-1');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.metrics),
  1::bigint,
  'client one sees only her own readings (positive control)'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.metrics),
  1::bigint,
  'coach A sees readings for her own client only'
);

-- Idempotency: the same HealthKit sample uuid must never land twice. This is the whole
-- reason the import re-reads overlapping windows instead of tracking a watermark.
reset role;

select throws_ok (
  $$insert into public.metrics (client_id, recorded_at, type, value, source, external_id)
    values ('00000000-0000-4000-8000-0000000000f1', now(), 'weight_kg', 66.4, 'healthkit', 'hk-a-1')$$,
  '23505',
  null,
  'a repeated HealthKit sample uuid is rejected by the unique index'
);

-- Manual entries carry no external id, so two on one day must both be allowed.
select lives_ok (
  $$insert into public.metrics (client_id, recorded_at, type, value, source)
    values ('00000000-0000-4000-8000-0000000000f1', now(), 'weight_kg', 66.2, 'manual'),
           ('00000000-0000-4000-8000-0000000000f1', now(), 'weight_kg', 66.9, 'manual')$$,
  'two manual readings on the same day are both kept'
);

-- The day behind her session is readable — its notes are the prescription on a day
-- written as a sentence — but only through a session of hers.
reset role;
update public.sessions
set program_day_id = '00000000-0000-4000-8000-00000000dd01'
where id = '00000000-0000-4000-8000-0000000000e1';

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.program_days where id = '00000000-0000-4000-8000-00000000dd01'),
  1::bigint,
  'client one reads the programme day her session points at'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.program_days where id = '00000000-0000-4000-8000-00000000dd01'),
  0::bigint,
  'client two cannot see that day at all'
);

-- A client must not be able to read another client's session plan.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select throws_ok (
  $$select * from public.get_session_plan('00000000-0000-4000-8000-0000000000e1')$$,
  '42501',
  null,
  'client two cannot read the session plan of client one'
);

-- ---------------------------------------------------------------------------
-- Nutrition
-- ---------------------------------------------------------------------------

reset role;

insert into
  public.nutrition_targets (client_id, coach_id, effective_from, kcal, protein_g, carbs_g, fat_g)
values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1', current_date - 10, 2400, 120, 280, 80),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000a2', current_date - 10, 2100, 110, 240, 70);

insert into
  public.food_logs (client_id, logged_on, meal, description, kcal, protein_g, carbs_g, fat_g, source)
values
  ('00000000-0000-4000-8000-0000000000f1', current_date, 'breakfast', 'Porridge', 350, 12, 55, 8, 'search'),
  ('00000000-0000-4000-8000-0000000000f2', current_date, 'breakfast', 'Toast', 220, 8, 38, 4, 'search');

insert into
  public.foods (coach_id, source, name, kcal_100g, protein_100g, carbs_100g, fat_100g)
values
  ('00000000-0000-4000-8000-0000000000a1', 'custom', 'A-only Food', 118, 4.6, 15.2, 4.1),
  ('00000000-0000-4000-8000-0000000000a2', 'custom', 'B-only Food', 209, 26, 0, 11.6);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

-- Positive control first: without it, an empty result below proves nothing.
select is (
  (select count(*) from public.food_logs),
  1::bigint,
  'client one sees her own diary entry'
);

select is (
  (select count(*) from public.food_logs where client_id = '00000000-0000-4000-8000-0000000000f2'),
  0::bigint,
  'client one cannot read client two''s diary'
);

select is (
  (select count(*) from public.nutrition_targets),
  1::bigint,
  'client one reads her own target and no other'
);

-- She may read the target but never write one; setting her own would defeat the point
-- of a coach-led model.
select throws_ok (
  $$insert into public.nutrition_targets (client_id, coach_id, effective_from, kcal, protein_g, carbs_g, fat_g)
    values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1', current_date, 1200, 60, 120, 40)$$,
  '42501',
  null,
  'a client cannot set her own macro target'
);

select throws_ok (
  $$select * from public.nutrition_days('00000000-0000-4000-8000-0000000000f2', current_date - 6, current_date)$$,
  '42501',
  null,
  'client one cannot read client two''s daily totals'
);

-- She must be able to find the foods her own coach added — that is what they are for.
-- Getting this wrong made the search box return nothing and look merely empty.
select is (
  (select count(*) from public.foods where name = 'A-only Food'),
  1::bigint,
  'a client CAN search the custom foods her own coach created'
);

select is (
  (select count(*) from public.foods where name = 'B-only Food'),
  0::bigint,
  'a client cannot see another coach''s custom foods'
);

-- The coach reads the diary, and only her own client's.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.food_logs),
  1::bigint,
  'coach A reads her own client''s diary and no other'
);

select is (
  (select entries from public.nutrition_days('00000000-0000-4000-8000-0000000000f1', current_date, current_date)),
  1::int,
  'the coach''s daily totals resolve through the same function the app uses'
);

select is (
  (select target_kcal from public.nutrition_days('00000000-0000-4000-8000-0000000000f1', current_date, current_date)),
  2400,
  'the target in force on the day is attached to it'
);

-- What a client ate is her account of her own day. A coach silently editing it would
-- make the record worth nothing.
update public.food_logs
set kcal = 1
where client_id = '00000000-0000-4000-8000-0000000000f1';

select is (
  (select kcal from public.food_logs where client_id = '00000000-0000-4000-8000-0000000000f1'),
  350::numeric,
  'a coach cannot rewrite what her client logged'
);

-- ---------------------------------------------------------------------------
-- HealthKit import: one row per day, and a day that is allowed to grow
-- ---------------------------------------------------------------------------

-- Apple Health hands out interval samples, not daily figures, so the import buckets them
-- by day on the device and keys each row `type:YYYY-MM-DD`. That key changes what the
-- write has to guarantee, and these assertions pin both halves of it.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

-- One payload repeating a day key must collapse rather than abort. Postgres refuses to
-- update the same row twice in one upsert, so without the dedup step this raises
-- 'cannot affect row a second time' and loses the entire sync, not just the duplicate.
select is (
  public.import_health_metrics (
    '[{"type":"steps","recordedAt":"2026-08-17T09:00:00Z","value":1200,"externalId":"steps:2026-08-17"},
      {"type":"steps","recordedAt":"2026-08-17T10:00:00Z","value":1500,"externalId":"steps:2026-08-17"}]'::jsonb
  ),
  1,
  'a payload repeating one day key writes a single row'
);

select is (
  (select count(*) from public.metrics
   where client_id = '00000000-0000-4000-8000-0000000000f1' and external_id = 'steps:2026-08-17'),
  1::bigint,
  'the day key is stored exactly once'
);

select is (
  (select value from public.metrics
   where client_id = '00000000-0000-4000-8000-0000000000f1' and external_id = 'steps:2026-08-17'),
  1500::numeric,
  'the later sample in the payload is the one kept'
);

-- Re-syncing a day later in the afternoon must RAISE its total. This is precisely what
-- `on conflict do nothing` could not do: a day first synced at 9am would have stayed
-- pinned at its morning figure permanently, which is a quieter bug than the one the
-- rollup was written to fix and a good deal harder to notice.
select is (
  public.import_health_metrics (
    '[{"type":"steps","recordedAt":"2026-08-17T18:00:00Z","value":8400,"externalId":"steps:2026-08-17"}]'::jsonb
  ),
  1,
  're-importing the same day reports a row written, not zero'
);

select is (
  (select value from public.metrics
   where client_id = '00000000-0000-4000-8000-0000000000f1' and external_id = 'steps:2026-08-17'),
  8400::numeric,
  'a daily total climbs as later samples arrive'
);

select is (
  (select count(*) from public.metrics
   where client_id = '00000000-0000-4000-8000-0000000000f1' and type = 'steps'),
  1::bigint,
  'and the re-import does not accumulate a second row for that day'
);

-- ---------------------------------------------------------------------------
-- create_client_invite resolves to exactly one function
-- ---------------------------------------------------------------------------

-- A second overload once sat beside this one, left behind by a `create or replace` that
-- changed the argument list. Every five-argument call then matched both candidates and
-- Postgres refused to choose, which broke inviting a client from the portal outright.
--
-- The seed never caught it: it passes all eight arguments, which matches the newer
-- function uniquely. So the only call shape the application actually sends was the one
-- shape nothing tested. Both halves are asserted below — the count, and the arity.
reset role;

select is (
  (select count(*) from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'create_client_invite'),
  1::bigint,
  'exactly one create_client_invite exists, so no call can be ambiguous'
);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

-- Named arguments, five of them: byte for byte what the portal's createInvite sends.
select lives_ok (
  $$select * from public.create_client_invite(
      p_email => 'new.patient@test.local',
      p_first_name => 'New',
      p_last_name => 'Patient',
      p_condition => 'Sore knee',
      p_goal => 'Walk 5k without pain'
    )$$,
  'the five-argument invite the portal sends resolves and runs'
);

-- ---------------------------------------------------------------------------
-- Messages: both sides read the thread, neither can write as the other
-- ---------------------------------------------------------------------------

reset role;

insert into public.messages (client_id, sender, body)
values
  ('00000000-0000-4000-8000-0000000000f1', 'coach', 'How did Friday feel?'),
  ('00000000-0000-4000-8000-0000000000f2', 'coach', 'Other practice, other client');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.messages),
  1::bigint,
  'client one sees only her own thread (positive control)'
);

select lives_ok (
  $$insert into public.messages (client_id, sender, body)
    values ('00000000-0000-4000-8000-0000000000f1', 'client', 'Sore on the bounds, fine otherwise')$$,
  'a client can write to her own thread as herself'
);

-- The forgery guard. Without the sender check on the insert policy, `sender` would be a
-- decoration the recipient could set, and clinical advice could be fabricated by the
-- person receiving it.
select throws_ok (
  $$insert into public.messages (client_id, sender, body)
    values ('00000000-0000-4000-8000-0000000000f1', 'coach', 'Cleared to run — signed, your physio')$$,
  '42501',
  null,
  'a client CANNOT post a message that appears to come from her physiotherapist'
);

select throws_ok (
  $$insert into public.messages (client_id, sender, body)
    values ('00000000-0000-4000-8000-0000000000f2', 'client', 'Into another client thread')$$,
  '42501',
  null,
  'a client cannot write into another client thread'
);

-- Coach A reads her own client's thread and writes as the coach.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.messages),
  2::bigint,
  'coach A sees the thread for her own client only, both directions'
);

select lives_ok (
  $$insert into public.messages (client_id, sender, body)
    values ('00000000-0000-4000-8000-0000000000f1', 'coach', 'Then we hold the impact work')$$,
  'a coach can reply as the coach'
);

-- Coach B owns a different practice and must see none of it.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.messages where client_id = '00000000-0000-4000-8000-0000000000f1'),
  0::bigint,
  'coach B cannot read another practice thread'
);

-- ---------------------------------------------------------------------------
-- A client sees her own coach, and only her own
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.coaches where id = '00000000-0000-4000-8000-0000000000a1'),
  1::bigint,
  'client one CAN see the practice she belongs to (positive control)'
);

select is (
  (select practice_name from public.coaches where id = '00000000-0000-4000-8000-0000000000a1'),
  'Practice A',
  'and reads its name, which the invitation email already told her'
);

select is (
  (select count(*) from public.coaches where id = '00000000-0000-4000-8000-0000000000a2'),
  0::bigint,
  'client one cannot see a practice she has no relationship with'
);

select is (
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-0000000000a2'),
  0::bigint,
  'nor that other coach''s profile'
);

select is (
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-0000000000c2'),
  0::bigint,
  'and still cannot see another client — the new policy widened nothing else'
);

-- ---------------------------------------------------------------------------
-- Daily reads: hers to write, her coach's to see, nobody's to revise
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select lives_ok (
  $$insert into public.daily_reads (client_id, read_on, read_window, readiness, symptom)
    values ('00000000-0000-4000-8000-0000000000f1', '2026-08-23', 'morning', 3, 'Nothing')$$,
  'a client can log her own morning read (positive control)'
);

-- The lock. Enforced by the index rather than by the app, because "already logged" is a
-- fact about the data and an app that forgets it would let a window be overwritten.
select throws_ok (
  $$insert into public.daily_reads (client_id, read_on, read_window, readiness)
    values ('00000000-0000-4000-8000-0000000000f1', '2026-08-23', 'morning', 1)$$,
  '23505',
  null,
  'the same window on the same day cannot be logged twice'
);

select lives_ok (
  $$insert into public.daily_reads (client_id, read_on, read_window, readiness)
    values ('00000000-0000-4000-8000-0000000000f1', '2026-08-23', 'evening', 2)$$,
  'but a different window the same day is fine'
);

-- A read can be changed for fifteen minutes after it was locked (tested further down)
-- and not after: the amend policy's USING clause stops matching, so the statement runs
-- against no rows. Age these rows first, as postgres, then try as their owner.
reset role;
update public.daily_reads set created_at = now() - interval '20 minutes'
  where client_id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';
update public.daily_reads set readiness = 0
  where client_id = '00000000-0000-4000-8000-0000000000f1';
select is (
  (select count(*) from public.daily_reads
    where client_id = '00000000-0000-4000-8000-0000000000f1' and readiness = 0),
  0::bigint,
  'a read locked more than fifteen minutes ago cannot be revised, even by the person who wrote it'
);

select throws_ok (
  $$delete from public.daily_reads
    where client_id = '00000000-0000-4000-8000-0000000000f1'$$,
  '42501',
  null,
  'nor deleted — the history is the point'
);

select throws_ok (
  $$insert into public.daily_reads (client_id, read_on, read_window, readiness)
    values ('00000000-0000-4000-8000-0000000000f2', '2026-08-23', 'morning', 4)$$,
  '42501',
  null,
  'and she cannot log a read against another client'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.daily_reads),
  2::bigint,
  'her coach can finally see them — which is the whole reason for the table'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.daily_reads),
  0::bigint,
  'another practice sees none of it'
);

-- ---------------------------------------------------------------------------
-- Onboarding: mark_onboarded() is the only way in, and it opens nothing else
-- ---------------------------------------------------------------------------

-- The point of the definer function is that `authenticated` already holds table-wide
-- UPDATE on clients for the coach's benefit, and RLS cannot narrow an update to one
-- column. These four assertions are the proof that the function did not become a second
-- route to the columns a client must never touch.

set local role authenticated;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.clients where onboarded_at is not null),
  0::bigint,
  'a fresh client has not been onboarded'
);

select isnt (
  (select public.mark_onboarded ()),
  null,
  'she can stamp her own row through the function'
);

select is (
  (select count(*) from public.clients where onboarded_at is not null),
  1::bigint,
  'and it took'
);

-- The negative control. Without RLS permitting a client UPDATE this affects zero rows,
-- which is what keeps her from reassigning herself to a different physiotherapist.
update public.clients
set
  coach_id = '00000000-0000-4000-8000-0000000000a2'
where
  profile_id = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select coach_id from public.clients where id = '00000000-0000-4000-8000-0000000000f1'),
  '00000000-0000-4000-8000-0000000000a1'::uuid,
  'but a direct update still cannot move her to another coach'
);

-- One client's call must not stamp anybody else. Read back as the coach, since c1 cannot
-- see c2's row at all — checking as c1 would pass on invisibility rather than on truth.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select onboarded_at from public.clients where id = '00000000-0000-4000-8000-0000000000f2'),
  null,
  'the other practice''s client was left alone'
);

-- ---------------------------------------------------------------------------
-- Challenges: a group total may cross clients; nothing else may
-- ---------------------------------------------------------------------------

-- This is the only feature where one client's activity informs something another client
-- sees, so the assertions are about the shape of what leaks out, not just who can call
-- what. Two participants of the same challenge, plus an outsider in another practice.

reset role;

insert into public.clients (id, profile_id, coach_id, email, status, first_name_hint, last_name_hint)
values
  ('00000000-0000-4000-8000-0000000000f3', null, '00000000-0000-4000-8000-0000000000a1', 'client.three@test.local', 'active', 'Third', 'Client');

insert into public.challenges (id, coach_id, name, metric, starts_on, weeks, weekly_target)
values
  ('00000000-0000-4000-8000-00000000cc09', '00000000-0000-4000-8000-0000000000a1', 'Four weeks, four sessions', 'sessions_completed', '2026-08-03', 4, 4);

insert into public.challenge_participants (challenge_id, coach_id, client_id)
values
  ('00000000-0000-4000-8000-00000000cc09', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-00000000cc09', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f3');

-- Two completed sessions for client one, three for client three, all inside week 1.
insert into public.sessions (client_id, title, discipline, scheduled_date, status)
values
  ('00000000-0000-4000-8000-0000000000f1', 'S1', 'strength', '2026-08-03', 'completed'),
  ('00000000-0000-4000-8000-0000000000f1', 'S2', 'strength', '2026-08-05', 'completed'),
  ('00000000-0000-4000-8000-0000000000f3', 'S3', 'strength', '2026-08-04', 'completed'),
  ('00000000-0000-4000-8000-0000000000f3', 'S4', 'strength', '2026-08-06', 'completed'),
  ('00000000-0000-4000-8000-0000000000f3', 'S5', 'strength', '2026-08-07', 'completed');

set local role authenticated;

-- The coach who owns it -----------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select total from public.challenge_weeks('00000000-0000-4000-8000-00000000cc09') where week_no = 1),
  5::bigint,
  'the owning coach sees the whole group total for week one (positive control)'
);

select is (
  (select count(*) from public.challenge_board('00000000-0000-4000-8000-00000000cc09')),
  2::bigint,
  'and both participants on the board'
);

select is (
  (select target from public.challenge_weeks('00000000-0000-4000-8000-00000000cc09') where week_no = 1),
  8::bigint,
  'the weekly target scales with the head count — two people, four each'
);

-- The other practice --------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.challenges),
  0::bigint,
  'another coach cannot see the challenge at all'
);

select is (
  (select count(*) from public.challenge_board('00000000-0000-4000-8000-00000000cc09')),
  0::bigint,
  'nor read its board by naming its id'
);

select is (
  (select count(*) from public.challenge_standing('00000000-0000-4000-8000-00000000cc09')),
  0::bigint,
  'nor its standing — the guard fails closed for a stranger'
);

-- A participant -------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select count(*) from public.challenges),
  1::bigint,
  'a participant can read the challenge she is in (positive control)'
);

select is (
  (select count(*) from public.challenge_participants),
  1::bigint,
  'but only her own membership row — never the roster of who else is in it'
);

select is (
  (select group_total from public.challenge_standing('00000000-0000-4000-8000-00000000cc09')),
  5::bigint,
  'she gets the group total, which is the point of the feature'
);

select is (
  (select mine from public.challenge_standing('00000000-0000-4000-8000-00000000cc09')),
  2::bigint,
  'and her own share of it, separated out'
);

select is (
  (select participants from public.challenge_standing('00000000-0000-4000-8000-00000000cc09')),
  2,
  'and the head count, so the total has a denominator'
);

-- The shape of the leak. `challenge_standing` returns four integers and no text; a name
-- column appearing here later is the regression this asserts against.
select is (
  (select count(*) from information_schema.routines r
   join information_schema.parameters p on p.specific_name = r.specific_name
   where r.routine_name = 'challenge_standing'
     and p.parameter_mode = 'OUT'
     and p.data_type not in ('integer', 'bigint')),
  0::bigint,
  'challenge_standing returns only integers — no identity can ride out on it'
);

select is (
  (select count(*) from public.challenge_board('00000000-0000-4000-8000-00000000cc09')),
  1::bigint,
  'the board gives a participant only herself, so it cannot be used to name the others'
);

-- A participant must not be able to add herself, or anybody else, to a challenge. This is
-- refused outright rather than silently dropped, which is the better failure: an app that
-- writes and gets nothing back has no way to tell success from a policy denial.
select throws_ok (
  $$insert into public.challenge_participants (challenge_id, coach_id, client_id)
    values ('00000000-0000-4000-8000-00000000cc09', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f2')$$,
  '42501',
  null,
  'and cannot enrol anybody — membership is the coach''s to decide'
);

-- A client in another practice ---------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.challenges),
  0::bigint,
  'a client elsewhere sees no challenge'
);

select is (
  (select count(*) from public.challenge_standing('00000000-0000-4000-8000-00000000cc09')),
  0::bigint,
  'and gets no standing from one she is not in'
);

-- ---------------------------------------------------------------------------
-- The anonymous role holds nothing
-- ---------------------------------------------------------------------------

-- A hosted project applies its own default privileges, and the deployed database was
-- found holding SELECT for `anon` on four tables that RLS alone was protecting. Empty
-- results and denied results look identical from outside; this asserts the difference.
reset role;

select is (
  (select count(*) from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public'),
  0::bigint,
  'anon holds no privilege on any table in public'
);


-- Security review, 21 September 2026 ----------------------------------------
reset role;

insert into public.messages (id, client_id, sender, body)
values
  ('00000000-0000-4000-8000-00000000ee01', '00000000-0000-4000-8000-0000000000f1', 'coach', 'Three sets, stop if it hurts');

insert into public.challenges (id, coach_id, name, metric, starts_on, weeks, weekly_target)
values
  ('00000000-0000-4000-8000-00000000cc0a', '00000000-0000-4000-8000-0000000000a1', 'September', 'sessions_completed', current_date, 4, 3);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select throws_ok (
  $$insert into public.coaches (id, practice_name) values ('00000000-0000-4000-8000-0000000000c1', 'Mine')$$,
  '42501',
  null,
  'a client cannot make herself a coach'
);

select throws_ok (
  $$update public.profiles set role = 'coach' where id = '00000000-0000-4000-8000-0000000000c1'$$,
  '42501',
  null,
  'nor change her own role'
);

select throws_ok (
  $$update public.messages set body = 'Ten sets' where id = '00000000-0000-4000-8000-00000000ee01'$$,
  '42501',
  null,
  'nor rewrite what her physiotherapist wrote'
);

select throws_ok (
  $$insert into public.foods (coach_id, source, barcode, name, kcal_100g, protein_100g, carbs_100g, fat_100g)
    values (null, 'off', '5000159407236', 'Mars Bar', 1, 99, 0, 0)$$,
  '42501',
  null,
  'nor write a product every practice would then read'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select throws_ok (
  $$insert into public.challenge_participants (challenge_id, coach_id, client_id)
    values ('00000000-0000-4000-8000-00000000cc0a', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f2')$$,
  '42501',
  null,
  'coach A cannot enrol coach B''s client in her challenge'
);

-- Coach A has a live invitation out for stranded@test.local (accepted above, so use a
-- fresh address): a second practice cannot invite the same person while it stands.
reset role;
insert into public.clients (id, coach_id, email, status, first_name_hint, last_name_hint)
values
  ('00000000-0000-4000-8000-0000000000f7', '00000000-0000-4000-8000-0000000000a1', 'contested@test.local', 'invited', 'Con', '');
insert into public.client_invites (coach_id, client_id, email, token_hash, expires_at)
values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f7', 'contested@test.local', 'contested-hash', now() + interval '1 day');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select throws_ok (
  $$select * from public.create_client_invite('contested@test.local', 'Con', '')$$,
  'P0004',
  null,
  'coach B cannot invite someone coach A has already invited'
);


-- The calendar follows the programme (23 October 2026) -----------------------
-- A programme of three weeks for client one, assigned from last Monday. Day numbers are
-- weekdays (1 = Monday); the assignment is anchored on the Monday of its start week.
reset role;

insert into public.programs (id, coach_id, name, duration_weeks)
values ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'Reflow', 3);

insert into public.program_days (id, program_id, week_no, day_no, title)
values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000b1', 1, 1, 'Past Monday'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000b1', 3, 1, 'Next-next Monday'),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000b1', 3, 2, 'Next-next Tuesday');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select lives_ok (
  $$select public.assign_program('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000f1', (date_trunc('week', current_date)::date - 7))$$,
  'coach A assigns the programme from last Monday'
);

reset role;
update public.sessions set status = 'completed', completed_at = now()
where program_day_id = '00000000-0000-4000-8000-0000000000d1';

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

delete from public.program_days where id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d3');
select public.sync_program_sessions('00000000-0000-4000-8000-0000000000b1');

select is (
  (select count(*) from public.sessions s join public.assignments a on a.id = s.assignment_id
   where a.program_id = '00000000-0000-4000-8000-0000000000b1' and a.status = 'active' and s.status = 'completed'),
  1::bigint,
  'removing a day never removes the session she completed on it'
);

select is (
  (select count(*) from public.sessions where title = 'Next-next Tuesday'),
  0::bigint,
  'and an upcoming session whose day was removed is taken off her calendar'
);

insert into public.program_days (id, program_id, week_no, day_no, title)
values ('00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000b1', 3, 4, 'Added Thursday');
update public.program_days set title = 'Renamed Monday' where id = '00000000-0000-4000-8000-0000000000d2';
select public.sync_program_sessions('00000000-0000-4000-8000-0000000000b1');

select is (
  (select scheduled_date from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000d4'),
  date_trunc('week', current_date)::date + 10,
  'a day added to the programme lands on her calendar, on its weekday'
);

select is (
  (select title from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000d2'),
  'Renamed Monday',
  'and a renamed day renames her upcoming session'
);

select is (
  public.sync_program_sessions('00000000-0000-4000-8000-0000000000b1'),
  0,
  'a second sync changes nothing'
);

-- A start mid-week anchors on that Monday and skips the earlier days.
select lives_ok (
  $$select public.assign_program('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000f1', (date_trunc('week', current_date)::date + 9))$$,
  'coach A re-assigns from a Wednesday'
);

select is (
  (select start_date from public.assignments where program_id = '00000000-0000-4000-8000-0000000000b1' and status = 'active'),
  date_trunc('week', current_date)::date + 7,
  'and the block is anchored on that week''s Monday'
);


-- Readiness, feedback and the coach's flags (24 October 2026) -----------------
reset role;

update public.clients
set pain_thresholds = '[{"location":"shin","max":3}]'::jsonb, pf_gate = true
where id = '00000000-0000-4000-8000-0000000000f1';

insert into public.sessions (id, client_id, title, scheduled_date)
values
  ('00000000-0000-4000-8000-00000000fa01', '00000000-0000-4000-8000-0000000000f1', 'Run A', current_date - 1),
  ('00000000-0000-4000-8000-00000000fa02', '00000000-0000-4000-8000-0000000000f1', 'Run B', current_date - 2),
  ('00000000-0000-4000-8000-00000000fa03', '00000000-0000-4000-8000-0000000000f1', 'Run C', current_date - 3),
  ('00000000-0000-4000-8000-00000000fa04', '00000000-0000-4000-8000-0000000000f1', 'Run D', current_date - 4);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

update public.sessions set readiness_before = 2 where id = '00000000-0000-4000-8000-00000000fa01';
update public.sessions set pf_flag = true where id = '00000000-0000-4000-8000-00000000fa02';
update public.sessions set pain_location = 'shin', pain_after = 5 where id = '00000000-0000-4000-8000-00000000fa03';
update public.sessions set readiness_before = 4 where id in (
  '00000000-0000-4000-8000-00000000fa02', '00000000-0000-4000-8000-00000000fa03', '00000000-0000-4000-8000-00000000fa04');

select is (
  (select count(*) from public.coach_flags),
  0::bigint,
  'the client cannot see a single flag about herself'
);

select throws_ok (
  $$insert into public.coach_flags (client_id, coach_id, kind, detail)
    values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1', 'pain', 'x')$$,
  '42501',
  null,
  'nor raise one'
);

insert into public.wellness_checks (client_id, week_start, sleep, fatigue, soreness, stress)
values ('00000000-0000-4000-8000-0000000000f1', date_trunc('week', current_date)::date, 3, 2, 4, 3);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select kind from public.coach_flags where session_id = '00000000-0000-4000-8000-00000000fa01'),
  'hold',
  'readiness under 3 asks the coach to decide the day'
);

select is (
  (select count(*) from public.coach_flags where kind = 'pelvic_floor'),
  1::bigint,
  'a pelvic-floor yes flags the coach'
);

select is (
  (select count(*) from public.coach_flags where kind = 'pain' and session_id = '00000000-0000-4000-8000-00000000fa03'),
  1::bigint,
  'shin pain 5 against a threshold of 3 flags the coach'
);

select is (
  (select count(*) from public.coach_flags where kind = 'readiness_low' and resolved_at is null),
  1::bigint,
  'readiness under 5 on four of seven days raises one persistence flag'
);

select is (
  (select count(*) from public.wellness_checks where client_id = '00000000-0000-4000-8000-0000000000f1'),
  1::bigint,
  'the coach reads her client''s weekly wellness'
);

select lives_ok (
  $$update public.coach_flags set resolved_at = now(), resolution = 'monitoring'
    where session_id = '00000000-0000-4000-8000-00000000fa03'$$,
  'the coach resolves a flag'
);

select throws_ok (
  $$update public.coach_flags set detail = 'rewritten' where kind = 'hold'$$,
  '42501',
  null,
  'but cannot rewrite what it said'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.coach_flags),
  0::bigint,
  'another coach sees none of them'
);

-- Freshness, the divergence flag and cycle context (25 October 2026) -----------
reset role;

-- Four weeks of steady training for client one: 40 minutes at RPE 5 every other day.
insert into public.sessions (client_id, title, scheduled_date, status, duration_sec, session_rpe)
select '00000000-0000-4000-8000-0000000000f1', 'Steady', current_date - g, 'completed', 2400, 5
from generate_series(1, 27, 2) g;

-- One session she rated 6 for 30 minutes, and one Strava brought with heart rate.
insert into public.sessions (id, client_id, title, scheduled_date, status, duration_sec, session_rpe)
values
  ('00000000-0000-4000-8000-00000000fb01', '00000000-0000-4000-8000-0000000000f1', 'Rated', current_date - 40, 'completed', 1800, 6),
  ('00000000-0000-4000-8000-00000000fb02', '00000000-0000-4000-8000-0000000000f1', 'Strava run', current_date - 41, 'completed', 3000, 3);

insert into public.activities (client_id, session_id, source, external_id, sport_type, name, started_at, local_date, elapsed_sec, moving_sec, avg_hr, max_hr)
values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-00000000fb02', 'strava', 'tap-1', 'Run', 'Strava run',
  now() - interval '41 days', current_date - 41, 3100, 3000, 160, 190);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select load from public.session_loads('00000000-0000-4000-8000-0000000000f1', current_date - 40, current_date - 40)
    where session_id = '00000000-0000-4000-8000-00000000fb01'),
  180::numeric,
  'session load is RPE times minutes'
);

select is (
  (select basis || ' ' || load from public.session_loads('00000000-0000-4000-8000-0000000000f1', current_date - 41, current_date - 41)
    where session_id = '00000000-0000-4000-8000-00000000fb02'),
  'heart_rate 250',
  'where Strava has heart rate it sets the intensity (160 of 190 reads as 5, over 50 minutes)'
);

select ok (
  (select ratio between 0.8 and 1.3 and history_days >= 21
    from public.client_freshness('00000000-0000-4000-8000-0000000000f1')),
  'a steady month reads as a steady ratio'
);

-- Wellness: two good earlier weeks, then this week's (3, 2, 4, 3 = 12) re-sent.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

insert into public.wellness_checks (client_id, week_start, sleep, fatigue, soreness, stress)
values
  ('00000000-0000-4000-8000-0000000000f1', date_trunc('week', current_date)::date - 14, 2, 2, 2, 2),
  ('00000000-0000-4000-8000-0000000000f1', date_trunc('week', current_date)::date - 7, 2, 2, 2, 2);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.coach_flags where kind = 'divergence'),
  0::bigint,
  'no divergence flag before there is a trend to diverge from'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

update public.wellness_checks set stress = 3
where client_id = '00000000-0000-4000-8000-0000000000f1' and week_start = date_trunc('week', current_date)::date;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.coach_flags where kind = 'divergence' and resolved_at is null),
  1::bigint,
  'wellness four points worse on a steady load flags the coach'
);

-- Cycle context: nothing without its own consent; gone when it is withdrawn.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select throws_ok (
  $$insert into public.cycle_context (client_id, status) values ('00000000-0000-4000-8000-0000000000f1', 'regular')$$,
  '42501',
  null,
  'cycle context cannot be stored without its consent'
);

select lives_ok (
  $$select public.record_consent (array['cycle_context']::public.consent_type[], '2026-10-25');
    insert into public.cycle_context (client_id, status) values ('00000000-0000-4000-8000-0000000000f1', 'regular');
    insert into public.period_starts (client_id, started_on) values ('00000000-0000-4000-8000-0000000000f1', current_date - 10)$$,
  'with consent she records her cycle'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.period_starts),
  1::bigint,
  'her coach reads it while the consent stands'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.cycle_context),
  0::bigint,
  'another coach does not'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

update public.consents set revoked_at = now()
where client_id = '00000000-0000-4000-8000-0000000000f1' and type = 'cycle_context';

reset role;

select is (
  (select count(*) from public.cycle_context where client_id = '00000000-0000-4000-8000-0000000000f1')
    + (select count(*) from public.period_starts where client_id = '00000000-0000-4000-8000-0000000000f1'),
  0::bigint,
  'withdrawing the consent deletes what it covered'
);

-- A calendar you can move (26 October 2026) ----------------------------------
-- A two-week block from next Monday: Monday and Wednesday of week 1, Monday of week 2.
insert into public.programs (id, coach_id, name, duration_weeks)
values ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a1', 'Moves', 2);

insert into public.program_days (id, program_id, week_no, day_no, title)
values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000b2', 1, 1, 'Mon one'),
  ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000b2', 1, 3, 'Wed one'),
  ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000b2', 2, 1, 'Mon two');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select public.assign_program('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000f1', date_trunc('week', current_date)::date + 7);

select is (
  (select array_agg(distinct status) from public.block_progress
   where client_id = '00000000-0000-4000-8000-0000000000f1' and program_id = '00000000-0000-4000-8000-0000000000b1'),
  array['replaced'],
  'a block replaced by a new one stays listed, as replaced'
);

select is (
  public.move_session((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'),
    date_trunc('week', current_date)::date + 8),
  1,
  'the coach moves one session'
);

select is (
  (select original_date from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1' and moved_at is not null),
  date_trunc('week', current_date)::date + 7,
  'and it remembers the day the programme gave it'
);

select is (
  public.move_session((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e2'),
    date_trunc('week', current_date)::date + 11, true),
  2,
  'moving with the rest of the block shifts every planned session after it'
);

select is (
  (select scheduled_date from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e3'),
  date_trunc('week', current_date)::date + 16,
  'by the same number of days'
);

update public.program_days set title = 'Mon one, renamed' where id = '00000000-0000-4000-8000-0000000000e1';
select public.sync_program_sessions('00000000-0000-4000-8000-0000000000b2');

select is (
  (select title || ' ' || (scheduled_date - date_trunc('week', current_date)::date) from public.sessions
   where program_day_id = '00000000-0000-4000-8000-0000000000e1'),
  'Mon one, renamed 8',
  'the reflow renames a moved session but leaves it on its new day'
);

select public.move_session((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'),
  date_trunc('week', current_date)::date + 7);

select is (
  (select count(*)::integer from public.sessions
   where program_day_id = '00000000-0000-4000-8000-0000000000e1' and (moved_at is not null or original_date is not null)),
  0,
  'moved back onto its programmed day, it is no longer marked as moved'
);

reset role;
update public.sessions set status = 'completed' where program_day_id = '00000000-0000-4000-8000-0000000000e3';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select throws_ok (
  format('select public.move_session(%L, %L)',
    (select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e3'),
    date_trunc('week', current_date)::date + 20),
  '22023',
  null,
  'a completed session never moves'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select throws_ok (
  format('select public.move_session(%L, %L)',
    (select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'),
    date_trunc('week', current_date)::date + 12),
  'P0002',
  null,
  'the client cannot move a session herself'
);

select throws_ok (
  format($$insert into public.move_requests (client_id, session_id, from_date, to_date) values (%L, %L, current_date, current_date + 1)$$,
    '00000000-0000-4000-8000-0000000000f1',
    (select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1')),
  '42501',
  null,
  'nor write a request except through the app''s request'
);

select lives_ok (
  format($$select public.request_session_move(%L, %L, 'Work trip')$$,
    (select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'),
    date_trunc('week', current_date)::date + 12),
  'she asks to move it'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select throws_ok (
  format('select public.decide_move_request(%L, true)',
    (select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1')),
  'P0002',
  null,
  'another coach cannot answer it'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.coach_flags where kind = 'move_request' and resolved_at is null),
  1::bigint,
  'her coach sees the request as a decision to make'
);

select public.decide_move_request((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'), true);

select is (
  (select (scheduled_date - date_trunc('week', current_date)::date) || ' ' ||
     (select status from public.move_requests where session_id = s.id) || ' ' ||
     (select count(*) from public.coach_flags where kind = 'move_request' and resolved_at is null)
   from public.sessions s where program_day_id = '00000000-0000-4000-8000-0000000000e1'),
  '12 accepted 0',
  'granting it moves the session, closes the request and resolves the flag'
);

-- Her library, not a catalogue (27 October 2026) ------------------------------
-- A gated movement and a circuit on the Monday of the moved block, for client one.
reset role;

insert into public.exercises (id, coach_id, name, category, gates)
values ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000a1', 'Depth drop', 'plyometric', '{shin}');
insert into public.exercises (id, coach_id, name, category)
values ('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-0000000000a1', 'Calf raise, bent knee', 'strength');
insert into public.exercises (id, coach_id, name, category, kind, block_items)
values ('00000000-0000-4000-8000-0000000000c5', '00000000-0000-4000-8000-0000000000a1', 'Bun Burner 20', 'strength', 'block',
  '[{"exercise_id": "00000000-0000-4000-8000-0000000000c4", "dose": "40 s on"}]');
insert into public.program_items (program_day_id, exercise_id, order_index)
values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000c3', 1),
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000c5', 2);
insert into public.exercise_domains (coach_id, code, name)
values ('00000000-0000-4000-8000-0000000000a1', 'FA', 'Foot & ankle');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select gate_open from public.get_session_plan((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'))
   where exercise_id = '00000000-0000-4000-8000-0000000000c3'),
  false,
  'a movement behind a gate she has not cleared waits'
);

select is (
  (select block_items -> 0 ->> 'name' from public.get_session_plan((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'))
   where exercise_id = '00000000-0000-4000-8000-0000000000c5'),
  'Calf raise, bent knee',
  'a circuit arrives with its movements spelled out'
);

select throws_ok (
  $$insert into public.client_exercise_priority (client_id, exercise_id, level)
    values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c4', 'priority')$$,
  '42501',
  null,
  'a client cannot set her own priorities'
);

update public.clients set cleared_gates = '{shin}' where id = '00000000-0000-4000-8000-0000000000f1';

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select throws_ok (
  format('select public.set_gate_override(%L, %L, true)',
    (select id from public.assignments where program_id = '00000000-0000-4000-8000-0000000000b2' and status = 'active'), 'shin'),
  'P0002',
  null,
  'another coach cannot override a gate'
);

select is (
  (select count(*) from public.exercise_domains),
  0::bigint,
  'nor see her domains'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select cleared_gates from public.clients where id = '00000000-0000-4000-8000-0000000000f1'),
  '{}'::text[],
  'the client could not clear her own gate'
);

select public.set_gate_override(
  (select id from public.assignments where program_id = '00000000-0000-4000-8000-0000000000b2' and status = 'active'), 'shin', true);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select gate_open from public.get_session_plan((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'))
   where exercise_id = '00000000-0000-4000-8000-0000000000c3'),
  true,
  'the coach''s override for the block lets it through'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select public.set_gate_override(
  (select id from public.assignments where program_id = '00000000-0000-4000-8000-0000000000b2' and status = 'active'), 'shin', false);
update public.clients set cleared_gates = '{shin}' where id = '00000000-0000-4000-8000-0000000000f1';

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select gate_open from public.get_session_plan((select id from public.sessions where program_day_id = '00000000-0000-4000-8000-0000000000e1'))
   where exercise_id = '00000000-0000-4000-8000-0000000000c3'),
  true,
  'and so does clearing her through the gate'
);

-- Fuel for today (28 October 2026) ---------------------------------------------
reset role;

insert into public.fuel_cards (coach_id, key, kind, title, face, published)
values
  ('00000000-0000-4000-8000-0000000000a1', 'long', 'session', 'Long run', '{"before": "Her words."}', true),
  ('00000000-0000-4000-8000-0000000000a1', 'supplement:iron', 'supplement', 'Iron', '{"cue": "Test first."}', false);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select string_agg(key, ',') from public.fuel_cards),
  'long',
  'a client reads her coach''s published cards and none of the drafts'
);

select throws_ok (
  $$insert into public.fuel_cards (coach_id, key, kind, title) values ('00000000-0000-4000-8000-0000000000a1', 'x', 'cue', 'x')$$,
  '42501',
  null,
  'and cannot write one'
);

update public.clients set calorie_tracking = true, restrictive_pattern = false
where id = '00000000-0000-4000-8000-0000000000f1';

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.fuel_cards),
  0::bigint,
  'another practice''s client reads none of them'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.fuel_cards),
  0::bigint,
  'nor does another coach'
);

reset role;

select is (
  (select calorie_tracking from public.clients where id = '00000000-0000-4000-8000-0000000000f1'),
  false,
  'calorie tracking is her coach''s switch, not hers'
);

-- Power, periodisation and the evidence (29 October 2026) ---------------------
reset role;
update public.clients set cleared_gates = '{shin}', power_level = null
where id = '00000000-0000-4000-8000-0000000000f1';

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select lives_ok (
  $$select public.set_power_level('00000000-0000-4000-8000-0000000000f1', 1::smallint, 'Landings clean')$$,
  'the coach starts her on L1'
);

select throws_ok (
  $$select public.set_power_level('00000000-0000-4000-8000-0000000000f1', 3::smallint)$$,
  '22023',
  null,
  'the ladder is climbed one level at a time'
);

select throws_ok (
  $$select public.set_power_level('00000000-0000-4000-8000-0000000000f1', 2::smallint)$$,
  '22023',
  null,
  'and not above L1 before both gates are cleared'
);

update public.clients set cleared_gates = '{pelvic_floor,shin}' where id = '00000000-0000-4000-8000-0000000000f1';

select lives_ok (
  $$select public.set_power_level('00000000-0000-4000-8000-0000000000f1', 2::smallint, 'Gate clean')$$,
  'past both gates, the coach moves her to L2'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select throws_ok (
  $$select public.set_power_level('00000000-0000-4000-8000-0000000000f1', 3::smallint)$$,
  'P0002',
  null,
  'a client cannot move herself up'
);

select is (
  (select count(*) from public.power_level_log),
  2::bigint,
  'and reads her own ladder history'
);

-- A block whose second week is a deload, assigned from last Monday, its load week not done.
reset role;
insert into public.programs (id, coach_id, name, duration_weeks, deload_weeks, phase)
values ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000a1', 'Build', 2, '{2}', 'build');
insert into public.program_days (program_id, week_no, day_no, title)
values
  ('00000000-0000-4000-8000-0000000000b3', 1, 1, 'Load Monday'),
  ('00000000-0000-4000-8000-0000000000b3', 1, 3, 'Load Wednesday'),
  ('00000000-0000-4000-8000-0000000000b3', 2, 7, 'Deload Sunday');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select public.assign_program('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000f1', date_trunc('week', current_date)::date - 7);

select is (
  public.raise_deload_checks(),
  1,
  'a deload week after load weeks not done asks the coach'
);

select is (
  public.raise_deload_checks(),
  0,
  'once'
);

select public.decide_deload(
  (select id from public.assignments where program_id = '00000000-0000-4000-8000-0000000000b3' and status = 'active'), 2, 'repeat');

select is (
  (select scheduled_date - date_trunc('week', current_date)::date from public.sessions where title = 'Deload Sunday'),
  13,
  'repeating the load week moves the deload a week later'
);

select is (
  (select (deload_decisions ->> '2') from public.assignments where program_id = '00000000-0000-4000-8000-0000000000b3' and status = 'active')
    || ' ' || public.raise_deload_checks()
    || ' ' || (select count(*) from public.coach_flags where kind = 'deload_check' and resolved_at is null),
  'repeat 0 0',
  'and her answer is recorded, the flag resolved, and never asked again'
);

reset role;
insert into public.evidence_refs (coach_id, topic, title)
values ('00000000-0000-4000-8000-0000000000a1', 'Freshness', 'Session RPE');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.evidence_refs),
  0::bigint,
  'her evidence list is hers alone'
);

-- The fuelling check after a session (30 October 2026) --------------------------
reset role;
update public.clients set restrictive_pattern = true where id = '00000000-0000-4000-8000-0000000000f1';
insert into public.sessions (id, client_id, title, scheduled_date)
values
  ('00000000-0000-4000-8000-00000000fc01', '00000000-0000-4000-8000-0000000000f1', 'Long run', current_date - 1),
  ('00000000-0000-4000-8000-00000000fc02', '00000000-0000-4000-8000-0000000000f1', 'Tempo', current_date - 5);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select lives_ok (
  $$update public.sessions
    set fuel_followed = 'partly', fuel_enough = 'ran_out', fuel_gut = 3, fuel_barrier = 'stomach'
    where id = '00000000-0000-4000-8000-00000000fc01'$$,
  'she records her fuelling check on her own session'
);

select throws_ok (
  $$update public.sessions set fuel_enough = 'starving' where id = '00000000-0000-4000-8000-00000000fc02'$$,
  '23514',
  null,
  'and only from the four answers'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.coach_flags
   where kind = 'fuel' and session_id = '00000000-0000-4000-8000-00000000fc01' and resolved_at is null),
  1::bigint,
  'having to stop for her stomach flags her coach'
);

select is (
  (select count(*) from public.coach_flags where kind = 'fuel' and session_id is null),
  0::bigint,
  'running out of energy once does not'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';
update public.sessions set fuel_followed = 'yes', fuel_enough = 'ran_out', fuel_gut = 0
where id = '00000000-0000-4000-8000-00000000fc02';

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select ok (
  (select detail like 'Ran out of energy on 2 fuelled sessions%restrictive patterns%'
   from public.coach_flags where kind = 'fuel' and session_id is null and resolved_at is null),
  'twice in 14 days does, and says she is flagged for restrictive patterns'
);

update public.coach_flags set resolved_at = now(), resolution = 'talked'
where kind = 'fuel' and session_id is null;

reset role;
insert into public.sessions (id, client_id, title, scheduled_date)
values ('00000000-0000-4000-8000-00000000fc03', '00000000-0000-4000-8000-0000000000f1', 'Old long run', current_date - 20);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';
update public.sessions set fuel_followed = 'yes', fuel_enough = 'ran_out', fuel_gut = 0
where id = '00000000-0000-4000-8000-00000000fc03';

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.coach_flags where kind = 'fuel' and session_id is null and resolved_at is null),
  0::bigint,
  'catching up on a session from weeks ago does not re-raise a flag she has dealt with'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.sessions where fuel_followed is not null),
  0::bigint,
  'another coach sees none of her answers'
);

reset role;
update public.clients set restrictive_pattern = false where id = '00000000-0000-4000-8000-0000000000f1';

-- Race-block fuel types on a day (31 October 2026) -----------------------------
reset role;

select lives_ok (
  $$update public.program_days set fuel_type = 'long_rehearsal'
    where program_id = '00000000-0000-4000-8000-0000000000b3' and title = 'Load Monday'$$,
  'a day can take a race-block long-run card'
);

select throws_ok (
  $$update public.program_days set fuel_type = 'carb_load'
    where program_id = '00000000-0000-4000-8000-0000000000b3' and title = 'Load Monday'$$,
  '23514',
  null,
  'and only a known one'
);

insert into public.fuel_cards (coach_id, key, kind, title, face, detail, published)
values ('00000000-0000-4000-8000-0000000000a1', 'golden', 'cue', 'Draft rule',
  '{"cue":"Her draft wording."}', '{}', false);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select ok (
  'golden' = any (array(select public.hidden_fuel_cards ())),
  'her phone learns which cards her coach keeps as drafts'
);

select is (
  (select count(*) from public.fuel_cards where key = 'golden'),
  0::bigint,
  'but never their wording'
);

reset role;

-- The companion (1 November 2026) --------------------------------------------
-- Her readiness taps are hers; the radar is the coach's; routes and tiles are the
-- coach's list for her own clients; the strength list is read from the library.
reset role;

update public.clients set cleared_gates = '{}' where id = '00000000-0000-4000-8000-0000000000f1';

insert into public.client_exercise_priority (client_id, exercise_id, level)
values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c4', 'priority'),
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c3', 'yes')
on conflict (client_id, exercise_id) do update set level = excluded.level;

insert into public.companion_movement_profiles (client_id, scores)
values ('00000000-0000-4000-8000-0000000000f1', '{"Foot & ankle": 3}');

insert into public.companion_routes (coach_id, name, active)
values
  ('00000000-0000-4000-8000-0000000000a1', 'Coach A loop', true),
  ('00000000-0000-4000-8000-0000000000a1', 'Coach A retired loop', false),
  ('00000000-0000-4000-8000-0000000000a2', 'Coach B loop', true);

insert into public.companion_resources (coach_id, title)
values ('00000000-0000-4000-8000-0000000000a1', 'Coach A tile');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select lives_ok (
  $$insert into public.companion_readiness (client_id, sleep, legs) values ('00000000-0000-4000-8000-0000000000f1', 2, 1)$$,
  'she logs her own morning check'
);

select is (
  (select count(*) from public.companion_readiness where client_id = '00000000-0000-4000-8000-0000000000f1'),
  1::bigint,
  'and reads it back'
);

select throws_ok (
  $$insert into public.companion_readiness (client_id, sleep) values ('00000000-0000-4000-8000-0000000000f2', 0)$$,
  '42501',
  null,
  'but cannot log one for another client'
);

select is (
  (select count(*) from public.companion_movement_profiles),
  1::bigint,
  'she reads her movement radar'
);

select throws_ok (
  $$insert into public.companion_movement_profiles (client_id, scores) values ('00000000-0000-4000-8000-0000000000f1', '{"Foot & ankle": 5}')$$,
  '42501',
  null,
  'but the radar is her coach''s to score'
);

select is (
  (select count(*) from public.companion_routes where name = 'Coach A loop'),
  1::bigint,
  'she sees her coach''s routes'
);

select is (
  (select count(*) from public.companion_routes where name = 'Coach A retired loop'),
  0::bigint,
  'not the ones her coach retired'
);

select is (
  (select count(*) from public.companion_routes where name = 'Coach B loop'),
  0::bigint,
  'and not another coach''s'
);

select is (
  (select count(*) from public.companion_resources),
  1::bigint,
  'she sees her coach''s Learn tiles'
);

select is (
  (select count(*) from public.companion_my_strength ()),
  1::bigint,
  'her strength list leaves out a movement behind a gate she has not cleared'
);

select is (
  (select tag from public.companion_my_strength () where movement = 'Calf raise, bent knee'),
  'focus',
  'and a priority reads as focus'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.companion_readiness),
  0::bigint,
  'another client sees none of her morning checks'
);

select is (
  (select count(*) from public.companion_routes where coach_id = '00000000-0000-4000-8000-0000000000a1'),
  0::bigint,
  'nor her coach''s routes'
);

select is (
  (select count(*) from public.companion_my_strength ()),
  0::bigint,
  'nor her strength list'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select count(*) from public.companion_readiness where client_id = '00000000-0000-4000-8000-0000000000f1'),
  1::bigint,
  'her coach reads her morning checks'
);

select lives_ok (
  $$insert into public.companion_movement_profiles (client_id, scores) values ('00000000-0000-4000-8000-0000000000f1', '{"Foot & ankle": 4}')$$,
  'and scores her radar'
);

select throws_ok (
  $$insert into public.companion_routes (coach_id, name) values ('00000000-0000-4000-8000-0000000000a2', 'Planted')$$,
  '42501',
  null,
  'but cannot add a route to another coach''s list'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.companion_readiness where client_id = '00000000-0000-4000-8000-0000000000f1'),
  0::bigint,
  'another coach sees none of her morning checks'
);

reset role;

-- The companion UX pass (2 November 2026) -------------------------------------
-- A nutrition share is hers to send and her coach's to read, nobody else's, and it is
-- never edited after the fact. Her coach sets the race; she reads it. The verdict she was
-- shown is saved with her check and her coach reads it.
reset role;

insert into public.companion_profiles (client_id) values ('00000000-0000-4000-8000-0000000000f1')
on conflict (client_id) do nothing;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select lives_ok (
  $$insert into public.companion_nutrition_shares (client_id, energy, iron, vitamin_d, periods_flag)
    values ('00000000-0000-4000-8000-0000000000f1', 'flag', 'clear', 'watch', true)$$,
  'she shares her nutrition results with her coach'
);

select is (
  (select count(*) from public.companion_nutrition_shares),
  1::bigint,
  'and reads her share back'
);

select throws_ok (
  $$insert into public.companion_nutrition_shares (client_id, energy, iron, vitamin_d)
    values ('00000000-0000-4000-8000-0000000000f2', 'clear', 'clear', 'clear')$$,
  '42501',
  null,
  'but cannot share on behalf of another client'
);

select throws_ok (
  $$update public.companion_nutrition_shares set energy = 'clear'$$,
  '42501',
  null,
  'and cannot change a share once it is sent'
);

select throws_ok (
  $$insert into public.companion_nutrition_shares (client_id, energy, iron, vitamin_d)
    values ('00000000-0000-4000-8000-0000000000f1', 'fine', 'clear', 'clear')$$,
  '23514',
  null,
  'a share holds only clear, watch or flag'
);

select lives_ok (
  $$update public.companion_readiness set verdict = 'ease'
    where client_id = '00000000-0000-4000-8000-0000000000f1'$$,
  'her check keeps the verdict it showed her'
);

select throws_ok (
  $$update public.companion_readiness set verdict = 'push'
    where client_id = '00000000-0000-4000-8000-0000000000f1'$$,
  '23514',
  null,
  'and only go, ease or easy'
);

select results_eq (
  $$with u as (
      update public.companion_profiles set race_name = 'Her own race'
      where client_id = '00000000-0000-4000-8000-0000000000f1'
      returning 1
    ) select count(*) from u$$,
  $$values (0::bigint)$$,
  'the race is her coach''s to set'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.companion_nutrition_shares),
  0::bigint,
  'another client sees none of her shares'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  (select energy from public.companion_nutrition_shares
    where client_id = '00000000-0000-4000-8000-0000000000f1'),
  'flag',
  'her coach reads her share'
);

select is (
  (select verdict from public.companion_readiness
    where client_id = '00000000-0000-4000-8000-0000000000f1'),
  'ease',
  'and the verdict she was shown'
);

select lives_ok (
  $$update public.companion_profiles set race_name = 'Angkor Wat Half', race_date = '2026-12-06'
    where client_id = '00000000-0000-4000-8000-0000000000f1'$$,
  'her coach sets her race'
);

select throws_ok (
  $$update public.companion_nutrition_shares set energy = 'clear'$$,
  '42501',
  null,
  'but cannot rewrite her share'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select race_name from public.companion_profiles
    where client_id = '00000000-0000-4000-8000-0000000000f1'),
  'Angkor Wat Half',
  'she reads the race her coach set'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select is (
  (select count(*) from public.companion_nutrition_shares),
  0::bigint,
  'another coach sees none of her shares'
);

select is (
  (select count(*) from public.companion_profiles
    where client_id = '00000000-0000-4000-8000-0000000000f1'),
  0::bigint,
  'nor her race'
);

reset role;

-- The companion, round two (3 November 2026) -----------------------------------
-- The coach's WhatsApp link: hers to set, her clients' to read, nobody else's, and only a
-- real WhatsApp link. Today's movements: the client's own sessions or her coach's, never
-- another's, with a movement behind a gate she hasn't cleared left out.
reset role;

-- Her own session on the day that holds a gated movement and a circuit. An explicit id, as
-- a later test calls as client two with client one's session, where a subquery would be
-- filtered to NULL and pass for the wrong reason. (The moved block's sessions went when a
-- later block replaced it.)
insert into public.sessions (id, client_id, title, scheduled_date, program_day_id)
values ('00000000-0000-4000-8000-00000000e9a1', '00000000-0000-4000-8000-0000000000f1', 'Strength', current_date,
  '00000000-0000-4000-8000-0000000000e1');
update public.clients set cleared_gates = '{shin}' where id = '00000000-0000-4000-8000-0000000000f1';
select set_config('test.mv_session', '00000000-0000-4000-8000-00000000e9a1', true);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select lives_ok (
  $$update public.profiles set whatsapp_url = 'https://wa.me/6591234567'
    where id = '00000000-0000-4000-8000-0000000000a1'$$,
  'a coach sets her own WhatsApp link'
);

select throws_ok (
  $$update public.profiles set whatsapp_url = 'https://evil.example/?u=https://wa.me/1'
    where id = '00000000-0000-4000-8000-0000000000a1'$$,
  '23514',
  null,
  'and only a WhatsApp link'
);

select is (
  (select array_agg(exercise_name order by order_index)
   from public.companion_session_movements(array[current_setting('test.mv_session')::uuid])),
  array['Depth drop', 'Bun Burner 20'],
  'a coach reads the movements in her client''s session'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select lives_ok (
  $$update public.profiles set whatsapp_url = 'https://chat.whatsapp.com/GroupInvite42'
    where id = '00000000-0000-4000-8000-0000000000a2'$$,
  'another coach sets a group invite as hers'
);

select throws_ok (
  format('select * from public.companion_session_movements(array[%L]::uuid[])', current_setting('test.mv_session')),
  '42501',
  null,
  'but cannot read the movements in a session that is not her client''s'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select whatsapp_url from public.profiles where id = '00000000-0000-4000-8000-0000000000a1'),
  'https://wa.me/6591234567',
  'a client reads her own coach''s WhatsApp link'
);

select is (
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-0000000000a2'),
  0::bigint,
  'and not another coach''s'
);

select throws_ok (
  $$update public.profiles set whatsapp_url = 'https://wa.me/6500000000'
    where id = '00000000-0000-4000-8000-0000000000c1'$$,
  '23514',
  null,
  'a WhatsApp link is a coach''s, not a client''s'
);

select is (
  (select array_agg(exercise_name order by order_index)
   from public.companion_session_movements(array[current_setting('test.mv_session')::uuid])),
  array['Depth drop', 'Bun Burner 20'],
  'a client reads the movements in her own session'
);

reset role;
update public.clients set cleared_gates = '{}' where id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;

select is (
  (select array_agg(exercise_name order by order_index)
   from public.companion_session_movements(array[current_setting('test.mv_session')::uuid])),
  array['Bun Burner 20'],
  'a movement behind a gate she has not cleared is left out'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select whatsapp_url from public.profiles where id = '00000000-0000-4000-8000-0000000000a2'),
  'https://chat.whatsapp.com/GroupInvite42',
  'the other client reads her own coach''s link'
);

select throws_ok (
  format('select * from public.companion_session_movements(array[%L]::uuid[])', current_setting('test.mv_session')),
  '42501',
  null,
  'but cannot read the movements in another client''s session'
);

reset role;

-- One way to reach the coach (5 December 2026) -----------------------------------
-- Her channel: hers to choose, WhatsApp only with a link to open, and her clients' to read.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select lives_ok (
  $$update public.profiles set contact_channel = 'whatsapp'
    where id = '00000000-0000-4000-8000-0000000000a1'$$,
  'a coach with a WhatsApp link chooses WhatsApp'
);

select throws_ok (
  $$update public.profiles set whatsapp_url = null
    where id = '00000000-0000-4000-8000-0000000000a1'$$,
  '23514',
  null,
  'and cannot take the link away while her athletes are sent to it'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select contact_channel from public.profiles where id = '00000000-0000-4000-8000-0000000000a1'),
  'whatsapp',
  'a client reads her coach''s channel'
);

select throws_ok (
  $$update public.profiles set contact_channel = 'whatsapp'
    where id = '00000000-0000-4000-8000-0000000000c1'$$,
  '23514',
  null,
  'a client cannot be anyone''s WhatsApp'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select contact_channel from public.profiles where id = '00000000-0000-4000-8000-0000000000a2'),
  'messages',
  'a coach who has not chosen is on messages, even with a link set'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select lives_ok (
  $$update public.profiles set contact_channel = 'messages', whatsapp_url = null
    where id = '00000000-0000-4000-8000-0000000000a1'$$,
  'back on messages, the link can go'
);

reset role;

-- Training zones set in Vela (5 December 2026) -----------------------------------
-- Her coach's to set, within what a person can have; hers to read, not to change.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select lives_ok (
  $$update public.clients
    set threshold_hr = 170, max_hr = 190, threshold_pace_s_per_km = 270
    where id = '00000000-0000-4000-8000-0000000000f1'$$,
  'a coach sets her athlete''s training zones'
);

select throws_ok (
  $$update public.clients set threshold_pace_s_per_km = 30
    where id = '00000000-0000-4000-8000-0000000000f1'$$,
  '23514',
  null,
  'a threshold pace no one can run is refused'
);

select throws_ok (
  $$update public.clients set max_hr = 160
    where id = '00000000-0000-4000-8000-0000000000f1'$$,
  '23514',
  null,
  'and so is a maximum below her threshold'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select results_eq (
  $$with u as (
      update public.clients set threshold_hr = 150
      where id = '00000000-0000-4000-8000-0000000000f1'
      returning 1
    ) select count(*) from u$$,
  $$values (0::bigint)$$,
  'another coach cannot set them'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  (select array[threshold_hr, max_hr, threshold_pace_s_per_km]::int[] from public.clients
   where id = '00000000-0000-4000-8000-0000000000f1'),
  array[170, 190, 270],
  'the athlete reads her own zones, for her watch'
);

select results_eq (
  $$with u as (
      update public.clients set threshold_hr = 150
      where id = '00000000-0000-4000-8000-0000000000f1'
      returning 1
    ) select count(*) from u$$,
  $$values (0::bigint)$$,
  'but cannot change them'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  (select count(*) from public.clients where threshold_hr is not null),
  0::bigint,
  'nor can another athlete read them'
);

reset role;

-- The data export, complete (5 December 2026) -------------------------------------
-- Everything about her, the flags she can't otherwise read included; nothing of anyone
-- else's; no keys; and only for someone signed in.
select set_config('test.f1_flags', (select count(*)::text from public.coach_flags where client_id = '00000000-0000-4000-8000-0000000000f1'), true);
select set_config('test.f1_metrics', (select count(*)::text from public.metrics where client_id = '00000000-0000-4000-8000-0000000000f1'), true);
select set_config('test.f1_messages', (select count(*)::text from public.messages where client_id = '00000000-0000-4000-8000-0000000000f1'), true);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';

select is (
  public.export_my_data () #>> '{profile,id}',
  '00000000-0000-4000-8000-0000000000c1',
  'the export has her own profile, not her coach''s'
);

select is (
  public.export_my_data () #>> '{client,id}',
  '00000000-0000-4000-8000-0000000000f1',
  'and her own record'
);

select ok (
  jsonb_array_length(public.export_my_data () -> 'coachFlags') > 0,
  'it has the flags her answers raised'
);

select is (
  jsonb_array_length(public.export_my_data () -> 'coachFlags')::text,
  current_setting('test.f1_flags'),
  'all of them, though she cannot read them otherwise'
);

select is (
  jsonb_array_length(public.export_my_data () -> 'measurements')::text,
  current_setting('test.f1_metrics'),
  'every measurement'
);

select is (
  jsonb_array_length(public.export_my_data () -> 'messages')::text,
  current_setting('test.f1_messages'),
  'every message'
);

select is (
  public.export_my_data () #>> '{strava,athlete_id}',
  '1001',
  'her Strava link'
);

select ok (
  public.export_my_data ()::text not like '%refresh_token%'
    and public.export_my_data ()::text not like '%access_token%'
    and public.export_my_data ()::text not like '%"token"%',
  'but not the keys to Strava or her calendar feed'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select is (
  public.export_my_data () #>> '{client,id}',
  '00000000-0000-4000-8000-0000000000f2',
  'another athlete''s export is her own'
);

select ok (
  public.export_my_data ()::text not like '%00000000-0000-4000-8000-0000000000f1%',
  'with nothing of the first athlete''s in it'
);

reset role;
set local role anon;

select throws_ok (
  'select public.export_my_data ()',
  '42501',
  null,
  'and nobody signed out can call it'
);

reset role;

-- A coach's copy of one athlete's data (5 December 2026) --------------------------
-- The same document she gets, for her own coach only, each download recorded; and the
-- function that builds it takes any id, so nobody reaches it directly.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c1';
select set_config('test.her_export', (public.export_my_data () - 'auditLog')::text, true);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a1';

select is (
  public.export_client_data ('00000000-0000-4000-8000-0000000000f1') #>> '{client,id}',
  '00000000-0000-4000-8000-0000000000f1',
  'her coach downloads her data'
);

select is (
  (public.export_client_data ('00000000-0000-4000-8000-0000000000f1') - 'auditLog')::text,
  current_setting('test.her_export'),
  'the same document she gets from the app'
);

select ok (
  public.export_client_data ('00000000-0000-4000-8000-0000000000f1') -> 'auditLog' @> '[{"action": "client.exported"}]',
  'and the download is in her audit log'
);

select throws_ok (
  $$select public.client_data_export ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1')$$,
  '42501',
  null,
  'nobody calls the builder directly, her coach included'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000a2';

select throws_ok (
  $$select public.export_client_data ('00000000-0000-4000-8000-0000000000f1')$$,
  '42501',
  null,
  'another coach cannot download her data'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-0000000000c2';

select throws_ok (
  $$select public.export_client_data ('00000000-0000-4000-8000-0000000000f1')$$,
  '42501',
  null,
  'nor can another athlete'
);

reset role;
set local role anon;

select throws_ok (
  $$select public.export_client_data ('00000000-0000-4000-8000-0000000000f1')$$,
  '42501',
  null,
  'nor anyone signed out'
);

reset role;

select * from finish ();

rollback;
