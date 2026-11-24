import { createElement, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Linking, Platform, Pressable, StyleSheet } from 'react-native';

import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { useFocusRing } from '@/ui/useFocusRing';

type ExternalLinkProps = {
  url: string;
  /** Accessible name. Say where it goes: "Open Internal IT Database in a new tab". */
  label: string;
  /** `icon` is a square target holding one icon; `row` is a full-width bordered row. */
  layout: 'icon' | 'row';
  highlighted?: boolean;
  children: ReactNode;
};

const surface = (hovered: boolean, focused: boolean, layout: ExternalLinkProps['layout'], highlighted: boolean): string => {
  if (highlighted) return focused ? colors.focusSurface : hovered ? colors.hover : colors.interactive;
  if (layout === 'row') return focused ? colors.hover : hovered ? colors.interactive : colors.raised;
  return focused ? colors.interactive : hovered ? colors.raised : 'transparent';
};

const WebAnchor = ({ url, label, layout, highlighted = false, children }: ExternalLinkProps) => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const style: CSSProperties = {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: layout === 'icon' ? 'center' : 'flex-start',
    gap: spacing.md,
    boxSizing: 'border-box',
    minWidth: HIT_TARGET,
    minHeight: HIT_TARGET,
    padding: layout === 'row' ? `${spacing.sm}px ${spacing.md}px` : 0,
    borderRadius: radius.md,
    border: layout === 'row' ? `1px solid ${colors.border}` : 'none',
    backgroundColor: surface(hovered, focused, layout, highlighted),
    color: colors.text,
    textDecoration: 'none',
    cursor: 'pointer',
    outline: focused ? `2px solid ${colors.focus}` : 'none',
    outlineOffset: 2,
  };
  // A real anchor: middle-click, copy link address and "open in new tab" all work. react-native-web has no href support.
  return createElement(
    'a',
    {
      href: url,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': label,
      title: label,
      style,
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => setHovered(false),
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
    children,
  );
};

const NativeLink = ({ url, label, layout, highlighted = false, children }: ExternalLinkProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const focused = ringStyle !== undefined;
  return (
    <Pressable
      role="link"
      accessibilityLabel={label}
      onPress={() => {
        void Linking.openURL(url);
      }}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        styles.base,
        layout === 'row' ? styles.row : styles.icon,
        { backgroundColor: surface(hovered || pressed, focused, layout, highlighted) },
        ringStyle,
      ]}
    >
      {children}
    </Pressable>
  );
};

/**
 * Opens a URL in a new tab. On web it is a real anchor (`target="_blank" rel="noopener noreferrer"`);
 * on native it calls `Linking.openURL`.
 */
export const ExternalLink = (props: ExternalLinkProps) =>
  Platform.OS === 'web' ? <WebAnchor {...props} /> : <NativeLink {...props} />;

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: HIT_TARGET,
    minHeight: HIT_TARGET,
    borderRadius: radius.md,
  },
  icon: { justifyContent: 'center' },
  row: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
