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

type RoleNavProps = {
  /** The icon rail: each entry is an icon over a one-word label instead of an icon beside its full name. */
  collapsed?: boolean;
  onNavigate?: () => void;
};

type NavItemProps = {
  link: MenuItem;
  active: boolean;
  collapsed: boolean;
  onPress: () => void;
};

const railLabel = (label: string): string => label.split(' ')[0] ?? label;

const NavItem = ({ link, active, collapsed, onPress }: NavItemProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const domRef = useDomAttributes({ 'aria-current': active ? 'page' : undefined, title: collapsed ? link.label : undefined });
  return (
    <Pressable
      ref={domRef}
      role="link"
      accessibilityLabel={link.label}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        collapsed ? styles.railItem : styles.item,
        { backgroundColor: surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }, active) },
        ringStyle,
      ]}
    >
      <Icon name={resolveIconName(link.icon)} size={collapsed ? 22 : 20} color={active ? 'text' : 'textMuted'} />
      {collapsed ? (
        <AppText variant="caption" tone={active ? 'default' : 'muted'} numberOfLines={1} style={styles.railLabel}>
          {railLabel(link.label)}
        </AppText>
      ) : (
        <AppText variant="heading" tone={active ? 'default' : 'muted'} numberOfLines={1}>
          {link.label}
        </AppText>
      )}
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
export const RoleNav = ({ collapsed = false, onNavigate }: RoleNavProps) => {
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
        <NavItem
          key={link.id}
          link={link}
          active={isActiveRoute(pathname, link.route)}
          collapsed={collapsed}
          onPress={() => handlePress(link)}
        />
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
    minHeight: HIT_TARGET + 4,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
  },
  railItem: {
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: HIT_TARGET + 12,
    paddingVertical: spacing.sm,
    paddingHorizontal: 2,
    borderRadius: radius.lg,
  },
  railLabel: { fontSize: 11, lineHeight: 14, textAlign: 'center' },
});
