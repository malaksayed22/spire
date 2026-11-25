import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PersonaId } from '@/domain/types';
import { demoAccounts } from '@/features/auth/demoAccounts';
import type { DemoAccount } from '@/features/auth/demoAccounts';
import { raisedSurfaceColor, surfaceColor } from '@/features/chrome/surface';
import { useSessionInfo } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Avatar } from '@/ui/Avatar';
import { Icon } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';

type PersonaCardProps = {
  /** The icon rail: just the avatar, which expands the sidebar so the identities can be listed. */
  collapsed?: boolean;
  onExpand?: () => void;
  onNavigate?: () => void;
};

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
          backgroundColor:
            pressed || hovered || ringStyle !== undefined
              ? raisedSurfaceColor({ pressed, hovered, focused: ringStyle !== undefined })
              : 'transparent',
        },
        ringStyle,
      ]}
    >
      <Avatar initials={account.initials} size={28} />
      <View style={styles.identity}>
        <AppText variant="label" numberOfLines={1}>
          {account.name}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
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
      <Avatar initials={persona.initials} />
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
          { backgroundColor: surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }) },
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
          { backgroundColor: surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }) },
          ringStyle,
        ]}
      >
        {avatar}
        <View style={styles.identity}>
          <AppText variant="heading" numberOfLines={1}>
            {persona.displayName}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {persona.title}
          </AppText>
        </View>
        <Icon name={open ? 'chevron-down' : 'chevron-up'} />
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
    minHeight: 56,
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
  avatar: { position: 'relative' },
  online: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 12,
    height: 12,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.pane,
    backgroundColor: colors.success,
  },
  menu: {
    padding: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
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
