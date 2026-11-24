import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

import { formatCurrency } from '@/domain/format';
import type { CellValue, StatusTone, TableBlock, TableColumn, TableColumnKind, TableRow } from '@/domain/types';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { useTouchTargets } from '@/theme/useLayoutMode';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { RING_STYLE } from '@/ui/useFocusRing';
import { surfaceFor, useInteraction } from '@/ui/useInteraction';
import type { SurfaceSteps } from '@/ui/useInteraction';
import { webProps } from '@/ui/webProps';
import { EvidenceFigure } from './EvidenceFigure';
import { nextSort, sortRows } from './sortRows';
import type { SortState } from './sortRows';

type DataTableProps = {
  block: TableBlock;
  onAction: (actionId: string) => void;
  /** The assistant message the table belongs to. Lets a currency figure open its evidence. */
  messageId?: string;
};

/** Tall tables scroll inside this box (header stays put) instead of hiding rows behind a "Show all" button. */
const TABLE_MAX_HEIGHT = 384;
const HEADER_HEIGHT = 44;

const baseWidth = {
  text: 176,
  id: 132,
  number: 96,
  currency: 128,
  date: 116,
  status: 148,
} as const satisfies Record<TableColumnKind, number>;

/** Width of one monospaced character at the table's 12px size, plus the cell's horizontal padding. */
const MONO_CHAR_WIDTH = 7.4;
const CELL_PADDING = spacing.md * 2;
const MAX_ID_WIDTH = 288;

/** IDs and MAC addresses never wrap: their column grows to fit the longest value, within reason. */
const columnWidths = (columns: readonly TableColumn[], rows: readonly TableRow[]): Readonly<Record<string, number>> =>
  Object.fromEntries(
    columns.map((column) => {
      if (column.kind !== 'id') return [column.key, baseWidth[column.kind]];
      const longest = rows.reduce((max, row) => Math.max(max, cellText(column.kind, row.cells[column.key]).length), column.label.length);
      return [column.key, Math.min(MAX_ID_WIDTH, Math.max(baseWidth.id, Math.ceil(longest * MONO_CHAR_WIDTH) + CELL_PADDING))];
    }),
  );

const isNumeric = (kind: TableColumnKind): boolean => kind === 'number' || kind === 'currency';

const statusColor = {
  success: colors.success,
  running: colors.running,
  danger: colors.danger,
  neutral: colors.textMuted,
} as const satisfies Record<StatusTone, string>;

const cellText = (kind: TableColumnKind, value: CellValue | undefined): string => {
  if (value === undefined) return '';
  if (typeof value === 'object') return value.label;
  if (kind === 'currency' && typeof value === 'number') return formatCurrency(value);
  return String(value);
};

/** What a figure is called in the control pane: the row it sits in and the column it answers. */
const rowLabelOf = (columns: readonly TableColumn[], cells: Readonly<Record<string, CellValue>>): string => {
  const identifying = columns.find((column) => column.kind === 'id') ?? columns.find((column) => column.kind === 'text');
  return identifying ? cellText(identifying.kind, cells[identifying.key]) : '';
};

const cellSizing = (width: number): ViewStyle => ({ flexGrow: 1, flexShrink: 0, flexBasis: width, minWidth: width });

type CellProps = {
  column: TableColumn;
  width: number;
  value: CellValue | undefined;
  rowLabel: string;
  messageId: string | undefined;
};

const Cell = ({ column, width, value, rowLabel, messageId }: CellProps) => {
  const text = cellText(column.kind, value);

  const content = (): ReactNode => {
    if (typeof value === 'object') {
      return (
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: statusColor[value.tone] }]} />
          <AppText variant="label" selectable numberOfLines={2} style={styles.statusLabel}>
            {value.label}
          </AppText>
        </View>
      );
    }
    if (column.kind === 'currency') {
      return (
        <EvidenceFigure
          text={text}
          label={`${text} ${column.label.toLowerCase()}${rowLabel ? ` (${rowLabel})` : ''}`}
          messageId={messageId}
          align="end"
        />
      );
    }
    return (
      <AppText variant={column.kind === 'text' ? 'label' : 'monoSmall'} selectable numberOfLines={column.kind === 'text' ? 2 : 1}>
        {text}
      </AppText>
    );
  };

  return (
    <View
      role="cell"
      style={[styles.cell, cellSizing(width), isNumeric(column.kind) ? styles.alignEnd : styles.alignStart]}
    >
      {content()}
    </View>
  );
};

const headerSteps: SurfaceSteps = {
  rest: colors.pane,
  hover: colors.interactive,
  focus: colors.hover,
  pressed: colors.hover,
};

const INSET_RING = { ...RING_STYLE, outlineOffset: -2 };

type HeaderCellProps = { column: TableColumn; width: number; sort: SortState | null; onPress: () => void };

