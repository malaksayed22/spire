import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuthStatus, useSessionInfo } from '@/state/hooks';
import { colors, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import { titleWithApp, usePageTitle } from './usePageTitle';

/** Routes every signed-in user may open, whatever their menu says. */
const ALWAYS_ALLOWED: readonly string[] = ['/'];

/** True when `route` is in the signed-in role's server-provided menu. */
export const useRouteAllowed = (route: string): boolean => {
  const session = useSessionInfo();
  if (ALWAYS_ALLOWED.includes(route)) return true;
  return session?.menu.some((item) => item.route === route) ?? false;
};

export const Forbidden = () => {
  usePageTitle(titleWithApp('Access denied'));
  return (
    <View style={styles.root}>
      <Icon name="lock" size={28} />
      <AppText variant="title" accessibilityRole="header">
        403 · Not available for your role
      </AppText>
      <AppText tone="muted" style={styles.text}>
        This page is not part of the menu for your role, so its data was not requested. If you think that is a mistake, ask an administrator.
      </AppText>
      <Link href="/" accessibilityRole="link" style={styles.link}>
        <AppText variant="label">Back to the Playground</AppText>
      </Link>
    </View>
  );
};

type RouteGateProps = { route: string; children: ReactNode };

/**
 * Wrap a role-gated page: it renders for roles whose menu includes `route`, and a 403 screen for everyone else.
 * While the stored session is still being restored (deep link, reload) nothing is decided: the menu is not known yet,
 * so neither the page nor the 403 flashes. Children mount only once allowed, so a forbidden page never requests its data.
 */
export const RouteGate = ({ route, children }: RouteGateProps) => {
  const status = useAuthStatus();
  const allowed = useRouteAllowed(route);
  if (status !== 'authenticated') return <View style={styles.pending} />;
  return allowed ? <>{children}</> : <Forbidden />;
};

const styles = StyleSheet.create({
  pending: { flex: 1, backgroundColor: colors.background },
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl, backgroundColor: colors.background },
  text: { textAlign: 'center', maxWidth: 420 },
  link: { minHeight: 44, justifyContent: 'center' },
});
