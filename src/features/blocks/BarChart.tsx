import { StyleSheet, View } from 'react-native';

import { formatCurrency } from '@/domain/format';
import type { ChartBar, ChartBlock, StatusTone } from '@/domain/types';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { EvidenceFigure } from './EvidenceFigure';

type BarChartProps = {
  block: ChartBlock;
  /** The assistant message the chart belongs to. Lets a currency value open its evidence. */
  messageId?: string;
};

const toneColor = {
  neutral: colors.series,
  running: colors.running,
  success: colors.success,
  danger: colors.danger,
} as const satisfies Record<StatusTone, string>;

const isCurrency = (unit: string): boolean => unit === 'USD';

const formatValue = (unit: string, value: number): string => (isCurrency(unit) ? formatCurrency(value) : String(value));

/**
 * A tone is a state signal (amber running, green fine, red needs a human), so it only colours bars
 * when the bars differ from each other. A series where every bar carries the same tone is plain data
 * and uses the neutral series colour: a whole chart of exposure figures is not an alarm.
 */
export const barColor = (bar: ChartBar, bars: readonly ChartBar[]): string => {
  const differs = bars.some((other) => other.tone !== bar.tone);
  return differs ? toneColor[bar.tone] : colors.series;
};

export const BarChart = ({ block, messageId }: BarChartProps) => {
  const max = Math.max(...block.bars.map((bar) => bar.value), 1);
  const summary = block.bars.map((bar) => `${bar.label} ${formatValue(block.unit, bar.value)}`).join(', ');

  return (
    <View role="figure" aria-label={`${block.title}: ${summary}`} style={styles.root}>
      <AppText variant="heading" accessibilityRole="header">
        {block.title}
      </AppText>
      <View style={styles.bars}>
        {block.bars.map((bar) => (
          <View key={bar.label} style={styles.row}>
            <AppText variant="label" numberOfLines={1} style={styles.label}>
              {bar.label}
            </AppText>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(bar.value / max) * 100}%`, backgroundColor: barColor(bar, block.bars) }]} />
            </View>
            <View style={styles.value}>
              {isCurrency(block.unit) ? (
                <EvidenceFigure
                  text={formatValue(block.unit, bar.value)}
                  label={`${formatValue(block.unit, bar.value)} ${bar.label}`}
                  messageId={messageId}
                  align="end"
                />
              ) : (
                <AppText variant="monoSmall" selectable>
                  {formatValue(block.unit, bar.value)}
                </AppText>
              )}
            </View>
          </View>
        ))}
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
  bars: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { width: 120 },
  track: { flex: 1, height: 10, borderRadius: radius.pill, backgroundColor: colors.pane, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  value: { minWidth: 88, alignItems: 'flex-end' },
});
