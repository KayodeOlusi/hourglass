import {
  HankenGrotesk_300Light,
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
  HankenGrotesk_600SemiBold,
  HankenGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/hanken-grotesk';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { startReminders } from '@/reminders';
import { useSession } from '@/store/session';
import { startSync } from '@/sync';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 400, fade: true });

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    HankenGrotesk_300Light,
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
  });
  const session = useSession((state) => state.status);
  const ready = (fontsLoaded || !!fontError) && session !== 'loading';
  const signedIn = session === 'signed-in';
  const userId = useSession((state) => state.user?.id);

  useEffect(() => {
    useSession.getState().hydrate();
  }, []);

  // Offline-first: keep the local database in sync with the server while signed in.
  useEffect(() => {
    if (signedIn && userId) return startSync(userId);
  }, [signedIn, userId]);

  // Local reminders, scheduled from the local events (they fire offline).
  useEffect(() => {
    if (signedIn) return startReminders();
  }, [signedIn]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.navy,
      background: colors.bg,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="event/[id]" />
          <Stack.Screen name="event/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="note/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="note/pick" options={{ presentation: 'modal' }} />
          {/* Draws its own bottom sheet (components/global/bottom-sheet) over the current screen. */}
          <Stack.Screen
            name="ai"
            options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }}
          />
          <Stack.Screen name="upcoming" />
          <Stack.Screen name="account/edit" />
          <Stack.Screen name="account/privacy" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
