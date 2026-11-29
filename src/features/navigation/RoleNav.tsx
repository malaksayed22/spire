import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { usePathname, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MenuItem } from '@/contract/api';
import { useSessionInfo } from '@/state/hooks';
import { HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { useFocusRing } from '@/ui/useFocusRing';
import { useDomAttributes } from '@/features/chrome/useDomAttributes';
import { sidebar } from './sidebarTheme';

type RoleNavProps = {
  /** The icon rail: each entry is an icon over a one-word label instead of an icon beside its full name. */
  collapsed?: boolean;
  onNavigate?: () => void;
};

type NavItemProps = {
  label: string;
  icon: GlyphName;
  active: boolean;
  collapsed: boolean;
  onPress: () => void;
};

export type GlyphName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** The sidebar's destinations, in order, with the icon each one wears. Other menu entries are reachable by address only. */
const SIDEBAR_ITEMS: readonly { id: string; icon: GlyphName }[] = [
  { id: 'playground', icon: 'message-text-outline' },
  { id: 'tasks', icon: 'clipboard-list-outline' },
  { id: 'decisions', icon: 'source-branch' },
  { id: 'history', icon: 'history' },
  { id: 'news', icon: 'newspaper-variant-outline' },
  { id: 'agent-studio', icon: 'robot-outline' },
];

const railLabel = (label: string): string => label.split(' ')[0] ?? label;

export const NavItem = ({ label, icon, active, collapsed, onPress }: NavItemProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const domRef = useDomAttributes({ 'aria-current': active ? 'page' : undefined, title: collapsed ? label : undefined });
  const color = active ? sidebar.text : sidebar.muted;
  return (
    <Pressable
      ref={domRef}
      role="link"
      accessibilityLabel={label}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        collapsed ? styles.railItem : styles.item,
        { backgroundColor: active ? (hovered || pressed ? sidebar.activeHover : sidebar.active) : hovered || pressed ? sidebar.hover : 'transparent' },
        ringStyle,
      ]}
    >
      <MaterialCommunityIcons name={icon} size={collapsed ? 22 : 22} color={color} accessible={false} />
      {collapsed ? (
        <AppText variant="caption" numberOfLines={1} style={[styles.railLabel, { color }]}>
          {railLabel(label)}
        </AppText>
      ) : (
        <AppText variant="label" numberOfLines={1} style={[styles.label, { color }]}>
          {label}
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

/** The sidebar's destinations, drawn from the menu the service returned for the signed-in role. */
export const RoleNav = ({ collapsed = false, onNavigate }: RoleNavProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSessionInfo();

  const handlePress = (link: MenuItem) => {
    // Cast: typed routes only know the pages that exist today; the menu may list routes added later.
    router.push(link.route as Href);
    onNavigate?.();
  };

  const entries = SIDEBAR_ITEMS.flatMap(({ id, icon }) => {
    const link = session?.menu.find((item) => item.id === id);
    return link ? [{ link, icon }] : [];
  });

  return (
    <View role="navigation" accessibilityLabel="Main navigation" style={styles.root}>
      {entries.map(({ link, icon }) => (
        <NavItem
          key={link.id}
          label={link.label}
          icon={icon}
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
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
  },
  railItem: {
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: HIT_TARGET + 8,
    paddingVertical: spacing.sm,
    paddingHorizontal: 2,
    borderRadius: radius.lg,
  },
  label: { fontSize: 14, lineHeight: 20 },
  railLabel: { fontSize: 10, lineHeight: 13, textAlign: 'center' },
});

/** Settings sits apart from the destinations, just above the profile card. */
export const SettingsLink = ({ collapsed = false, onNavigate }: RoleNavProps) => {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <NavItem
      label="Settings"
      icon="cog-outline"
      active={pathname === '/settings'}
      collapsed={collapsed}
      onPress={() => {
        router.push('/settings' as Href);
        onNavigate?.();
      }}
    />
  );
};
