import { Redirect, Slot, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/features/blocks/builtins';
import '@/extensions';
import { AppShell } from '@/features/shell/AppShell';
import { ShellProvider } from '@/features/shell/ShellProvider';
import { useAuthStatus } from '@/state/hooks';
import { SpireProvider } from '@/state/SpireProvider';
import { colors } from '@/theme/tokens';
import { useAppFonts } from '@/theme/useAppFonts';
// Relative on purpose: Metro skips platform extensions (.web.ts) for `@/` alias imports.
import '../theme/webGlobalStyles';

SplashScreen.preventAutoHideAsync();

const LOGIN_ROUTE = '/login';

/**
 * Route guard. Signed-out visitors are sent to /login, signed-in users leave it, and the shell
 * (sidebar, audit pane) only exists for signed-in users. The Slot stays mounted so the navigator is always ready.
 */
const AuthGate = () => {
  const status = useAuthStatus();
  const pathname = usePathname();
  const onLogin = pathname === LOGIN_ROUTE;

  const redirect =
    status === 'anonymous' && !onLogin ? LOGIN_ROUTE : status === 'authenticated' && onLogin ? '/' : null;

  return (
    <>
      <AppShell chrome={status === 'authenticated' && !onLogin}>
        <Slot />
      </AppShell>
      {status === 'loading' ? <View style={styles.loading} pointerEvents="none" /> : null}
      {redirect ? <Redirect href={redirect} /> : null}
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
