# Vela Companion

The athletes' web companion: a mobile-first, installable PWA in plain HTML/CSS/JS that
works on any phone, **with or without the Vela app**. Four tabs: **Today** (today's
session, the daily check-in and its suggestion, the week), **Fuel**, **Strength** (her
movement profile, filming guide and exercises) and **Library** (Routes, Learn, Progress).
Plus the energy and nutrition check (`nutrition.html`) and the watch guide
(`connect.html`). Its design notes, spec and roadmap are in [`docs/`](docs/); start with
[`docs/HANDOFF.md`](docs/HANDOFF.md).

From 5 to 9 December 2026 the companion handed Today, the check-in and Progress to the Vela
app (#75), which left athletes without the app (any Android phone, or an iPhone whose
TestFlight build had expired) with nothing to do in it. They are back: the app is an
extra, linked from Today and the account menu, never the way in.

This folder is the source. The portal (`apps/web`) hosts it at
**`https://www.vela-coaching.com/companion`**: `apps/web/scripts/copy-companion.mjs` copies
the site into `apps/web/public/companion` before `dev` and `build` (docs and `.md` files are
left out). Edit here, never in `public/companion` — that copy is gitignored and overwritten.

## How it sits on Vela

The handoff's open decision (§3) is settled: **it uses the existing Vela Supabase project**,
additively.

- **One account.** An athlete is a Vela client and signs in as she does in the Vela app:
  email and password. "Email me a code instead" sends a six-digit code (Vela's own
  template), which also works when the companion is installed on the home screen, where a
  tapped link would open the browser instead. "Forgot password?" emails a reset link back to
  `/companion`, where she chooses a new password. Unknown emails are refused, never signed up.
- **Its own tables, Vela's access rules.** `supabase/migrations/20261101000000_companion.sql`
  adds `companion_profiles` (intervals.icu id, weight), `companion_readiness` (the morning
  taps), `companion_movement_profiles` (the radar), `companion_routes` and
  `companion_resources` (the coach's lists). `20261102000000_companion_ux.sql` adds the
  race (`companion_profiles.race_name`, `race_date`), the verdict she was shown
  (`companion_readiness.verdict`) and `companion_nutrition_shares` (the three results she
  chose to share, never her answers). `20261103000000_companion_round2.sql` adds the
  coach's WhatsApp link (`profiles.whatsapp_url`, coaches only, checked against the three
  WhatsApp link shapes) and `companion_session_movements(uuid[])` (the movements in her
  sessions with the library card; same ownership rule as `get_session_plans`, gated
  movements she isn't cleared for left out). Every row keys on `clients.id` or `coaches.id` and
  uses `is_the_client` / `is_coach_of`, like the rest of the schema. No existing table or
  policy changed.
- **Her day, here or in the app.** Today's session, the daily check-in (the same
  `companion_readiness` row the Vela app writes, through the app's own rules: `VelaCheckin`,
  generated from `packages/shared checkin.ts`), "I'll rest today", the week and Progress all
  work in the companion. Checking in in either place counts for both. For someone who has
  the app, Today and the account menu open it (`VELA_APP` in `core.js`: `vela://`).
- **Consent first, as in the app.** Before anything else, an athlete agrees to each item
  separately against the current privacy policy (`js/consent.js`), with the app's own
  items, version and rule (`VelaPrivacy`, generated from `packages/shared privacy.ts`),
  recorded by the same `record_consent` function. Agreeing in either place covers both; an
  older agreement brings the "what's new" review. The account menu's **Your data** exports
  everything (`export_my_data`) or deletes the account (`delete_my_account`, typed DELETE).
