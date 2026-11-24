import { Pressable, StyleSheet, View } from 'react-native';
import type { ComponentRef, Ref } from 'react';

import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { useTouchTargets } from '@/theme/useLayoutMode';
import { AppText } from './AppText';
import type { TextTone } from './AppText';
import { DisabledWithReason } from './DisabledWithReason';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { TooltipBubble, useTooltipId } from './Tooltip';
import { surfaceFor, useInteraction } from './useInteraction';
import type { SurfaceSteps } from './useInteraction';
import { webProps } from './webProps';

type ButtonVariant = 'primary' | 'secondary' | 'danger';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  /** Where the icon sits relative to the label. */
  iconPosition?: 'start' | 'end';
  disabled?: boolean;
  /** Why the button is disabled. Shown as a tooltip and announced, so a disabled button is never silent. */
  disabledReason?: string;
  /** Extra explanation shown on hover and keyboard focus. */
  tooltip?: string;
  compact?: boolean;
  /** Lets a caller move focus to the button, e.g. back to the control that opened a dialog. */
  buttonRef?: Ref<ComponentRef<typeof View>>;
};

const surfaces = {
  primary: { rest: colors.accent, hover: colors.accentHover, focus: colors.accentFocus, pressed: colors.accentPressed },
  secondary: { rest: colors.interactive, hover: colors.hover, focus: colors.focusSurface, pressed: colors.focusSurface },
  danger: { rest: colors.danger, hover: colors.dangerHover, focus: colors.dangerFocus, pressed: '#E2625A' },
} as const satisfies Record<ButtonVariant, SurfaceSteps>;

const labelTone = { primary: 'onAccent', secondary: 'default', danger: 'onDanger' } as const satisfies Record<
  ButtonVariant,
  TextTone
>;

/** Primary (accent) is reserved for the action that commits or advances work. */
export const Button = ({
  label,
  onPress,
  variant = 'secondary',
  icon,
  iconPosition = 'start',
  disabled = false,
  disabledReason,
  tooltip,
  compact = false,
  buttonRef,
}: ButtonProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();
  const touch = useTouchTargets();
  const tooltipId = useTooltipId();
  const solid = variant !== 'secondary';
  // A disabled button with a reason stays focusable and hoverable so the reason can be read.
  const compactHeight = touch ? HIT_TARGET : 36;
  const iconElement = icon ? <Icon name={icon} size={16} color={solid ? (variant === 'danger' ? 'background' : 'onAccent') : 'text'} /> : null;

  const content = (
    <View style={styles.content}>
      {iconPosition === 'start' ? iconElement : null}
      <AppText variant="label" tone={labelTone[variant]}>
        {label}
      </AppText>
      {iconPosition === 'end' ? iconElement : null}
    </View>
  );

  if (disabled && disabledReason !== undefined) {
    return (
      <DisabledWithReason
        label={label}
        reason={disabledReason}
        style={[
          styles.base,
          compact ? { minHeight: compactHeight, paddingHorizontal: spacing.md } : styles.regular,
          { backgroundColor: surfaces[variant].rest, borderColor: solid ? surfaces[variant].rest : colors.controlBorder, opacity: 0.55 },
        ]}
      >
        {content}
      </DisabledWithReason>
    );
  }

  return (
    <Pressable
      ref={buttonRef}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      {...webProps({ 'aria-describedby': tooltip ? tooltipId : undefined })}
      disabled={disabled}
      onPress={onPress}
      hitSlop={compact ? spacing.xs : 0}
      {...handlers}
      style={({ pressed }) => [
        styles.base,
        compact ? { minHeight: compactHeight, paddingHorizontal: spacing.md } : styles.regular,
        {
          backgroundColor: surfaceFor(surfaces[variant], { hovered: hovered && !disabled, focused, pressed: pressed && !disabled }),
          borderColor: solid ? surfaces[variant].rest : colors.controlBorder,
          opacity: disabled ? 0.55 : 1,
          transform: [{ scale: pressed && !disabled ? 0.96 : 1 }],
        },
        ringStyle,
      ]}
    >
      {content}
      {tooltip ? <TooltipBubble id={tooltipId} text={tooltip} visible={hovered || focused} /> : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regular: { minHeight: HIT_TARGET, paddingHorizontal: spacing.lg },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
