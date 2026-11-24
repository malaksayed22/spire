import { useState } from 'react';

import { focusIsVisible } from './focusVisible';
import { RING_STYLE } from './useFocusRing';

export type InteractionState = { hovered: boolean; focused: boolean; pressed: boolean };

/** A surface colour per interaction state. Hover is lighter than rest, focus lighter again. */
export type SurfaceSteps = { rest: string; hover: string; focus: string; pressed: string };

export const surfaceFor = (steps: SurfaceSteps, { hovered, focused, pressed }: InteractionState): string => {
  if (pressed) return steps.pressed;
  if (focused) return steps.focus;
  return hovered ? steps.hover : steps.rest;
};

/** Hover and focus for a pressable, so its surface can step lighter and a focus ring can show. */
export const useInteraction = () => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return {
    hovered,
    focused,
    ringStyle: focused ? RING_STYLE : undefined,
    handlers: {
      onHoverIn: () => setHovered(true),
      onHoverOut: () => setHovered(false),
      onFocus: () => setFocused(focusIsVisible()),
      onBlur: () => setFocused(false),
    },
  };
};
