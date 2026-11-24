import { StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';

import type { BlockKind } from '@/domain/types';
import { colors, radius, spacing } from '@/theme/tokens';
import { Skeleton } from '@/ui/Skeleton';
import { webProps } from '@/ui/webProps';

type ResponseSkeletonProps = { expects: BlockKind };

const ROW_COUNT = 4;
const CHART_BARS = ['88%', '64%', '41%', '26%'] as const;

type ShapeProps = { label: string; children: ReactNode };

/** Marks the placeholder as busy for assistive tech, with a name that says what is on its way. */
const Shape = ({ label, children }: ShapeProps) => (
  <View role="group" aria-label={label} {...webProps({ 'aria-busy': true })} style={styles.card}>
    {children}
  </View>
);

/** The outline of a table card: title, a header row, and rows of cells. */
const TableShape = () => (
  <Shape label="Loading table">
    <Skeleton width="42%" height={16} />
    <View style={styles.table}>
      <View style={styles.tableHeader}>
        {[28, 16, 18, 12, 20].map((width, index) => (
          <Skeleton key={index} width={`${width}%`} height={10} />
        ))}
      </View>
      {Array.from({ length: ROW_COUNT }, (_, index) => (
        <View key={index} style={styles.tableRow}>
          <Skeleton width="28%" />
          <Skeleton width="16%" />
          <Skeleton width="18%" />
          <Skeleton width="12%" />
          <Skeleton width="20%" />
        </View>
      ))}
    </View>
    <View style={styles.footer}>
      <Skeleton width={128} height={44} />
    </View>
  </Shape>
);

/** The outline of a chart: a title over a frame of horizontal bars. */
const ChartShape = () => (
  <Shape label="Loading chart">
    <Skeleton width="36%" height={16} />
    <View style={styles.chart}>
      {CHART_BARS.map((width) => (
        <View key={width} style={styles.chartRow}>
          <Skeleton width={96} height={10} />
          <Skeleton width={width} height={10} />
        </View>
      ))}
    </View>
  </Shape>
);

/** The outline of a record card (purchase order): heading, a few lines, a total. */
const CardShape = () => (
  <Shape label="Loading card">
    <Skeleton width={120} height={12} />
    <Skeleton width="38%" height={16} />
    <Skeleton width="56%" />
    <View style={styles.cardLines}>
      <Skeleton width="86%" />
      <Skeleton width="72%" />
    </View>
    <View style={styles.cardTotal}>
      <Skeleton width={72} height={12} />
      <Skeleton width={96} height={16} />
    </View>
  </Shape>
);

const ApprovalShape = () => (
  <Shape label="Loading approval">
    <Skeleton width="48%" height={16} />
    <Skeleton width="86%" />
    <Skeleton width="70%" />
    <View style={styles.buttons}>
      <Skeleton width={96} height={44} />
      <Skeleton width={128} height={44} />
    </View>
  </Shape>
);

const OptionsShape = () => (
  <Shape label="Loading options">
    <Skeleton width="60%" height={16} />
    <Skeleton height={56} />
    <Skeleton height={56} />
  </Shape>
);

const TextShape = () => (
  <Shape label="Loading answer">
    <Skeleton width="94%" />
    <Skeleton width="78%" />
    <Skeleton width="52%" />
  </Shape>
);

/** Draws the outline of the answer that is on its way, so waiting feels shorter than a spinner. */
export const ResponseSkeleton = ({ expects }: ResponseSkeletonProps) => {
  switch (expects) {
    case 'table':
      return <TableShape />;
    case 'chart':
      return <ChartShape />;
    case 'approval':
      return <ApprovalShape />;
    case 'disambiguation':
    case 'form':
      return <OptionsShape />;
    case 'purchase_order':
      return <CardShape />;
    default:
      return <TextShape />;
  }
};

const styles = StyleSheet.create({
  card: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  table: { gap: spacing.md },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between' },
  footer: { alignItems: 'flex-end' },
  chart: { gap: spacing.lg },
  chartRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardLines: { gap: spacing.md },
  cardTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
