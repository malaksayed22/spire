import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import type { ComponentRef, Ref } from 'react';
import type { TextInputProps } from 'react-native';

import { colors, HIT_TARGET, radius, spacing, typography } from '@/theme/tokens';
import { RING_STYLE } from './useFocusRing';
import { surfaceFor } from './useInteraction';
import type { SurfaceSteps } from './useInteraction';

type TextFieldProps = TextInputProps & {
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
};

const steps: SurfaceSteps = {
  rest: colors.interactive,
  hover: colors.hover,
  focus: colors.focusSurface,
  pressed: colors.focusSurface,
};

/**
 * The app's single-line input: lighter than its surroundings, lighter on hover and again on focus, with a
 * 2px focus ring and a 3:1 outline. Use it for every text input outside the composer.
 */
export const TextField = ({ inputRef, style, onFocus, onBlur, editable = true, ...rest }: TextFieldProps) => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      ref={inputRef}
      placeholderTextColor={colors.placeholder}
      editable={editable}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      // react-native-web raises mouse events on TextInput; native never fires them.
      {...({ onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } as object)}
      style={[
        styles.input,
        { backgroundColor: surfaceFor(steps, { hovered: hovered && editable, focused, pressed: false }) },
        focused && RING_STYLE,
        !editable && styles.disabled,
        style,
      ]}
      {...rest}
    />
  );
};

const styles = StyleSheet.create({
  input: {
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    color: colors.text,
    ...typography.body,
  },
  disabled: { opacity: 0.6 },
});