const HeaderCell = ({ column, width, sort, onPress }: HeaderCellProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();
  const direction = sort?.columnKey === column.key ? sort.direction : null;
  const ariaSort = direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none';

  return (
    <View role="columnheader" {...webProps({ 'aria-sort': ariaSort })} style={[styles.headerCell, cellSizing(width)]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Sort by ${column.label}`}
        onPress={onPress}
        {...handlers}
        style={({ pressed }) => [
          styles.headerButton,
          isNumeric(column.kind) && styles.headerButtonEnd,
          { backgroundColor: surfaceFor(headerSteps, { hovered, focused, pressed }) },
          ringStyle ? INSET_RING : undefined,
        ]}
      >
        <AppText variant="caption" tone={direction ? 'default' : 'muted'} numberOfLines={1}>
          {column.label}
        </AppText>
        <Icon
          name={direction === 'asc' ? 'arrow-up' : direction === 'desc' ? 'arrow-down' : 'chevrons-up'}
          size={12}
          color={direction ? 'text' : 'textMuted'}
        />
      </Pressable>
    </View>
  );
};

type ViewportProps = { label: string; header: ReactNode; body: ReactNode; minWidth: number };

/**
 * The bounded scroll area. On the web one element scrolls both ways and the header sticks to its top.
 * On native the header sits above a vertical scroller inside a horizontal one, which looks the same.
 */
const TableViewport = ({ label, header, body, minWidth }: ViewportProps) => {
  if (Platform.OS === 'web') {
    return (
      <View role="region" aria-label={label} tabIndex={0} style={styles.webViewport}>
        <View style={{ minWidth }}>
          {header}
          {body}
        </View>
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View style={{ minWidth }}>
        {header}
        <ScrollView nestedScrollEnabled style={styles.nativeBody} showsVerticalScrollIndicator>
          {body}
        </ScrollView>
      </View>
    </ScrollView>
  );
};

/**
 * Structured results degrade from prose to a sortable table. Any payload of the right shape works:
 * columns, kinds and rows come from the block, and every row stays reachable by scrolling inside the card.
 */
export const DataTable = ({ block, onAction, messageId }: DataTableProps) => {
  const [sort, setSort] = useState<SortState | null>(null);
  const sorted = useMemo(() => sortRows(block.rows, sort), [block.rows, sort]);
  const widths = useMemo(() => columnWidths(block.columns, block.rows), [block.columns, block.rows]);
  const minWidth = useMemo(() => Object.values(widths).reduce((total, width) => total + width, 0), [widths]);
  const narrow = useTouchTargets();

  const header = (
    <View role="row" style={styles.headerRow}>
      {block.columns.map((column) => (
        <HeaderCell
          key={column.key}
          column={column}
          width={widths[column.key] ?? baseWidth[column.kind]}
          sort={sort}
          onPress={() => setSort((current) => nextSort(current, column.key))}
        />
      ))}
    </View>
  );

  const body = sorted.map((row) => {
    const rowLabel = rowLabelOf(block.columns, row.cells);
    return (
      <View key={row.id} role="row" style={styles.row}>
        {block.columns.map((column) => (
          <Cell
            key={column.key}
            column={column}
            width={widths[column.key] ?? baseWidth[column.kind]}
            value={row.cells[column.key]}
            rowLabel={rowLabel}
            messageId={messageId}
          />
        ))}
      </View>
    );
  });

  return (
    <View style={styles.root}>
      <View style={styles.titleRow}>
        <AppText variant="heading" numberOfLines={2} accessibilityRole="header" style={styles.title}>
          {block.title}
        </AppText>
        <AppText variant="monoSmall" tone="muted">
          {block.rows.length} {block.rows.length === 1 ? 'row' : 'rows'}
        </AppText>
      </View>

      <View
        role="table"
        aria-label={block.title}
        {...webProps({ 'aria-rowcount': block.rows.length + 1, 'aria-colcount': block.columns.length })}
        style={styles.table}
      >
        <TableViewport label={`${block.title}, scrollable table`} header={header} body={body} minWidth={minWidth} />
      </View>

      {block.actions.length > 0 ? (
        <View style={[styles.footer, narrow && styles.footerNarrow]}>
          {block.actions.map((action, index) => (
            <Button
              key={action.id}
              label={action.label}
              variant={index === 0 ? 'primary' : 'secondary'}
              icon={index === 0 ? 'external-link' : undefined}
              iconPosition="end"
              onPress={() => onAction(action.id)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
    overflow: 'hidden',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  title: { flexShrink: 1 },
  table: { borderTopWidth: 1, borderTopColor: colors.border },
  webViewport: { maxHeight: TABLE_MAX_HEIGHT, overflow: 'auto' as unknown as 'scroll' },
  nativeBody: { maxHeight: TABLE_MAX_HEIGHT - HEADER_HEIGHT },
  headerRow: {
    flexDirection: 'row',
    height: HEADER_HEIGHT,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.pane,
    // The header stays at the top of the scroll area while the rows move under it.
    position: 'sticky' as unknown as 'relative',
    top: 0,
    zIndex: 2,
  },
  headerCell: { justifyContent: 'center' },
  headerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
  },
  headerButtonEnd: { justifyContent: 'flex-end' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cell: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  alignStart: { alignItems: 'flex-start' },
  alignEnd: { alignItems: 'flex-end' },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statusLabel: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerNarrow: { justifyContent: 'flex-start' },
});
