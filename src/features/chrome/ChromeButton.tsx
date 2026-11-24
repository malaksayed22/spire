import type { Ref } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import type { View } from 'react-native';

import { HIT_TARGET, radius } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';
import { ariaShortcut, formatShortcut } from './shortcuts';
import { surfaceColor } from './surface';
import type { ShortcutId } from './shortcuts';
import { useDomAttributes } from './useDomAttributes';
import { useMergedRef } from './useMergedRef';

type ChromeButtonProps = {
  icon: IconName;
  /** Accessible name. Icon-only controls have no visible text. */
  label: string;
  /** Tooltip text when it should say more than the label. The shortcut is appended automatically. */
  tooltip?: string;
  shortcut?: ShortcutId;
  onPress: () => void;
  /** Highlights the button: a toggle that is on. */
  active?: boolean;
  /** `aria-expanded` for buttons that open or collapse something. */
  expanded?: boolean;
  /** `aria-pressed` for plain toggle buttons. */
  pressed?: boolean;
  hasPopup?: 'menu';
  /** The page this button leads to is the one on screen. */
  current?: boolean;
  ref?: Ref<View>;
};

/** Square icon button of the top bar: 44px target, tooltip with its shortcut, lighter on hover, 2px focus ring. */
export const ChromeButton = ({
  icon,
  label,
  tooltip,
  shortcut,
  onPress,
  active = false,
  expanded,
  pressed,
  hasPopup,
  current,
  ref,
}: ChromeButtonProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const shortcutText = shortcut ? formatShortcut(shortcut) : null;
  const title = shortcutText ? `${tooltip ?? label} (${shortcutText})` : (tooltip ?? label);
  const domRef = useDomAttributes({
    title,
    'aria-keyshortcuts': shortcut ? ariaShortcut(shortcut) : undefined,
    'aria-pressed': pressed === undefined ? undefined : String(pressed),
    'aria-haspopup': hasPopup,
    'aria-current': current ? 'page' : undefined,
  });
  const setRef = useMergedRef(domRef, ref);

  return (
    <Pressable
      ref={setRef}
      role="button"
      accessibilityLabel={label}
      accessibilityHint={title}
      aria-expanded={expanded}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed: isPressed, hovered }) => [
        styles.base,
        { backgroundColor: surfaceColor({ pressed: isPressed, hovered, focused: ringStyle !== undefined }, active) },
        ringStyle,
      ]}
    >
      {({ hovered }) => <Icon name={icon} size={20} color={active || hovered ? 'text' : 'textMuted'} />}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    width: HIT_TARGET,
    height: HIT_TARGET,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
