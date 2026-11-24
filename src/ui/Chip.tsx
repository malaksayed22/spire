import { Pressable, StyleSheet } from 'react-native';

import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { useTouchTargets } from '@/theme/useLayoutMode';
import { AppText } from './AppText';
import { surfaceFor, useInteraction } from './useInteraction';
import type { SurfaceSteps } from './useInteraction';

type ChipProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Longer suggestions may wrap onto this many lines. Defaults to one. */
  maxLines?: number;
  /** Caps the chip's width (in a horizontally scrolling row, so a long suggestion truncates instead of widening the row). */
  maxWidth?: number;
};

const steps: SurfaceSteps = { rest: colors.raised, hover: colors.interactive, focus: colors.hover, pressed: colors.focusSurface };

/** A suggested next prompt. Pressing it sends the label as the user's message. */
export const Chip = ({ label, onPress, disabled = false, maxLines = 1, maxWidth }: ChipProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();
  const touch = useTouchTargets();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      hitSlop={spacing.xs}
      {...handlers}
      style={({ pressed }) => [
        styles.base,
        { minHeight: touch ? HIT_TARGET : 36 },
        maxWidth !== undefined && { maxWidth },
        {
          backgroundColor: surfaceFor(steps, { hovered, focused, pressed }),
          opacity: disabled ? 0.55 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
        ringStyle,
      ]}
    >
      <AppText variant="label" numberOfLines={maxLines}>
        {label}
      </AppText>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    maxWidth: '100%',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.controlBorder,
  },
});
