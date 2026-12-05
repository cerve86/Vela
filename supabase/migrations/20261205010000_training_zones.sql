-- Training zones set in Vela (5 December 2026).
--
-- The heart-rate and pace targets Vela puts on an athlete's Apple Watch ("Z2 HR", "Z3 Pace",
-- "90% LTHR") need her zones, and until now they came only from intervals.icu: an athlete
-- without an account there got the watch's own zones and no relative targets at all.
--
-- Her coach now sets three numbers on her page in the portal, and Vela draws her zones from
-- them (packages/shared/src/appleWorkout.ts, zonesFromVela): Joe Friel's seven running
-- zones, the ones intervals.icu's are based on. When any of the three is set, her runs use
-- these; intervals.icu stays the source for anyone whose coach hasn't set them, and for
-- rides.
--
-- Additive: three nullable columns, empty for everyone until a coach fills them in.

alter table public.clients
add column threshold_hr smallint check (threshold_hr between 100 and 220),
add column max_hr smallint check (max_hr between 120 and 230),
add column threshold_pace_s_per_km smallint
  check (threshold_pace_s_per_km between 143 and 667);

-- Threshold sits below the maximum, or the top zone would run backwards.
alter table public.clients
add constraint clients_max_hr_above_threshold
  check (max_hr is null or threshold_hr is null or max_hr > threshold_hr);

comment on column public.clients.threshold_hr is 'Heart rate at threshold (LTHR), bpm, set by her coach in the portal. Her heart-rate zones are drawn from it (Friel''s seven running zones) for the targets on her watch.';
comment on column public.clients.max_hr is 'Her maximum heart rate, bpm, set by her coach. The top of her highest zone, and what "% HR" targets are a percent of.';
comment on column public.clients.threshold_pace_s_per_km is 'Threshold pace, seconds per km (143 = 2:23/km to 667 = 11:07/km), set by her coach. Her pace zones are drawn from it for the targets on her watch.';

-- Written by her coach under clients_coach_write, read by her under clients_own_select:
-- the same as every other column on her row, so no new policy or grant.