- **One way to reach the coach, the coach's choice.** She picks it in portal Settings
  (`profiles.contact_channel`): messages in the Vela app, or her WhatsApp
  (`profiles.whatsapp_url`). The companion follows it through the app's own rules
  (`VelaContact`, generated from `packages/shared/src/contact.ts`): WhatsApp buttons
  (`coachWhatsApp()` / `whatsAppHref(text)`, Strength's "Send on WhatsApp") only on WhatsApp,
  "Message <coach> in the Vela app" on messages. The companion writes no messages and has no
  upload. `fuel_days` was not carried over: Fuel stays on the device, as the handoff
  describes.
- **Reads what Vela already holds instead of copying it.**
  - Strength = the movements the coach marked for her in the library (priority → Focus,
    the rest → Race-ready), via `companion_my_strength()`; ungated only, matched to
    `assets/exercises/exercises.json` by `exMatch()` (tolerant of qualifiers like "(heavy)",
    never across a variant such as jumps or single leg).
  - Fuel turns a rest or easy day before a long or KEY session into a top-up day
    (`fuelTopUp()` in `fuel.js`, reading tomorrow from Vela, else intervals.icu events with
    `ahead`, through `apps/web/src/app/api/companion/intervals/route.ts`).
  - **Sessions to her watch** go the other way: when her coach turns sending on (the
    portal's Companion card, or her Claude), Vela puts her planned sessions on her
    intervals.icu calendar and keeps them in step, and intervals.icu hands the coming week
    to her Garmin, Coros or Suunto. See [`docs/MCP.md`](../../docs/MCP.md#sessions-to-the-watch).
  - **Connect your watch** (`connect.html`, `js/connect.js`) walks her through it: a free
    intervals.icu account, her watch connected to it directly, a coaching request to her
    coach, then a live check (`intervalsStatus()`, the route's `metric=status`). It works
    signed out too, so the coach can send the link first; the portal's Companion card has
    a Copy link for it. Linked from the account menu.
- **Config is served, not filled in.** `js/config.js` comes from the portal
  (`apps/web/src/app/companion/js/config.js/route.ts`) with the portal's own Supabase URL
  and anon key.

## How the code is laid out

No build step and no framework: scripts load in order with `<script>` tags and their
functions are globals.

- `index.html` is only the shell: header and account menu, sign-in (`js/signin.js`), the
  "not an athlete", consent (`js/consent.js`) and "couldn't reach Vela" screens, one empty `<section>` per tab
  (`#today`, `#fuel`, `#strength`, `#library`) and the tab bar.
- Load order: supabase-js → `js/config.js` → `js/supabaseClient.js` → `js/contact.js` →
  `js/core.js` → `js/hrv-guidance.js`, `js/checkin.js`, `js/privacy.js` → `js/data.js` and
  `js/data-*.js` → `js/auth.js` → `js/consent.js` → the four tab files →
  `js/signin.js`; the shell boots on `DOMContentLoaded`. A top-level `const` with the same
  name in two files stops the later file, so module-private names carry a prefix (`_fuel…`,
  `td…`, `lib…`).
- `js/hrv-guidance.js`, `js/checkin.js`, `js/contact.js` and `js/privacy.js` are
  GENERATED: the Vela app's own rules (`packages/shared/src/hrvGuidance.ts`, `checkin.ts`,
  `contact.ts`, `privacy.ts`), transpiled by `apps/web/scripts/copy-companion.mjs` on every
  dev and build run. Change the source, never these files.
- `js/core.js` holds the shared helpers and the shell: `esc`, local-date helpers, who she
  is (`firstName()`, `coachName()`, `coachWhatsApp()`, `coachInApp()`, `showCalories()`),
  the Vela app's links (`VELA_APP`), the exercise library (`exerciseLibrary()`, `exMatch()`),
  `STRAVA_RUN_MAPS`, `cached()` for offline copies,
  `loadInto()` for loading / empty / error states, `segmented()` (the one pick-one
  control), `announce()`, the "today changed" hook and the hash router (`#today`,
  `#library-routes`, …), so the phone's back gesture moves between tabs.
- Each tab renders itself: `js/today.js`, `fuel.js`, `strength.js`, `library.js` export
  `initToday(el)` etc., with their styles in `css/today.css`, `fuel.css`, … .

- `nutrition.html` is its own page (`js/nutrition.js`, `css/nutrition.css`), opened from
  Fuel and Today. It loads `contact.js`, `core.js`, `data.js` and `auth.js` like the shell, but core.js
  doesn't boot there. Her answers stay on the phone (`vela-nutrition-v2`); Fuel reads that
  key for "Last done". The only write is `shareNutritionResults()`, when she taps Share.
- Every Supabase call is a named async function in `js/data.js` (shared reads) or
  `js/data-<tab>.js` (Today, Fuel, Strength, Library), and throws when Vela can't be reached, so "couldn't load" and "there
  is nothing" never look the same. `styles.css` is the design system: type scale, spacing,
  three buttons, three cards, `.seg`, readiness colours.
- `service-worker.js` keeps the shell working offline (bump `CACHE` and add the file to
  `SHELL` whenever a page, stylesheet or script is added); her data's offline copy is
  `cached()` in localStorage, per user. Sign-out clears every `vela-` and `rb-` key on the
  phone (the check-in, Fuel's taps, the nutrition check), so name new per-person keys that way.
- Calories and amounts follow her coach's switches in Vela: no kcal unless
  `clients.calorie_tracking` is on, and no amounts at all, grams included, when
  `clients.restrictive_pattern` is set (`showCalories()`, `showAmounts()`).

## Voice

The app speaks as Vela and names the coach by her first name (`coachName()`, "your coach"
until it is known). "I" appears only in text the coach writes herself (routes, Learn
tiles, focus notes). Never promise something the app doesn't do: no "your coach confirms",
"we'll move it" or "stays between you and your coach" unless a real button or screen is
behind it. Plain, warm and short, British spelling, no jargon ("second half of your
cycle", not "luteal"; "side hips", not "lateral hip"). The greeting keeps one Italian
touch as a signature: "Buongiorno, Marta", marked `lang="it"`.

## Coach content

The race, her intervals.icu link and what she shares are on the athlete's page in the
portal (`/clients/<id>`, the Companion card): the coach sets the race name and date and
links her intervals.icu there, and sees the companion
check-ins (her four answers and the verdict she was shown) and any nutrition check she
shared. A shared energy flag also shows on the clients list for four weeks. The rest still
goes in through the Supabase table editor:

| What              | Table                                                            | Notes                                                                                                                                                                                                                                                                                                   |
| ----------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Race              | `companion_profiles.race_name`, `race_date`                      | set in the portal; the Vela app's Progress draws the 21.1 km line for a half                                                                                                                                                                                                                            |
| Movement profile  | `companion_movement_profiles`                                    | `scores` (0–5) for feet and ankles, side hips, twisting, glutes and back of the legs, core and pelvic floor, upper body. Keys are matched by their words, so `Foot & ankle`, `Lateral hip`, `Side hips`, `Trunk / pelvic floor` and `Trunk & pelvic floor` all work; `focus` is the line above the bars |
| How she's reached | `profiles.contact_channel`, `whatsapp_url` (the coach's own row) | set in portal Settings → How athletes reach you: messages in the Vela app, or WhatsApp with a wa.me link, a group invite or her number                                                                                                                                                                  |
| Routes            | `companion_routes`                                               | `coach_id` = the coach's user id; links must be `https://`. A route with neither `map_url` nor `strava_url` links to Strava's run-map explorer, and the section always offers it                                                                                                                        |
| Learn tiles       | `companion_resources`                                            | same; `audience` is `client` or `public`                                                                                                                                                                                                                                                                |
| intervals.icu     | `companion_profiles.intervals_icu_id`                            | set in the portal: the Companion card lists the coach's intervals.icu athletes (the email match first) and checks each link live, saying what is and isn't arriving                                                                                                                                     |

To use intervals.icu, set `INTERVALS_API_KEY` (the coach's key) in the Vercel project.
Until then everything runs on Vela's data, and the Companion card says how to switch it
on. Locally, `INTERVALS_API_BASE` can point at a stand-in for intervals.icu's API (see
`apps/web/src/lib/intervals.ts`).

## Running it locally

`npm run dev:web` from the repo root, then open http://localhost:4310/companion.
