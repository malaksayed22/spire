import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DisambiguationBlock } from '@/domain/types';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { TextField } from '@/ui/TextField';
import { surfaceFor, useInteraction } from '@/ui/useInteraction';
import type { SurfaceSteps } from '@/ui/useInteraction';

type DisambiguationCardProps = {
  block: DisambiguationBlock;
  onChoose: (optionId: string) => void;
  /** Sends the user's own answer when none of the options fits. */
  onSubmitText: (text: string) => void;
};

type OptionRowProps = {
  label: string;
  detail: string;
  state: 'open' | 'chosen' | 'muted';
  onPress: () => void;
};

const optionSteps: SurfaceSteps = { rest: colors.interactive, hover: colors.hover, focus: colors.focusSurface, pressed: colors.focusSurface };

const OptionRow = ({ label, detail, state, onPress }: OptionRowProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();
  const open = state === 'open';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${detail}${state === 'chosen' ? '. Chosen' : ''}`}
      aria-disabled={!open}
      disabled={!open}
      onPress={onPress}
      {...handlers}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: surfaceFor(optionSteps, { hovered: hovered && open, focused, pressed: pressed && open }) },
        state === 'chosen' && styles.optionChosen,
        state === 'muted' && styles.optionMuted,
        ringStyle,
      ]}
    >
      <View style={styles.optionText}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="monoSmall" tone="muted">
          {detail}
        </AppText>
      </View>
      <Icon name={state === 'chosen' ? 'check' : 'chevron-right'} color={state === 'chosen' ? 'success' : 'textMuted'} />
    </Pressable>
  );
};

/** When a request is ambiguous the agent asks, instead of guessing which server or which budget. */
export const DisambiguationCard = ({ block, onChoose, onSubmitText }: DisambiguationCardProps) => {
  const { resolution } = block;
  const [answer, setAnswer] = useState('');
  const open = resolution.status === 'open';

  return (
    <View style={styles.root}>
      <View style={styles.eyebrow}>
        <Icon name="help-circle" size={16} color={resolution.status === 'open' ? 'running' : 'textMuted'} />
        <AppText variant="label" tone={resolution.status === 'open' ? 'running' : 'muted'}>
          {resolution.status === 'open' ? 'Clarification needed' : resolution.status === 'resolved' ? 'Clarified' : 'Skipped'}
        </AppText>
      </View>
      <AppText variant="heading">{block.question}</AppText>
      <View style={styles.options}>
        {block.options.map((option) => (
          <OptionRow
            key={option.id}
            label={option.label}
            detail={option.detail}
            state={
              resolution.status === 'open'
                ? 'open'
                : resolution.status === 'resolved' && resolution.optionId === option.id
                  ? 'chosen'
                  : 'muted'
            }
            onPress={() => onChoose(option.id)}
          />
        ))}
      </View>
      {block.freeText && open ? (
        <View style={styles.freeText}>
          <AppText variant="label">{block.freeText.label}</AppText>
          <TextField
            accessibilityLabel={block.freeText.label}
            placeholder={block.freeText.placeholder}
            value={answer}
            onChangeText={setAnswer}
            onSubmitEditing={() => answer.trim().length > 0 && onSubmitText(answer.trim())}
          />
          <View style={styles.freeTextActions}>
            <Button
              label="Send answer"
              variant="primary"
              disabled={answer.trim().length === 0}
              onPress={() => onSubmitText(answer.trim())}
            />
          </View>
        </View>
      ) : null}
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
  options: { gap: spacing.md },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: HIT_TARGET + 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.controlBorder,
  },
  optionChosen: { borderColor: colors.success },
  optionMuted: { opacity: 0.5 },
  optionText: { flex: 1, minWidth: 0, gap: 2 },
  freeText: { gap: spacing.sm },
  freeTextActions: { flexDirection: 'row', justifyContent: 'flex-end' },
});
