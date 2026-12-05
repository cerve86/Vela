import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { signOut } from '@vela/api';
import { Body, Button, Card, Display, Pill, Screen } from '@/components/kit';
import { VelaMark } from '@/components/brand';
import { useTheme } from '@/theme';
import { useCoach } from '@/lib/data';
import { ConnectionsCard } from '@/components/connections';
import { supabase } from '@/lib/supabase';
import { useCoachName, useSession } from '@/lib/session';
import { useReachCoach } from '@/lib/contact';
import { clearWatchForSignOut } from '@/lib/appleWatch';
import { YourDataCard } from '@/components/yourData';

/**
 * Her profile: her coach, her connections, her data (YourDataCard: export and account
 * deletion), and signing out.
 */
export default function ProfileScreen() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, client, refresh } = useSession();
  const coach = useCoach();
  const coachName = useCoachName();
  const reach = useReachCoach();

  const email = session?.user.email ?? '';
  const name =
    [client?.firstName, client?.lastName].filter(Boolean).join(' ') || email.split('@')[0] || 'You';

  const rows = [
    { label: 'Condition', value: client?.condition ?? '—' },
    { label: 'Goal', value: client?.goal ?? '—' },
    { label: 'Status', value: client?.status ?? '—' },
  ];

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: t.space.lg,
          paddingTop: insets.top + t.space.md,
          paddingBottom: t.space.xxl * 2,
          gap: t.space.md,
        }}
      >
        <Display size={30}>Profile</Display>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View
            style={{
              width: 62,
              height: 62,
              borderRadius: 31,
              backgroundColor: t.brand[100],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: t.brand[700], fontSize: 24, fontFamily: t.font.displaySemi }}>
              {name.slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: t.font.displaySemi,
                fontSize: 24,
                letterSpacing: -0.7,
                color: t.textPrimary,
              }}
            >
              {name.charAt(0).toUpperCase() + name.slice(1)}
            </Text>
            <Body size={13.5} color={t.textSecondary}>
              {client?.weeksPostpartum != null
                ? `Week ${client.weeksPostpartum} postpartum${
                    client.deliveryType && client.deliveryType !== 'not_applicable'
                      ? ` · ${client.deliveryType.replace('_', ' ')} delivery`
                      : ''
                  }`
                : email}
            </Body>
          </View>
        </View>

        {/*
          Who her coach is, and the way to reach them.
          Named rather than left as "your coach": the app asks her to send things
          to a person, and a person has a name. The database only started allowing this
          read in 20260823010000 — before that the screen could not have said it.
        */}
        <Card style={{ borderRadius: 22 }}>
          <Body size={11} weight="medium" color={t.textSecondary} style={{ letterSpacing: 0.5 }}>
            YOUR COACH
          </Body>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, marginTop: 14 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: t.brand[600],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <VelaMark size={20} mode="onBrand" />
            </View>
            <View style={{ flex: 1 }}>
              <Body size={15} weight="medium">
                {coach.loading ? '…' : (coach.data?.name ?? 'Your coach')}
              </Body>
              <Body size={12.5} color={t.textSecondary}>
                {coach.data?.practiceName ?? 'Practice details not shared yet'}
              </Body>
            </View>
          </View>
          <View style={{ marginTop: 16 }}>
            <Button label={reach.label} hint={reach.hint} onPress={() => reach.open()} />
          </View>
        </Card>

        <Card title="Your programme">
          <View style={{ gap: 10 }}>
            {rows.map((r) => (
              <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Body size={13} color={t.textSecondary}>
                  {r.label}
                </Body>
                <Body size={13} weight="medium" style={{ flex: 1, textAlign: 'right' }}>
                  {r.value}
                </Body>
              </View>
            ))}
          </View>
        </Card>

        <ConnectionsCard />

        <Card title="Your cycle">
          <Pressable
            onPress={() => router.push('/cycle')}
            accessibilityRole="button"
            accessibilityLabel="Your cycle"
          >
            <View style={{ paddingVertical: 4 }}>
              <Body size={15} weight="semibold">
                Share cycle or menopause context
              </Body>
              <Body size={12} color={t.textMuted} style={{ marginTop: 2 }}>
                Optional, with its own consent. Context for {coachName.ref}; it never changes a
                session.
              </Body>
            </View>
          </Pressable>
        </Card>

        <YourDataCard />

        <Card title="Session">
          <Pressable
            onPress={async () => {
              await clearWatchForSignOut();
              await signOut(supabase);
              await refresh();
            }}
            accessibilityRole="button"
          >
            <Body size={15} weight="semibold">
              Sign out
            </Body>
          </Pressable>
        </Card>

        <Body size={11} color={t.textMuted} style={{ textAlign: 'center', lineHeight: 16 }}>
          Vela supports your training — it is not a medical device and does not provide diagnosis.
          Always follow the guidance of your coach and your doctor.
        </Body>
      </ScrollView>
    </Screen>
  );
}
