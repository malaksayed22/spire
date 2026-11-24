import { Pressable, StyleSheet } from 'react-native';

import { colors, HIT_TARGET, radius } from '@/theme/tokens';
import type { ColorName } from '@/theme/tokens';
import { DisabledWithReason } from './DisabledWithReason';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { TooltipBubble, useTooltipId } from './Tooltip';
import type { TooltipAlign } from './Tooltip';
import { surfaceFor, useInteraction } from './useInteraction';
import type { SurfaceSteps } from './useInteraction';
import { webProps } from './webProps';

type IconButtonProps = {
  icon: IconName;
  /** Required: icon-only controls have no visible text. */
  label: string;
  onPress: () => void;
  active?: boolean;
  /** Set for a toggle (e.g. dictation): exposes aria-pressed so assistive tech announces on/off. */
  pressed?: boolean;
  disabled?: boolean;
  /** Why the button is disabled. Shown as a tooltip and announced, so a disabled button is never silent. */
  disabledReason?: string;
  /** Shown on hover and keyboard focus. Defaults to nothing; disabledReason is used while disabled. */
  tooltip?: string;
  tooltipAlign?: TooltipAlign;
  /** Overrides the icon colour, e.g. the amber of a running state. */
  iconColor?: ColorName;
};

const idle: SurfaceSteps = { rest: 'transparent', hover: colors.interactive, focus: colors.hover, pressed: colors.hover };
const selected: SurfaceSteps = { rest: colors.interactive, hover: colors.hover, focus: colors.focusSurface, pressed: colors.focusSurface };

export const IconButton = ({
  icon,
  label,
  onPress,
  active = false,
  pressed: toggled,
  disabled = false,
  disabledReason,
  tooltip,
  tooltipAlign = 'center',
  iconColor,
}: IconButtonProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();
  const tooltipId = useTooltipId();
  const highlighted = active || toggled === true;
  const icon_ = <Icon name={icon} size={20} color={iconColor ?? (highlighted ? 'text' : 'textMuted')} />;

  // A disabled control with a reason stays focusable and hoverable so the reason can be read.
  if (disabled && disabledReason !== undefined) {
    return (
      <DisabledWithReason
        label={label}
        reason={disabledReason}
        align={tooltipAlign}
        style={[styles.base, { backgroundColor: highlighted ? colors.interactive : 'transparent', opacity: 0.55 }]}
      >
        {icon_}
      </DisabledWithReason>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      aria-disabled={disabled}
      {...webProps({
        'aria-pressed': toggled,
        'aria-describedby': tooltip ? tooltipId : undefined,
      })}
      disabled={disabled}
      onPress={onPress}
      {...handlers}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: surfaceFor(highlighted ? selected : idle, {
            hovered: hovered && !disabled,
            focused,
            pressed: pressed && !disabled,
          }),
          opacity: disabled ? 0.55 : 1,
          transform: [{ scale: pressed && !disabled ? 0.96 : 1 }],
        },
        ringStyle,
      ]}
    >
      {icon_}
      {tooltip ? <TooltipBubble id={tooltipId} text={tooltip} visible={hovered || focused} align={tooltipAlign} /> : null}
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
