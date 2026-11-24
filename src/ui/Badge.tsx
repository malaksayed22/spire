import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from './AppText';
import type { TextTone } from './AppText';

export type BadgeTone = 'neutral' | 'running' | 'success' | 'danger';

type BadgeProps = {
  label: string;
  tone?: BadgeTone;
  mono?: boolean;
};

const toneStyle = {
  neutral: { text: 'muted', background: colors.interactive, dot: colors.textMuted },
  running: { text: 'running', background: colors.runningTint, dot: colors.running },
  success: { text: 'success', background: colors.successTint, dot: colors.success },
  danger: { text: 'danger', background: colors.dangerTint, dot: colors.danger },
} as const satisfies Record<BadgeTone, { text: TextTone; background: string; dot: string }>;

/** Status chip. Colour is never the only signal: the label always says what the state is. */
export const Badge = ({ label, tone = 'neutral', mono = false }: BadgeProps) => (
  <View style={[styles.base, { backgroundColor: toneStyle[tone].background }]}>
    <View style={[styles.dot, { backgroundColor: toneStyle[tone].dot }]} />
    <AppText variant={mono ? 'monoSmall' : 'caption'} tone={toneStyle[tone].text} numberOfLines={1}>
      {label}
    </AppText>
  </View>
);

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs + 2,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
