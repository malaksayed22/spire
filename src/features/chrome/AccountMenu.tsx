import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { PersonaId } from '@/domain/types';
import { demoAccounts } from '@/features/auth/demoAccounts';
import { useSessionInfo } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Avatar } from '@/ui/Avatar';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';
import { keyOf } from './keyboard';
import { surfaceColor } from './surface';
import type { PressKeyEvent } from './keyboard';
import { useDomAttributes } from './useDomAttributes';
import { useMergedRef } from './useMergedRef';

type MenuEntry =
  | { id: 'switch'; kind: 'switch' }
  | { id: PersonaId; kind: 'persona' }
  | { id: 'sign-out'; kind: 'sign-out' };

const MENU_WIDTH = 288;
const BACKDROP_TOP_OVERSCAN = 96;

/** Menu rows rest on the raised popover, so they step upwards from it. */
const menuRowColor = ({ pressed, hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }): string =>
  pressed ? colors.focusSurface : focused ? colors.hover : hovered ? colors.interactive : 'transparent';

const focusNode = (node: unknown): void => {
  if (Platform.OS === 'web' && typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) node.focus();
};

type MenuRowProps = {
  label: string;
  icon?: IconName;
  leading?: ReactNode;
  detail?: string;
  /** `menuitem`, or `menuitemradio` for the identity list. */
  role: 'menuitem' | 'menuitemradio';
  checked?: boolean;
  expanded?: boolean;
  trailing?: IconName;
  onPress: () => void;
  onKey: (event: PressKeyEvent) => void;
  setNode: (node: unknown) => void;
  disabled?: boolean;
};

const MenuRow = ({ label, icon, leading, detail, role, checked, expanded, trailing, onPress, onKey, setNode, disabled }: MenuRowProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  // react-native's Role type has no `menuitemradio`; the radio variant overrides the role on the DOM node.
  const domRef = useDomAttributes(role === 'menuitemradio' ? { role: 'menuitemradio' } : {});
  const setRef = useMergedRef(domRef, setNode);
  return (
    <Pressable
      ref={setRef}
      role="menuitem"
      aria-checked={checked}
      aria-expanded={expanded}
      aria-disabled={disabled}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      disabled={disabled}
      tabIndex={-1}
      onPress={onPress}
      onKeyDown={onKey}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        styles.row,
        { backgroundColor: menuRowColor({ pressed, hovered }), opacity: disabled ? 0.55 : 1 },
        ringStyle,
      ]}
    >
      {leading ?? (icon ? <Icon name={icon} size={18} /> : null)}
      <View style={styles.rowText}>
        <AppText variant="label" numberOfLines={1}>
          {label}
        </AppText>
        {detail ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {checked ? <Icon name="check" size={16} color="success" /> : null}
      {trailing ? <Icon name={trailing} size={16} /> : null}
    </Pressable>
  );
};

/**
 * Account menu: who is signed in, a switch between the demo identities, and sign out.
 * An ARIA menu: ArrowUp/Down/Home/End move, Enter or Space activates (the Pressable turns both into a press), Escape closes and returns focus to the button.
 */
