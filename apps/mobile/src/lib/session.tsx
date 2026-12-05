import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { acceptMyInvite } from '@vela/api';
import {
  IN_APP,
  coachContact,
  consentState,
  type CoachContact,
  type ConsentState,
} from '@vela/shared';
import { supabase } from './supabase';

export interface ClientRecord {
  id: string;
  email: string;
  /** What her physiotherapist calls her. Null until the invite carried a name. */
  firstName: string | null;
  lastName: string | null;
  condition: string | null;
  goal: string | null;
  status: string;
  /** Null when not postpartum; the app hides the return-to-running pathway then. */
  weeksPostpartum: number | null;
  deliveryType: string;
  breastfeeding: boolean;
  /** Null until the welcome flow has been finished. Gates onboarding, once. */
  onboardedAt: string | null;
  /** Her physio's pelvic-floor gate: when on, the question is asked before each session. */
  pfGate: boolean;
  /** No amounts on her fuelling cards, and no food log. */
  restrictivePattern: boolean;
  /**
   * The coach's food-log switch (clients.calorie_tracking): the food log, the scanner and
   * the kcal totals. Fuel for training shows either way. Read it through hasFoodLog, which
   * also keeps it off for a client flagged for restrictive patterns.
   */
  calorieTracking: boolean;
  /**
   * Her coach's first name, as the coach set it in the portal: "Send to Francesca". Null
   * when it can't be read, and the app says "your coach" then (useCoachName).
   */
  coachFirstName: string | null;
  /**
   * How she reaches her coach: the thread in the app, or the coach's WhatsApp. The coach
   * picks one in portal Settings, and every "message your coach" button follows it
   * (useCoachContact).
   */
  coachContact: CoachContact;
}

interface SessionState {
  loading: boolean;
  session: Session | null;
  /** The client row linked to this account. Null until an invite has been accepted. */
  client: ClientRecord | null;
  /**
   * Her consents cover the current privacy policy (PRIVACY_POLICY_VERSION): given, not
   * withdrawn, and not for an older version. Gates the main app, Apple Health and the watch.
   */
  hasConsent: boolean;
  /** Where her consent stands: never given, given for an older policy, or current. */
  consent: ConsentState;
  /** Why the last attempt to finish a pending invitation failed, if it did. Shown, never hidden. */
  acceptError: string | null;
  /**
   * Reloads the session and returns what it found.
   *
   * The return value matters: signing in successfully is not the same as getting in, and a
   * caller that awaits this needs to know which happened without waiting for a re-render.
   */
  refresh: () => Promise<{
    session: Session | null;
    client: ClientRecord | null;
    acceptError: string | null;
  }>;
}

const Ctx = createContext<SessionState>({
  loading: true,
  session: null,
  client: null,
  hasConsent: false,
  consent: { state: 'none' },
  acceptError: null,
  refresh: async () => ({ session: null, client: null, acceptError: null }),
});

type ClientRow = {
  id: string;
  coach_id: string;
  email: string;
  first_name_hint: string | null;
  last_name_hint: string | null;
  condition: string | null;
  goal: string | null;
  status: string;
  weeks_postpartum: number | null;
  delivery_type: string;
  breastfeeding: boolean;
  onboarded_at: string | null;
  pf_gate: boolean | null;
  restrictive_pattern: boolean | null;
  calorie_tracking: boolean | null;
};

