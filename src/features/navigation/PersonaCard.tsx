import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PersonaId } from '@/domain/types';
import { demoAccounts } from '@/features/auth/demoAccounts';
import type { DemoAccount } from '@/features/auth/demoAccounts';
import { useSessionInfo } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';
import { sidebar } from './sidebarTheme';

type PersonaCardProps = {
  /** The icon rail: just the avatar, which expands the sidebar so the identities can be listed. */
  collapsed?: boolean;
  onExpand?: () => void;
  onNavigate?: () => void;
};

type RoundAvatarProps = { initials: string; size?: number };

/** The identity's initials in a purple circle. */
const RoundAvatar = ({ initials, size = 36 }: RoundAvatarProps) => (
  <View style={[styles.round, { width: size, height: size, borderRadius: size / 2 }]} accessible={false}>
    <AppText variant="label" style={[styles.initials, { fontSize: size * 0.34 }]}>
      {initials}
    </AppText>
  </View>
);

type PersonaOptionProps = { account: DemoAccount; disabled: boolean; onPress: () => void };

/** One identity in the switcher: 44px tall, lighter on hover and focus, with the focus ring. */
const PersonaOption = ({ account, disabled, onPress }: PersonaOptionProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Switch to ${account.name}, ${account.title}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        styles.option,
        {
          backgroundColor: pressed || hovered || ringStyle !== undefined ? sidebar.hover : 'transparent',
        },
        ringStyle,
      ]}
    >
      <RoundAvatar initials={account.initials} size={32} />
      <View style={styles.identity}>
        <AppText variant="label" numberOfLines={1} style={styles.name}>
          {account.name}
        </AppText>
        <AppText variant="caption" numberOfLines={1} style={styles.title}>
          {account.title}
        </AppText>
      </View>
    </Pressable>
  );
};

/**
 * The identity the agent acts for, as the server described it, at the foot of the sidebar. The switcher stands in
 * for real authentication: in production the user's role decides the persona, not a menu. It opens upwards.
 */
export const PersonaCard = ({ collapsed = false, onExpand, onNavigate }: PersonaCardProps) => {
  const router = useRouter();
  const persona = useSessionInfo();
  const { switchPersona } = useSpireActions();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const { ringStyle, focusHandlers } = useFocusRing();

  if (!persona) return null;

  const handleSwitch = async (id: PersonaId) => {
    if (switching) return;
    setSwitching(true);
    const switched = await switchPersona(id);
    setSwitching(false);
    if (!switched) return;
    setOpen(false);
    router.replace('/');
    onNavigate?.();
  };

  const avatar = (
    <View style={styles.avatar}>
      <RoundAvatar initials={persona.initials} />
      <View style={styles.online} accessible={false} />
    </View>
  );

  if (collapsed) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${persona.displayName}, ${persona.title}, online. Expand the sidebar to switch demo identity`}
        onPress={onExpand}
        {...focusHandlers}
        style={({ pressed, hovered }) => [
          styles.railButton,
          { backgroundColor: pressed || hovered || ringStyle !== undefined ? sidebar.hover : 'transparent' },
          ringStyle,
        ]}
      >
        {avatar}
      </Pressable>
    );
  }

  return (
    <View style={styles.root}>
      {open ? (
        <View style={styles.menu}>
          <AppText variant="caption" tone="muted" style={styles.menuLabel}>
            Demo identities
          </AppText>
          {demoAccounts
            .filter((account) => account.personaId !== persona.personaId)
            .map((other) => (
              <PersonaOption
                key={other.personaId}
                account={other}
                disabled={switching}
                onPress={() => void handleSwitch(other.personaId)}
              />
            ))}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${persona.displayName}, ${persona.title}, online. Switch demo identity`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        {...focusHandlers}
        style={({ pressed, hovered }) => [
          styles.card,
          { backgroundColor: pressed || hovered || ringStyle !== undefined ? sidebar.hover : 'transparent' },
          ringStyle,
        ]}
      >
        {avatar}
        <View style={styles.identity}>
          <AppText variant="label" numberOfLines={1} style={styles.name}>
            {persona.displayName}
          </AppText>
          <AppText variant="caption" numberOfLines={1} style={styles.title}>
            {persona.title}
          </AppText>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    padding: spacing.sm,
    borderRadius: radius.lg,
  },
  railButton: {
    alignSelf: 'center',
    minWidth: HIT_TARGET + 8,
    minHeight: HIT_TARGET + 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  identity: { flex: 1, minWidth: 0 },
  name: { color: sidebar.text, fontWeight: '700', fontSize: 14, lineHeight: 20 },
  title: { color: sidebar.muted, fontSize: 12, lineHeight: 16 },
  round: { alignItems: 'center', justifyContent: 'center', backgroundColor: sidebar.avatar },
  initials: { color: sidebar.text, fontWeight: '700' },
  avatar: { position: 'relative' },
  online: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 10,
    height: 10,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: sidebar.background,
    backgroundColor: sidebar.online,
  },
  menu: {
    padding: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: sidebar.divider,
    backgroundColor: sidebar.hover,
  },
  menuLabel: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
});
