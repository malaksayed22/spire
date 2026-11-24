import { colors } from '@/theme/tokens';

type InteractionState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/**
 * Surface colour of an interactive row or button. It steps lighter on hover, lighter again on keyboard focus,
 * so lightness (not a shadow) tells the user a surface is interactive. `selected` rows start one step up.
 *
 *   resting:   transparent -> raised -> interactive      (selected: interactive -> hover -> focusSurface)
 */
export const surfaceColor = ({ pressed, hovered, focused }: InteractionState, selected = false): string => {
  if (selected) {
    if (pressed || focused) return colors.focusSurface;
    return hovered ? colors.hover : colors.interactive;
  }
  if (pressed) return colors.hover;
  if (focused) return colors.interactive;
  return hovered ? colors.raised : 'transparent';
};

/** Same ladder for a surface that rests on `raised` (cards, menus): raised -> interactive -> hover. */
export const raisedSurfaceColor = ({ pressed, hovered, focused }: InteractionState): string => {
  if (pressed) return colors.focusSurface;
  if (focused) return colors.hover;
  return hovered ? colors.interactive : colors.raised;
};
