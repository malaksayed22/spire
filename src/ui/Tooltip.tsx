import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

let nextTooltipId = 0;

/** A stable, document-unique id for a tooltip bubble. */
export const useTooltipId = (): string => {
  const [id] = useState(() => `tooltip-${(nextTooltipId += 1)}`);
  return id;
};

export type TooltipAlign = 'start' | 'center' | 'end';

type TooltipBubbleProps = {
  /** Referenced by the control's aria-describedby. */
  id: string;
  text: string;
  visible: boolean;
  align?: TooltipAlign;
};

const alignItems = { start: 'flex-start', center: 'center', end: 'flex-end' } as const satisfies Record<TooltipAlign, string>;

/**
 * The text a control shows on hover or keyboard focus (web). It stays in the DOM, transparent, so
 * aria-describedby always has something to point at: a disabled button is never silent about why.
 */
export const TooltipBubble = ({ id, text, visible, align = 'center' }: TooltipBubbleProps) => {
  if (Platform.OS !== 'web') return null;
  return (
    <View pointerEvents="none" style={[styles.anchor, { alignItems: alignItems[align], opacity: visible ? 1 : 0 }]}>
      <View nativeID={id} role="tooltip" style={styles.bubble}>
        <AppText variant="caption">{text}</AppText>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  anchor: { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: spacing.sm, zIndex: 20 },
  bubble: {
    // Fits the text on one line, up to a readable width.
    width: 'max-content' as unknown as number,
    maxWidth: 260,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    backgroundColor: colors.raised,
  },
});