export const AccountMenu = () => {
  const router = useRouter();
  const persona = useSessionInfo();
  const { switchPersona, logout } = useSpireActions();
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const triggerRef = useRef<unknown>(null);
  const nodes = useRef(new Map<string, unknown>());
  const { ringStyle, focusHandlers } = useFocusRing();
  const domRef = useDomAttributes({
    title: 'Account menu',
    'aria-haspopup': 'menu',
  });
  const setTriggerRef = useMergedRef(domRef, triggerRef);

  const entries: readonly MenuEntry[] = [
    { id: 'switch', kind: 'switch' },
    ...(switchOpen ? demoAccounts.map((account): MenuEntry => ({ id: account.personaId, kind: 'persona' })) : []),
    { id: 'sign-out', kind: 'sign-out' },
  ];

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setSwitchOpen(false);
    if (returnFocus) requestAnimationFrameSafe(() => focusNode(triggerRef.current));
  }, []);

  // Focus the first item when the menu opens.
  useEffect(() => {
    if (!open) return;
    return requestAnimationFrameSafe(() => focusNode(nodes.current.get('switch')));
  }, [open]);

  if (!persona) return null;

  const focusAt = (index: number): void => {
    const entry = entries[(index + entries.length) % entries.length];
    if (entry) focusNode(nodes.current.get(entry.id));
  };

  const handleSwitch = async (personaId: PersonaId): Promise<void> => {
    if (switching) return;
    setSwitching(true);
    const switched = await switchPersona(personaId);
    setSwitching(false);
    if (!switched) return;
    close(false);
    router.replace('/');
  };

  const activate = (entry: MenuEntry): void => {
    if (entry.kind === 'switch') setSwitchOpen((current) => !current);
    else if (entry.kind === 'persona') void handleSwitch(entry.id);
    else {
      close(false);
      void logout();
    }
  };

  const onKey = (entry: MenuEntry, index: number) => (event: PressKeyEvent) => {
    switch (keyOf(event)) {
      case 'ArrowDown':
        event.preventDefault();
        focusAt(index + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusAt(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        focusAt(0);
        break;
      case 'End':
        event.preventDefault();
        focusAt(entries.length - 1);
        break;
      case 'ArrowRight':
        if (entry.kind === 'switch' && !switchOpen) {
          event.preventDefault();
          setSwitchOpen(true);
        }
        break;
      case 'ArrowLeft':
        if (entry.kind === 'switch' && switchOpen) {
          event.preventDefault();
          setSwitchOpen(false);
        } else if (entry.kind === 'persona') {
          event.preventDefault();
          setSwitchOpen(false);
          requestAnimationFrameSafe(() => focusNode(nodes.current.get('switch')));
        }
        break;
      case 'Escape':
        event.preventDefault();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
      default:
        break;
    }
  };

  const setNode = (id: string) => (node: unknown) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  };

  return (
    <View style={styles.anchor}>
      <Pressable
        ref={setTriggerRef}
        role="button"
        accessibilityLabel={`Account menu, ${persona.displayName}`}
        accessibilityHint="Switch demo identity or sign out"
        aria-expanded={open}
        onPress={() => (open ? close(true) : setOpen(true))}
        {...focusHandlers}
        style={({ pressed, hovered }) => [styles.trigger, { backgroundColor: surfaceColor({ pressed, hovered }) }, ringStyle]}
      >
        <Avatar initials={persona.initials} size={28} />
        <Icon name="chevron-down" size={16} />
      </Pressable>

      {open ? (
        <>
          <Pressable
            accessibilityElementsHidden
            importantForAccessibility="no"
            aria-hidden
            tabIndex={-1}
            onPress={() => close(false)}
            style={[styles.backdrop, { width, height: height + BACKDROP_TOP_OVERSCAN }]}
          />
          <View style={styles.popover}>
            <View style={styles.identity}>
              <AppText variant="heading" numberOfLines={1}>
                {persona.displayName}
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {persona.title}
              </AppText>
            </View>
            <View role="menu" accessibilityLabel="Account" style={styles.menu}>
              {entries.map((entry, index) => {
                if (entry.kind === 'switch') {
                  return (
                    <MenuRow
                      key={entry.id}
                      role="menuitem"
                      icon="users"
                      label="Switch demo identity"
                      expanded={switchOpen}
                      trailing={switchOpen ? 'chevron-up' : 'chevron-down'}
                      onPress={() => activate(entry)}
                      onKey={onKey(entry, index)}
                      setNode={setNode(entry.id)}
                    />
                  );
                }
                if (entry.kind === 'persona') {
                  const account = demoAccounts.find((candidate) => candidate.personaId === entry.id);
                  if (!account) return null;
                  return (
                    <MenuRow
                      key={entry.id}
                      role="menuitemradio"
                      leading={<Avatar initials={account.initials} size={28} />}
                      label={account.name}
                      detail={account.title}
                      checked={account.personaId === persona.personaId}
                      disabled={switching}
                      onPress={() => activate(entry)}
                      onKey={onKey(entry, index)}
                      setNode={setNode(entry.id)}
                    />
                  );
                }
                return (
                  <MenuRow
                    key={entry.id}
                    role="menuitem"
                    icon="log-out"
                    label="Sign out"
                    onPress={() => activate(entry)}
                    onKey={onKey(entry, index)}
                    setNode={setNode(entry.id)}
                  />
                );
              })}
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
};

/** `requestAnimationFrame` exists on every React Native target; this returns a cleanup. */
const requestAnimationFrameSafe = (callback: () => void): (() => void) => {
  const frame = requestAnimationFrame(callback);
  return () => cancelAnimationFrame(frame);
};

const styles = StyleSheet.create({
  anchor: { position: 'relative' },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minWidth: HIT_TARGET,
    height: HIT_TARGET,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  // Covers the window so a click anywhere else closes the menu. The anchor sits flush with the top bar's right padding.
  backdrop: { position: 'absolute', top: -BACKDROP_TOP_OVERSCAN, right: -spacing.sm, zIndex: 1 },
  popover: {
    position: 'absolute',
    top: HIT_TARGET + spacing.xs,
    right: 0,
    zIndex: 2,
    width: MENU_WIDTH,
    padding: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.raised,
  },
  identity: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 2 },
  menu: { gap: 2, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  rowText: { flex: 1, minWidth: 0 },
});
