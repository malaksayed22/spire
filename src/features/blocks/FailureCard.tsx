import { StyleSheet, View } from 'react-native';

import type { FailureBlock } from '@/domain/types';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';

type FailureCardProps = {
  block: FailureBlock;
  onRetry: () => void;
};

/** A failed run, explained in plain language: which step failed, what to do next, and a reference to quote to support. Never a stack trace or raw error text. */
export const FailureCard = ({ block, onRetry }: FailureCardProps) => (
  <View style={styles.root}>
    <View style={styles.eyebrow}>
      <Icon name="alert-triangle" size={16} color="danger" />
      <AppText variant="label" tone="danger">
        Something did not work
      </AppText>
    </View>
    <View style={styles.text}>
      <AppText variant="heading">{block.title}</AppText>
      <AppText tone="muted">{block.detail}</AppText>
    </View>
    <View style={styles.facts}>
      {block.step ? (
        <View style={styles.fact}>
          <AppText variant="caption" tone="muted" style={styles.factLabel}>
            Failed step
          </AppText>
          <AppText variant="label" style={styles.factValue}>
            {block.step}
          </AppText>
        </View>
      ) : null}
      <View style={styles.fact}>
        <AppText variant="caption" tone="muted" style={styles.factLabel}>
          What you can do
        </AppText>
        <AppText style={styles.factValue}>{block.advice}</AppText>
      </View>
      <View style={styles.fact}>
        <AppText variant="caption" tone="muted" style={styles.factLabel}>
          Reference
        </AppText>
        <AppText variant="mono" selectable style={styles.factValue}>
          {block.correlationId}
        </AppText>
      </View>
    </View>
    {block.retry ? (
      <View style={styles.actions}>
        <Button label="Retry" icon="refresh-cw" onPress={onRetry} />
      </View>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  root: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerTint,
  },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  text: { gap: spacing.xs },
  facts: { gap: spacing.md },
  fact: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'baseline' },
  factLabel: { width: 112 },
  factValue: { flex: 1, minWidth: 160 },
  actions: { flexDirection: 'row' },
});
