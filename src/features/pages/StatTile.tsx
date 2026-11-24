import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import type { TextTone } from '@/ui/AppText';

type StatTileProps = { label: string; value: string; tone?: TextTone };

/** One figure with its label. Figures are system data, so they use the mono face. */
export const StatTile = ({ label, value, tone = 'default' }: StatTileProps) => (
  <View style={styles.tile} accessibilityLabel={`${label}: ${value}`}>
    <AppText variant="caption" tone="muted">
      {label}
    </AppText>
    <AppText variant="mono" tone={tone} style={styles.value}>
      {value}
    </AppText>
  </View>
);

export const StatRow = ({ children }: { children: ReactNode }) => <View style={styles.row}>{children}</View>;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: 140,
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  value: { fontSize: 24, lineHeight: 32 },
});
