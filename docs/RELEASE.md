# Releasing

## iOS — TestFlight

The build runs on EAS. `eas.json` carries the Supabase URL and anon key for the
`preview` and `production` profiles; both are public values and belong in version
control. The service role key never appears in a build.

`scripts/check-release-env.mjs` runs as EAS's `eas-build-pre-install` hook and refuses a
`preview` or `production` build whose Supabase URL is a loopback address, or whose anon
key is the well-known local development one. A release built against a laptop compiles
and installs perfectly and then fails every request, which surfaces days later as "the
app is broken" — this turns that into a thirty-second build failure instead.

### One-time setup

The three values in `submit.production.ios` come from Apple and have to be filled in
before `eas submit` will run:

| Field         | Where to find it                                                   |
| ------------- | ------------------------------------------------------------------ |
| `appleId`     | The Apple ID email on the developer account                        |
| `appleTeamId` | developer.apple.com → Membership → Team ID (10 characters)         |
| `ascAppId`    | App Store Connect → the app → App Information → Apple ID (numeric) |

The bundle identifier is `io.velas.app` and needs the **HealthKit** capability enabled on
it at developer.apple.com → Identifiers.

Authenticate EAS to Apple with an **App Store Connect API key** (Users and Access →
Integrations → App Store Connect API, App Manager role) rather than an Apple ID and
password. It avoids interactive 2FA on every build and keeps the credential out of
anyone's shell history.

### Build and submit

```
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production
```

Internal TestFlight testers need no review. External testers require Beta App Review,
which takes roughly 24–48 hours and needs the privacy policy URL — served at `/privacy`
on the portal — plus the HealthKit usage description already in `app.json`.

## Web — the coach portal

Vercel, root directory `apps/web`. Three environment variables:

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_SITE_URL
```

`SUPABASE_SERVICE_ROLE_KEY` bypasses row level security. It is set in Vercel's dashboard
directly and never committed. `NEXT_PUBLIC_SITE_URL` is the deployed origin and is what
auth redirects are built from.

After the first deploy, add the deployed origin to `auth.additional_redirect_urls` in
`supabase/config.toml` and run `npx supabase config push`, or magic links will keep
redirecting to localhost.

## Database

```
npx supabase db push        # migrations
npx supabase config push    # auth settings and email templates
```

Email template customisation requires custom SMTP — Supabase refuses it on the free tier
with the default email provider, and the invitation email needs a token-hash link and a
`{{ .Token }}` code that the stock template does not contain. Change templates in the
dashboard: `config push` overwrites the auth settings wholesale, and has reverted the SMTP
setup before. This is configured: Resend, via
`auth.email.smtp` in `supabase/config.toml`, with the key read from `RESEND_API_KEY` rather
than committed. Rotating that key means updating it in the Supabase dashboard as well.

Both `db push` and `config push` act on the **hosted** project. Check
`npx supabase migration list --linked` before shipping a build: a binary that writes a
metric type the hosted enum does not have installs perfectly and then fails every import.

## Adding a coach

Coaches are provisioned, not signed up: the sign-in trigger makes every new user a client
and promotion is deliberate. `scripts/provision-coach.mjs` creates the confirmed account,
promotes the profile and creates the practice, without sending any email; she then signs
in at the portal with the usual emailed code. Idempotent.

```bash
SUPABASE_URL=https://eainnbmlzbhfftcpushs.supabase.co SUPABASE_SERVICE_ROLE_KEY=… \
COACH_EMAIL=her@practice.com FIRST_NAME=Her LAST_NAME=Name PRACTICE_NAME='Her Practice' \
SEED_ALLOW_REMOTE=1 node scripts/provision-coach.mjs
```

The service-role key is under Project Settings → API in the Supabase dashboard and must
never be committed.

## Giving a tester a password

Clients have no password by design; `scripts/set-password.mjs` puts one on an existing
account for a tester (or App Review) without creating anything or printing it:

```bash
SUPABASE_URL=https://eainnbmlzbhfftcpushs.supabase.co SUPABASE_SERVICE_ROLE_KEY=… \
EMAIL=tester@example.com PASSWORD='at least twelve characters' \
SEED_ALLOW_REMOTE=1 node scripts/set-password.mjs
```

## How a client gets in

One email, no codes. The coach invites; the client gets an email whose link opens
`/welcome` on the portal, where she chooses a password (and the pending invitation is
accepted); she then signs in to the app with email and password. "Forgot your password?"
in the app sends a link to the same page.

Two things in the Supabase dashboard make this work and must stay true:

- **Authentication → URL Configuration → Redirect URLs** must include
  `https://www.vela-coaching.com/welcome` (the invitation and reset emails redirect there).
- **Authentication → Email Templates**: "Invite user" and "Reset password" are the two
  templates clients receive. "Invite user" is `supabase/templates/invite.html`, pasted into
  the dashboard (not pushed: see below): a button to `/welcome` carrying a token hash, then
  "sign in to the app", with the six-digit code underneath for `/welcome`'s code form.
  "Reset password" works with its default link (`{{ .ConfirmationURL }}`). The "Magic
  Link" template is only used by coaches and the companion.

### Email templates (Supabase → Authentication → Email Templates)

The templates were written for the six-digit-code era and show `{{ .Token }}`. Replace
the two that clients receive with links to the welcome page. The `token_hash` form is
deliberate: it does not depend on the Redirect URLs allow list.

**Invite user** — subject `You're invited to Vela`:

```html
<h2>Your physiotherapist has invited you to Vela</h2>
<p>Choose a password and you're in. The link works once and for an hour.</p>
<p><a href="{{ .SiteURL }}/welcome?token_hash={{ .TokenHash }}&type=invite">Set my password</a></p>
<p>
  If the link does not open, go to {{ .SiteURL }}/welcome and enter this code:
  <strong>{{ .Token }}</strong>
</p>
```

**Reset password** — subject `Choose a new Vela password`:

```html
<h2>Choose a new password</h2>
<p>Someone (probably you) asked for a new Vela password. The link works once and for an hour.</p>
<p>
  <a href="{{ .SiteURL }}/welcome?token_hash={{ .TokenHash }}&type=recovery">Choose my password</a>
</p>
<p>
  If the link does not open, go to {{ .SiteURL }}/welcome and enter this code:
  <strong>{{ .Token }}</strong>
</p>
<p>If you did not ask for this, ignore it; nothing changes.</p>
```

Leave **Magic Link** as it is — coaches sign in to the portal with it.
