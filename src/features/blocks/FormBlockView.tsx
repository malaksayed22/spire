import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { FormBlock, FormField } from '@/domain/types';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { TextField } from '@/ui/TextField';
import { surfaceFor, useInteraction } from '@/ui/useInteraction';
import type { SurfaceSteps } from '@/ui/useInteraction';
import type { BlockComponentProps } from './registry';

type Values = Readonly<Record<string, string>>;
type Errors = Readonly<Record<string, string>>;

const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

/** Required fields must have a value; number fields must be numeric. Returns one message per invalid field. */
export const validateForm = (fields: readonly FormField[], values: Values): Errors => {
  const errors: Record<string, string> = {};
  fields.forEach((field) => {
    const value = (values[field.key] ?? '').trim();
    if (value.length === 0) {
      if (field.required) errors[field.key] = `${field.label} is required.`;
      return;
    }
    if (field.type === 'number' && !NUMBER_PATTERN.test(value)) errors[field.key] = `${field.label} must be a number.`;
  });
  return errors;
};

type OptionButtonProps = { label: string; selected: boolean; disabled: boolean; onPress: () => void };

const optionSteps: SurfaceSteps = { rest: colors.interactive, hover: colors.hover, focus: colors.focusSurface, pressed: colors.focusSurface };

const OptionButton = ({ label, selected, disabled, onPress }: OptionButtonProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      {...handlers}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: surfaceFor(optionSteps, { hovered: hovered && !disabled, focused, pressed: pressed && !disabled }) },
        selected && styles.optionSelected,
        disabled && !selected && styles.optionMuted,
        ringStyle,
      ]}
    >
      <AppText variant="label">{label}</AppText>
      {selected ? <Icon name="check" size={16} color="success" /> : null}
    </Pressable>
  );
};

type FieldInputProps = {
  field: FormField;
  value: string;
  error: string | undefined;
  disabled: boolean;
  onChange: (value: string) => void;
};

const FieldInput = ({ field, value, error, disabled, onChange }: FieldInputProps) => (
  <View style={styles.field}>
    <AppText variant="label">
      {field.label}
      {field.required ? ' (required)' : ''}
    </AppText>
    {field.type === 'select' ? (
      <View accessibilityRole="radiogroup" accessibilityLabel={field.label} style={styles.options}>
        {field.options.map((option) => (
          <OptionButton
            key={option.value}
            label={option.label}
            selected={value === option.value}
            disabled={disabled}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
    ) : (
      <TextField
        accessibilityLabel={field.label}
        keyboardType={field.type === 'number' ? 'numeric' : 'default'}
        editable={!disabled}
        value={value}
        onChangeText={onChange}
      />
    )}
    {error ? (
      <AppText variant="caption" tone="danger" accessibilityRole="alert">
        {error}
      </AppText>
    ) : null}
  </View>
);

/** The agent asks for missing parameters as a form. Nothing runs until every required field is filled and submitted. */
export const FormBlockView = ({ block, sessionId, messageId }: BlockComponentProps<FormBlock>) => {
  const { submitForm } = useSpireActions();
  const submitted = block.resolution.status === 'submitted';
  const [draft, setDraft] = useState<Values>({});
  const [errors, setErrors] = useState<Errors>({});
  const values = block.resolution.status === 'submitted' ? block.resolution.values : draft;

  const submit = () => {
    const found = validateForm(block.fields, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    submitForm(sessionId, messageId, block.id, draft);
  };

  return (
    <View style={styles.root}>
      <View style={styles.eyebrow}>
        <Icon name="edit-3" size={16} color={submitted ? 'textMuted' : 'running'} />
        <AppText variant="label" tone={submitted ? 'muted' : 'running'}>
          {submitted ? 'Details sent' : 'Details needed'}
        </AppText>
      </View>
      <View style={styles.titleGroup}>
        <AppText variant="heading">{block.title}</AppText>
        {block.description.length > 0 ? <AppText tone="muted">{block.description}</AppText> : null}
      </View>
      <View style={styles.fields}>
        {block.fields.map((field) => (
          <FieldInput
            key={field.key}
            field={field}
            value={values[field.key] ?? ''}
            error={errors[field.key]}
            disabled={submitted}
            onChange={(next) => setDraft((current) => ({ ...current, [field.key]: next }))}
          />
        ))}
      </View>
      <View style={styles.actions}>
        <Button label={block.submitLabel} variant="primary" disabled={submitted} onPress={submit} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titleGroup: { gap: spacing.xs },
  fields: { gap: spacing.lg },
  field: { gap: spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.controlBorder,
  },
  optionSelected: { borderColor: colors.success },
  optionMuted: { opacity: 0.5 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
});
