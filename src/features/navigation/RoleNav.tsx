import { usePathname, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MenuItem } from '@/contract/api';
import { useSessionInfo } from '@/state/hooks';
import { HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon, resolveIconName } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';
import { surfaceColor } from '@/features/chrome/surface';
import { useDomAttributes } from '@/features/chrome/useDomAttributes';

type RoleNavProps = { onNavigate?: () => void };

type NavItemProps = {
  link: MenuItem;
  active: boolean;
  onPress: () => void;
};

const NavItem = ({ link, active, onPress }: NavItemProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const domRef = useDomAttributes({ 'aria-current': active ? 'page' : undefined });
  return (
    <Pressable
      ref={domRef}
      role="link"
      accessibilityLabel={link.label}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        styles.item,
        { backgroundColor: surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }, active) },
        ringStyle,
      ]}
    >
      <Icon name={resolveIconName(link.icon)} color={active ? 'text' : 'textMuted'} />
      <AppText variant="label" tone={active ? 'default' : 'muted'} numberOfLines={1}>
        {link.label}
      </AppText>
    </Pressable>
  );
};

/** The current path belongs to a menu route: the route itself, or a page below it. The Playground owns `/` and its conversations. */
const isActiveRoute = (pathname: string, route: string): boolean =>
  route === '/'
    ? pathname === '/' || pathname.startsWith('/session/')
    : pathname === route || pathname.startsWith(`${route}/`);

/**
 * Renders exactly the menu the server returned for the signed-in role: Finance sees CapEx, IT sees Fleet.
 * Each entry is a route; which pages exist behind them is the server's decision, not the client's.
 */
export const RoleNav = ({ onNavigate }: RoleNavProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSessionInfo();

  const handlePress = (link: MenuItem) => {
    // Cast: typed routes only know the pages that exist today; the menu may list routes added later.
    router.push(link.route as Href);
    onNavigate?.();
  };

  return (
    <View role="navigation" accessibilityLabel="Main navigation" style={styles.root}>
      {(session?.menu ?? []).map((link) => (
        <NavItem key={link.id} link={link} active={isActiveRoute(pathname, link.route)} onPress={() => handlePress(link)} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
});