// No .eq('profile_id', …) here on purpose: RLS already restricts this to the caller's
// own row, and relying on the policy rather than a client-side filter is what makes a
// bug here harmless.
async function fetchClientRow(): Promise<ClientRow | null> {
  const { data } = await supabase
    .from('clients')
    .select(
      'id, coach_id, email, first_name_hint, last_name_hint, condition, goal, status, weeks_postpartum, delivery_type, breastfeeding, onboarded_at, pf_gate, restrictive_pattern, calorie_tracking',
    )
    .maybeSingle();
  return data ?? null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [consent, setConsent] = useState<ConsentState>({ state: 'none' });
  const hasConsent = consent.state === 'current';
  const [acceptError, setAcceptErrorState] = useState<string | null>(null);
  // Mirrored outside React state so `refresh()` can return what this very load found.
  let lastAcceptError: string | null = acceptError;
  const setAcceptError = (v: string | null) => {
    lastAcceptError = v;
    setAcceptErrorState(v);
  };

  async function load(current: Session | null): Promise<ClientRecord | null> {
    setSession(current);

    if (!current) {
      setClient(null);
      setConsent({ state: 'none' });
      setAcceptError(null);
      setLoading(false);
      return null;
    }

    let row = await fetchClientRow();

    /**
     * Signed in, but no client row: finish the invitation here rather than bouncing.
     *
     * Only the invite screen used to call accept_my_invite. The link in the invitation
     * email and the sign-in screen's code both verify the address just as well, and
     * Supabase confirms the account either way — leaving a verified user whose client
     * row was never linked. The gate then sent her back to sign-in, and the portal
     * refused the coach a re-invite because the account "already exists". Nobody could
     * get out. Accepting on every door closes that: the function only succeeds when a
     * pending invitation matches this verified email, so a coach signing into the
     * client app by mistake simply gets its "no pending invitation" and stays where
     * she was. One attempt per load; a failure here is not an error to show.
     */
    if (!row) {
      const { clientId, error } = await acceptMyInvite(supabase);
      if (clientId) row = await fetchClientRow();
      // "No pending invitation" is the ordinary answer for a coach in the client app;
      // anything else is a reason the person needs to hear.
      setAcceptError(error && !/no pending invitation/i.test(error) ? error : null);
    } else {
      setAcceptError(null);
    }

    // Her coach's name, read by the coach's id under profiles_client_reads_own_coach.
    // Alongside the consent check, so the gate waits on one round trip, not two.
    const [coach, consents] = row
      ? await Promise.all([
          readCoach(row.coach_id),
          // Every grant still standing, with its version: one row per grant, so a review
          // adds rows rather than changing old ones.
          supabase
            .from('consents')
            .select('type, policy_version, revoked_at')
            .is('revoked_at', null),
        ])
      : [null, null];

    const record: ClientRecord | null = row
      ? {
          id: row.id,
          email: row.email,
          firstName: row.first_name_hint?.trim() || null,
          lastName: row.last_name_hint?.trim() || null,
          condition: row.condition,
          goal: row.goal,
          status: row.status,
          weeksPostpartum: row.weeks_postpartum,
          deliveryType: row.delivery_type,
          breastfeeding: row.breastfeeding,
          onboardedAt: row.onboarded_at,
          pfGate: row.pf_gate ?? false,
          restrictivePattern: row.restrictive_pattern ?? false,
          calorieTracking: row.calorie_tracking ?? false,
          coachFirstName: coach?.first_name?.trim() || null,
          coachContact: coach ? coachContact(coach.contact_channel, coach.whatsapp_url) : IN_APP,
        }
      : null;

    setClient(record);
    setConsent(consentState(consents?.data));

    setLoading(false);
    return record;
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      load(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value = useMemo<SessionState>(
    () => ({
      loading,
      session,
      client,
      hasConsent,
      consent,
      acceptError,
      refresh: async () => {
        const { data } = await supabase.auth.getSession();
        const next = await load(data.session);
        return { session: data.session, client: next, acceptError: lastAcceptError };
      },
    }),
    [loading, session, client, hasConsent, consent, acceptError],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  return useContext(Ctx);
}

/**
 * Her coach's row: name, channel and WhatsApp link. A Vela whose database is a release
 * behind (no contact_channel yet) still gives the name; the channel then reads as the
 * migration will set it (coachContact).
 */
async function readCoach(coachId: string): Promise<{
  first_name: string | null;
  contact_channel?: string | null;
  whatsapp_url?: string | null;
} | null> {
  const full = await supabase
    .from('profiles')
    .select('first_name, contact_channel, whatsapp_url')
    .eq('id', coachId)
    .maybeSingle();
  if (!full.error) return full.data;
  const name = await supabase.from('profiles').select('first_name').eq('id', coachId).maybeSingle();
  return name.data;
}

/** How she reaches her coach, as the coach chose in the portal. */
export function useCoachContact(): CoachContact {
  const { client } = useSession();
  return client?.coachContact ?? IN_APP;
}

/**
 * Whether she keeps a food log: her coach turned it on, and she is not flagged for
 * restrictive patterns (for whom it stays off whatever is set). Off, the app says nothing
 * about what she ate: Fuel is about fuelling for training, and that shows for everyone.
 */
export function hasFoodLog(client: ClientRecord | null): boolean {
  return client?.calorieTracking === true && client.restrictivePattern !== true;
}

/**
 * How the app names her coach: by first name when the coach has set one, otherwise "your
 * coach". Never "your physio": the person behind the plan may be a physiotherapist, a
 * running coach or a dietitian, and the app doesn't know which.
 */
export function useCoachName(): CoachName {
  const { client } = useSession();
  return coachName(client?.coachFirstName ?? null);
}

export interface CoachName {
  /** The first name, or null when the app doesn't have one. */
  name: string | null;
  /** Mid-sentence: "Send to Francesca", "Send to your coach". */
  ref: string;
  /** At the start of a sentence: "Francesca sees…", "Your coach sees…". */
  Ref: string;
  /** "Francesca’s", "your coach’s". */
  poss: string;
  /** "Francesca’s", "Your coach’s". */
  Poss: string;
}

export function coachName(first: string | null): CoachName {
  return {
    name: first,
    ref: first ?? 'your coach',
    Ref: first ?? 'Your coach',
    poss: first ? `${first}’s` : 'your coach’s',
    Poss: first ? `${first}’s` : 'Your coach’s',
  };
}
