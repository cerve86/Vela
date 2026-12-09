/**
 * The privacy policy's version, and whether an athlete's consent covers it.
 *
 * Consent is recorded against a version (consents.policy_version, one row per grant), so an
 * old grant never silently covers new processing. When the policy changes in a way she
 * should agree to again, raise PRIVACY_POLICY_VERSION and add what changed to
 * PRIVACY_CHANGES: the app then asks her to review before it carries on
 * (apps/mobile/src/app/consent.tsx), and the portal's privacy page shows the same date and
 * list (apps/web/src/app/privacy/page.tsx).
 *
 * A version is the date of the change, YYYY-MM-DD, so versions compare as strings.
 */

export const PRIVACY_POLICY_VERSION = '2026-12-05';

/** The consents asked for at sign-up, all required, and asked for again on a new version. */
export const SIGN_UP_CONSENTS = ['health_data_processing', 'privacy', 'tos'] as const;
export type SignUpConsent = (typeof SIGN_UP_CONSENTS)[number];

/**
 * What she agrees to, item by item, in her words: the Vela app's consent screen and the
 * companion's ask the same, so either one's record covers both. All three are required.
 */
export const CONSENT_ITEMS: { type: SignUpConsent; title: string; body: string }[] = [
  {
    type: 'health_data_processing',
    title: 'Processing my health data',
    body: 'I agree that Vela may store what I record (training, check-ins, pain and symptom answers, body measurements, Apple Health readings, and my food log if my coach turns it on) and share it with my coach so they can adjust my training.',
  },
  {
    type: 'privacy',
    title: 'Privacy policy',
    body: 'I have read how my data is stored, how long it is kept, and how to export or delete it at any time.',
  },
  {
    type: 'tos',
    title: 'Terms of use',
    body: 'I understand Vela supports my training and is not a medical device, and does not provide diagnosis.',
  },
];

export interface PolicyChange {
  version: string;
  /** What changed, in her words: what the review screen and the privacy page list. */
  changes: string[];
}

/** Newest first. Only versions that ask for consent again; typo fixes don't belong here. */
export const PRIVACY_CHANGES: PolicyChange[] = [
  {
    version: '2026-12-05',
    changes: [
      'Vela is for coaches of every kind now: physiotherapists, running coaches and dietitians.',
      'More is recorded: how hard each session felt and how much of it you did, your daily check-in, how your fuelling went after key sessions, and more Apple Health readings (heart rate, breathing rate, sleep, active energy and exercise minutes).',
      'Messages with your coach are kept, with any request to move a session. If your coach uses WhatsApp instead, the app opens it, and Vela neither sees nor keeps what you write there.',
      'Your coach can set your training zones (heart rate at threshold, maximum heart rate, threshold pace) for the targets on your Apple Watch.',
      'What Apple Watch, Strava and intervals.icu send and receive, and that a barcode scan sends only the barcode number to Open Food Facts.',
      'Your data export has everything held about you, and your coach can download the same copy for you.',
    ],
  },
];

/** One row of consents, as read. */
export interface ConsentRow {
  type: string;
  policy_version: string | null;
  revoked_at: string | null;
}

export type ConsentState =
  /** Never given, or withdrawn: ask as at sign-up. */
  | { state: 'none' }
  /** Given, but for an older policy: ask her to review what changed since `since`. */
  | { state: 'outdated'; since: string | null }
  | { state: 'current' };

/**
 * Where her consent stands. Health-data processing withdrawn or never given is 'none'.
 * Otherwise every sign-up consent needs a grant at the current version or later (a later
 * one comes from a newer app on another phone); short of that she is 'outdated', and
 * `since` is the oldest version she last agreed to.
 */
export function consentState(
  rows: readonly ConsentRow[] | null | undefined,
  current: string = PRIVACY_POLICY_VERSION,
): ConsentState {
  const active = (rows ?? []).filter((r) => !r.revoked_at);
  if (!active.some((r) => r.type === 'health_data_processing')) return { state: 'none' };
  const latest = SIGN_UP_CONSENTS.map((type) =>
    active
      .filter((r) => r.type === type)
      .map((r) => r.policy_version ?? '')
      .reduce<string | null>((a, b) => (a === null || b > a ? b : a), null),
  );
  if (latest.every((v) => v !== null && v >= current)) return { state: 'current' };
  const known = latest.filter((v): v is string => Boolean(v)).sort();
  return { state: 'outdated', since: known[0] ?? null };
}

/** What changed after `since`, newest first; every change when she never agreed to one. */
export function changesSince(
  since: string | null | undefined,
  changes: readonly PolicyChange[] = PRIVACY_CHANGES,
): string[] {
  return changes.filter((c) => !since || c.version > since).flatMap((c) => c.changes);
}

/** "5 December 2026", from a version. */
export function policyDate(version: string): string {
  const [y, m, d] = version.split('-').map(Number);
  if (!y || !m || !d) return version;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
