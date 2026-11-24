import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PersonaId } from '@/domain/types';
import { demoAccounts } from '@/features/auth/demoAccounts';
import type { DemoAccount } from '@/features/auth/demoAccounts';
import { raisedSurfaceColor } from '@/features/chrome/surface';
import { useSessionInfo } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Avatar } from '@/ui/Avatar';
import { Icon } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';

type PersonaCardProps = { onNavigate?: () => void };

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
 * The signed-in identity, as the server described it. The switcher stands in for real authentication:
 * in production the user's role decides the persona, not a menu.
 */
export const PersonaCard = ({ onNavigate }: PersonaCardProps) => {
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

  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${persona.displayName}, ${persona.title}, online. Switch demo identity`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        {...focusHandlers}
        style={({ pressed, hovered }) => [
        styles.card,
        { backgroundColor: raisedSurfaceColor({ pressed, hovered }) },
        ringStyle,
      ]}
      >
        <View style={styles.avatar}>
          <Avatar initials={persona.initials} />
          <View style={styles.online} accessible={false} />
        </View>
        <View style={styles.identity}>
          <AppText variant="heading" numberOfLines={1}>
            {persona.displayName}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {persona.title}
          </AppText>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} />
      </Pressable>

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
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  pressed: { backgroundColor: colors.interactive },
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
    borderColor: colors.raised,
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
