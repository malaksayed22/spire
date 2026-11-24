import { useState } from 'react';
import type { ViewStyle } from 'react-native';

import { colors } from '@/theme/tokens';
import { focusIsVisible } from './focusVisible';

/** 2px ring in `colors.focus`: 4.9:1 on the raised surface and 6:1 on the page, above the 3:1 minimum. */
export const RING_STYLE: ViewStyle = {
  outlineColor: colors.focus,
  outlineWidth: 2,
  outlineOffset: 2,
  outlineStyle: 'solid',
};

/** Keyboard focus ring for pressables. Visible on web and hardware keyboards, inert for touch. */
export const useFocusRing = () => {
  const [focused, setFocused] = useState(false);
  return {
    focused,
    ringStyle: focused ? RING_STYLE : undefined,
    focusHandlers: {
      onFocus: () => setFocused(focusIsVisible()),
      onBlur: () => setFocused(false),
    },
  };
};
