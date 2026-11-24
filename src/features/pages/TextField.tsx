import { forwardRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';

import { colors, fonts, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';

/** The instance a ref to a field holds (focus, blur). */
export type InputHandle = ComponentRef<typeof TextInput>;

type TextFieldProps = Pick<TextInputProps, 'value' | 'onChangeText' | 'onBlur' | 'multiline' | 'maxLength' | 'editable'> & {
  /** Always visible: a placeholder is never the label. */
  label: string;
  /** Format hint or help text under the label. */
  hint?: string;
  /** Shown under the field when set. */
  error?: string | null;
  required?: boolean;
  /** System text (prompts, ids) uses the mono face. */
  mono?: boolean;
  placeholder?: string;
};

/** A labelled text input with an inline error. Validation is the caller's: show `error` after the first blur. */
export const TextField = forwardRef<InputHandle, TextFieldProps>(
  ({ label, hint, error, required = false, mono = false, multiline = false, placeholder, ...input }, ref) => {
    const [focused, setFocused] = useState(false);
    const invalid = Boolean(error);

    return (
      <View style={styles.root}>
        <AppText variant="label">
          {label}
          {required ? ' (required)' : ' (optional)'}
        </AppText>
        {hint ? (
          <AppText variant="caption" tone="muted">
            {hint}
          </AppText>
        ) : null}
        <TextInput
          ref={ref}
          {...input}
          multiline={multiline}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={label}
          aria-required={required}
          aria-invalid={invalid}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            setFocused(false);
            input.onBlur?.(event);
          }}
          style={[
            styles.input,
            mono ? styles.mono : styles.sans,
            multiline && styles.multiline,
            { borderColor: invalid ? colors.danger : focused ? colors.focus : colors.borderStrong },
            focused && styles.focused,
          ]}
        />
        {invalid ? (
          <AppText variant="caption" tone="danger" accessibilityRole="alert">
            {error}
          </AppText>
        ) : null}
      </View>
    );
  },
);
TextField.displayName = 'TextField';

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  input: {
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 14,
  },
  sans: { fontFamily: fonts.sans },
  mono: { fontFamily: fonts.mono, fontSize: 13 },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  focused: { outlineColor: colors.focus, outlineWidth: 2, outlineOffset: 2, outlineStyle: 'solid' },
});
