import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { recordConsent, signOut } from '@vela/api';
import { PRIVACY_POLICY_VERSION, changesSince, policyDate, type SignUpConsent } from '@vela/shared';
import { Body, Button, Card, Display, Screen } from '@/components/kit';
import { YourDataCard } from '@/components/yourData';
import { useTheme } from '@/theme';
import { supabase } from '@/lib/supabase';
import { PORTAL_URL } from '@/lib/integrations';
import { clearWatchForSignOut } from '@/lib/appleWatch';
import { useCoachName, useSession } from '@/lib/session';

/** The privacy policy in full: the portal's public page, which says the same version. */
const PRIVACY_URL = `${PORTAL_URL}/privacy`;

const ITEMS: { type: SignUpConsent; title: string; body: string; required: boolean }[] = [
  {
    type: 'health_data_processing',
    title: 'Processing my health data',
    body: 'I agree that Vela may store what I record (training, check-ins, pain and symptom answers, body measurements, Apple Health readings, and my food log if my coach turns it on) and share it with my coach so they can adjust my training.',
    required: true,
  },
  {
    type: 'privacy',
    title: 'Privacy policy',
    body: 'I have read how my data is stored, how long it is kept, and how to export or delete it at any time.',
    required: true,
  },
  {
    type: 'tos',
    title: 'Terms of use',
    body: 'I understand Vela supports my training and is not a medical device, and does not provide diagnosis.',
    required: true,
  },
];

/**
 * Explicit consent capture. Health data is GDPR Article 9 special-category data, so
 * this cannot be a pre-ticked box buried in onboarding: each item is opted into
 * separately, stored with its policy version (PRIVACY_POLICY_VERSION), and revocable later
 * from Profile.
 *
 * The same screen asks again when the policy changes. Her consent to an older version
 * doesn't cover the new one (consentState in packages/shared/src/privacy.ts), so the gate
 * brings her here, nothing is synced from Apple Health or sent to her watch meanwhile, and
 * the screen says what changed since she last agreed. Agreeing adds new rows; the old ones
 * stay, as the record of what she agreed to and when. Someone who would rather not agree
 * can still export her data, delete her account, or sign out from here.
 */
export default function ConsentScreen() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { refresh, consent } = useSession();
  const coach = useCoachName();
  const review = consent.state === 'outdated';
  const since = consent.state === 'outdated' ? consent.since : null;

  const [granted, setGranted] = useState<Record<SignUpConsent, boolean>>({
    health_data_processing: false,
    privacy: false,
    tos: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allRequired = ITEMS.filter((i) => i.required).every((i) => granted[i.type]);

  async function submit() {
    setSaving(true);
    setError(null);
    const types = ITEMS.filter((i) => granted[i.type]).map((i) => i.type);
    const { error: err } = await recordConsent(supabase, types, PRIVACY_POLICY_VERSION);
    if (err) {
      setError(err);
      setSaving(false);
      return;
    }
    await refresh();
    router.replace('/');
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: t.space.lg,
          paddingTop: insets.top + t.space.xl,
          paddingBottom: t.space.xxl,
          gap: t.space.lg,
        }}
      >
        <View>
          <View accessible accessibilityRole="header">
            <Display size={30}>
              {review ? 'Our privacy policy has changed' : 'Before we begin'}
            </Display>
          </View>
          <Body size={14} color={t.textSecondary} style={{ marginTop: 4 }}>
            {review
              ? `Here is what changed${since ? ` since you last agreed, on ${policyDate(since)}` : ''}. Your earlier agreement doesn’t cover it, so please read it and agree again to carry on.`
              : 'Your health data is sensitive, so we ask permission for each thing separately. You can withdraw any of these later from your profile.'}
          </Body>
        </View>

        {review && (
          <Card title="What’s new">
            <View style={{ gap: t.space.sm }}>
              {changesSince(since).map((change) => (
                <View key={change} style={{ flexDirection: 'row', gap: 8 }}>
                  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <Body size={13} color={t.textSecondary}>
                      •
                    </Body>
                  </View>
                  <Body size={13} color={t.textSecondary} style={{ flex: 1, lineHeight: 19 }}>
                    {change}
                  </Body>
                </View>
              ))}
            </View>
          </Card>
        )}

        <Pressable
          onPress={() => void Linking.openURL(PRIVACY_URL).catch(() => undefined)}
          accessibilityRole="link"
          accessibilityHint="Opens the privacy policy in your browser"
          hitSlop={8}
        >
          <Body size={14} weight="semibold" color={t.brand[700]}>
            Read the privacy policy
          </Body>
        </Pressable>

        {ITEMS.map((item) => {
          const on = granted[item.type];
          return (
            <Pressable
              key={item.type}
              onPress={() => setGranted((g) => ({ ...g, [item.type]: !g[item.type] }))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={item.title}
            >
              <Card style={on ? { borderColor: t.brand[400], borderWidth: 1.5 } : undefined}>
                <View style={{ flexDirection: 'row', gap: t.space.md }}>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      borderWidth: on ? 0 : 1.5,
                      borderColor: t.axis,
                      backgroundColor: on ? t.brand[600] : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 2,
                    }}
                  >
                    {on && <Check size={14} color="#fff" strokeWidth={3} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Body size={15} weight="semibold">
                      {item.title}
                    </Body>
                    <Body
                      size={13}
                      color={t.textSecondary}
                      style={{ marginTop: 4, lineHeight: 19 }}
                    >
                      {item.body}
                    </Body>
                  </View>
                </View>
              </Card>
            </Pressable>
          );
        })}

        {error && (
          <Body size={13} color={t.status.critical}>
            {error}
          </Body>
        )}

        <Button
          label={saving ? 'Saving…' : 'Agree and continue'}
          disabled={!allRequired || saving}
          onPress={submit}
        />

        <Body size={11} color={t.textMuted} style={{ textAlign: 'center', lineHeight: 16 }}>
          Recorded against the policy of {policyDate(PRIVACY_POLICY_VERSION)}. You can export or
          delete everything we hold about you at any time from your profile.
        </Body>

        {review && (
          <>
            <View style={{ marginTop: t.space.lg }}>
              <Body size={15} weight="semibold">
                If you’d rather not agree
              </Body>
              <Body size={13} color={t.textSecondary} style={{ marginTop: 4, lineHeight: 19 }}>
                Vela can’t keep your training going without it. You can take a copy of your data or
                delete your account here, or sign out and talk to {coach.ref}.
              </Body>
            </View>
            <YourDataCard />
            <Button
              label="Sign out"
              variant="secondary"
              onPress={async () => {
                await clearWatchForSignOut();
                await signOut(supabase);
                await refresh();
              }}
            />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
