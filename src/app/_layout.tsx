import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/features/blocks/builtins';
import '@/extensions';
import { ConnectionError } from '@/features/auth/ConnectionError';
import { AppShell } from '@/features/shell/AppShell';
import { ShellProvider } from '@/features/shell/ShellProvider';
import { useAuthStatus } from '@/state/hooks';
import { SpireProvider } from '@/state/SpireProvider';
import { colors } from '@/theme/tokens';
import { useAppFonts } from '@/theme/useAppFonts';
// Relative on purpose: Metro skips platform extensions (.web.ts) for `@/` alias imports.
import '../theme/webGlobalStyles';

SplashScreen.preventAutoHideAsync();

/**
 * There is no sign-in screen: the app opens a session by itself. While that happens the screen is blank, and if the
 * server cannot be reached a Retry state covers the app. The Slot stays mounted so the navigator is always ready.
 */
const AuthGate = () => {
  const status = useAuthStatus();

  return (
    <>
      <AppShell chrome={status === 'authenticated'}>
        <Slot />
      </AppShell>
      {status === 'loading' ? <View style={styles.loading} pointerEvents="none" /> : null}
      {status === 'anonymous' ? <ConnectionError /> : null}
    </>
  );
};

const RootLayout = () => {
  const fontsReady = useAppFonts();

  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync();
  }, [fontsReady]);

  if (!fontsReady) return null;

  return (
    <SafeAreaProvider>
      <SpireProvider>
        <ShellProvider>
          <AuthGate />
        </ShellProvider>
      </SpireProvider>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
};

export default RootLayout;

const styles = StyleSheet.create({
  loading: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
});
