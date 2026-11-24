import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import type { ComponentRef, ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { TooltipBubble, useTooltipId } from './Tooltip';
import type { TooltipAlign } from './Tooltip';
import { RING_STYLE } from './useFocusRing';
import { webProps } from './webProps';

type DisabledWithReasonProps = {
  label: string;
  /** Why the control cannot be used right now. */
  reason: string;
  style?: StyleProp<ViewStyle>;
  align?: TooltipAlign;
  children: ReactNode;
};

/**
 * A disabled control that is still reachable. react-native-web turns a disabled Pressable into something that
 * ignores hover and cannot take focus, so its tooltip could never be read. This keeps the button in the tab order
 * as `aria-disabled`, and shows the reason on hover and on keyboard focus.
 */
export const DisabledWithReason = ({ label, reason, style, align = 'center', children }: DisabledWithReasonProps) => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const tooltipId = useTooltipId();
  const node = useRef<ComponentRef<typeof View>>(null);
  // react-native-web turns aria-disabled on a button into the `disabled` attribute, which blocks hover and focus.
  // Setting the attribute on the element itself keeps the semantics without that side effect.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (node.current as unknown as HTMLElement | null)?.setAttribute('aria-disabled', 'true');
  }, []);
  // react-native-web forwards mouse and focus handlers on View; native has no hover.
  const handlers = {
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  } as object;

  return (
    <View
      ref={node}
      role="button"
      accessible
      accessibilityLabel={label}
      accessibilityHint={reason}
      accessibilityState={{ disabled: true }}
      {...webProps({ 'aria-describedby': tooltipId, tabIndex: 0 })}
      {...handlers}
      style={[style, focused && RING_STYLE]}
    >
      {children}
      <TooltipBubble id={tooltipId} text={reason} visible={hovered || focused} align={align} />
    </View>
  );
};
