import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold } from '@expo-google-fonts/outfit';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { SessionProvider, useSession } from '@/lib/session';
import { useHealthAutoSync } from '@/lib/healthSync';
import { useAppleWatchAutoSync } from '@/lib/appleWatch';
import { onboardingDismissed } from '@/lib/onboardingLocal';
import { palette } from '@vela/shared/tokens';

SplashScreen.preventAutoHideAsync();

/**
 * Routing gate. Four states, in order:
 *   no session              → sign-in
 *   session, no consent     → consent
 *   consent to an older policy → consent, to review what changed (privacy.ts)
 *   consented, not onboarded → welcome
 *   all three               → the app
 *
 * Welcome comes after consent and never instead of it. Consent is Article 9
 * special-category permission and has to be asked separately and unbundled; an
 * introduction that collects it in passing produces a record not worth having.
 */
function Gate() {
  const { loading, session, client, hasConsent } = useSession();
  const segments = useSegments();
  const router = useRouter();

  // Keeps Apple Health current on cold start and on every return to the foreground. It
  // arms itself only once there is a consented client, so it cannot fire on the sign-in
  // or consent screens.
  useHealthAutoSync();
  // Her coming week on her Apple Watch, when she has turned it on in Profile. Same gate.
  useAppleWatchAutoSync();

  const route = segments[0] ?? '';
  const onSignIn = route === 'sign-in';
  const onConsent = route === 'consent';
  const onWelcome = route === 'welcome';
  const onAuthCallback = route === 'auth-callback';

  useEffect(() => {
    if (loading) return;

    // Likewise the deep-link callback: it arrives with no session precisely because it
    // is the thing that creates one. Redirecting to sign-in here would throw away the
    // one-time code before it could be exchanged.
    if (onAuthCallback) return;

    if (!session) {
      if (!onSignIn) router.replace('/sign-in');
      return;
    }

    // Signed in but no client row means the invite was never redeemed.
    if (!client) {
      if (!onSignIn) router.replace('/sign-in');
      return;
    }

    if (!hasConsent) {
      if (!onConsent) router.replace('/consent');
      return;
    }

    // Once, and recorded on the client row rather than on the device — a reinstall or a
    // second phone should not walk somebody through the introduction again.
    // `onboardingDismissed()` is the release valve for a stamp that would not save. Without
    // it a failed write loops: welcome finishes, the gate still sees null, and she lands
    // back on the screen she just completed.
    if (!client.onboardedAt && !onboardingDismissed()) {
      if (!onWelcome) router.replace('/welcome');
      return;
    }

    if (onSignIn || onConsent || onWelcome) router.replace('/');
  }, [
    loading,
    session,
    client,
    hasConsent,
    onSignIn,
    onConsent,
    onWelcome,
    onAuthCallback,
    router,
  ]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={palette.brand[600]} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="auth-callback" />
      <Stack.Screen name="consent" />
      <Stack.Screen name="welcome" />
      <Stack.Screen name="readiness" options={{ presentation: 'modal' }} />
      <Stack.Screen name="checkin" options={{ presentation: 'modal' }} />
      <Stack.Screen name="wellness" options={{ presentation: 'modal' }} />
      <Stack.Screen name="cycle" options={{ presentation: 'modal' }} />
      <Stack.Screen name="program" />
      <Stack.Screen name="calendar" />
      <Stack.Screen name="weekly" />
      {/* A pushed screen, not a sheet: the keyboard and a sheet fight each other. Opened
          from a session — itself a sheet — it covers the screen instead, because a screen
          pushed under a sheet opens out of sight. */}
      <Stack.Screen
        name="messages"
        options={({ route }) => ({
          presentation: (route.params as { session?: string } | undefined)?.session
            ? 'fullScreenModal'
            : 'card',
        })}
      />
      <Stack.Screen name="health" options={{ presentation: 'modal' }} />
      <Stack.Screen name="session/[id]" options={{ presentation: 'modal' }} />
      {/* The food log: pushed from Fuel or Today, under the add and scan sheets. */}
      <Stack.Screen name="food/index" />
      <Stack.Screen name="food/add" options={{ presentation: 'modal' }} />
      <Stack.Screen name="food/scan" options={{ presentation: 'modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();

  const [loaded] = useFonts({
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
