import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';

export type PageTableColumn<Row> = {
  key: string;
  header: string;
  width: number;
  align?: 'start' | 'end';
  render: (row: Row) => ReactNode;
};

type PageTableProps<Row> = {
  /** Accessible name of the table. */
  label: string;
  columns: readonly PageTableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
};

/** A plain read-out table with real table semantics. It scrolls sideways inside its frame instead of overflowing the page. */
export const PageTable = <Row,>({ label, columns, rows, rowKey }: PageTableProps<Row>) => {
  const minWidth = columns.reduce((sum, column) => sum + column.width, 0);
  return (
    <View style={styles.root}>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.fill}>
        <View role="table" aria-label={label} style={[styles.fill, { minWidth }]}>
          <View role="row" style={styles.headerRow}>
            {columns.map((column) => (
              <View
                key={column.key}
                role="columnheader"
                style={[
                  styles.headerCell,
                  { flexBasis: column.width, flexGrow: column.width },
                  column.align === 'end' && styles.alignEnd,
                ]}
              >
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {column.header}
                </AppText>
              </View>
            ))}
          </View>
          {rows.map((row) => (
            <View key={rowKey(row)} role="row" style={styles.row}>
              {columns.map((column) => (
                <View
                  key={column.key}
                  role="cell"
                  style={[
                    styles.cell,
                    { flexBasis: column.width, flexGrow: column.width },
                    column.align === 'end' && styles.alignEnd,
                  ]}
                >
                  {column.render(row)}
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  root: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.pane,
  },
  headerCell: { flexShrink: 0, minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border },
  cell: {
    flexShrink: 0,
    minHeight: 56,
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  alignEnd: { alignItems: 'flex-end' },
});
