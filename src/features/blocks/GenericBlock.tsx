import { ScrollView, StyleSheet, View } from 'react-native';

import type { UnknownBlock } from '@/domain/types';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import type { BlockComponentProps } from './registry';

const EMPTY_VALUE = '—';
const MAX_DEPTH = 3;
const HIDDEN_KEYS: ReadonlySet<string> = new Set(['id', 'kind']);

type Primitive = string | number | boolean;

const isPrimitive = (value: unknown): value is Primitive =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** "bookingWindow" and "booking_window" become "Booking window". */
export const humanizeKey = (key: string): string => {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return spaced.length === 0 ? key : spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** Any value as readable text. Never "undefined" and never "[object Object]". */
export const formatGenericValue = (value: unknown, depth = 0): string => {
  if (value === null || value === undefined) return EMPTY_VALUE;
  if (isPrimitive(value)) {
    const text = String(value);
    return text.length === 0 ? EMPTY_VALUE : text;
  }
  if (depth >= MAX_DEPTH) return EMPTY_VALUE;
  if (Array.isArray(value)) {
    const parts = value.map((item) => formatGenericValue(item, depth + 1));
    return parts.length === 0 ? EMPTY_VALUE : parts.join(', ');
  }
  if (isRecord(value)) {
    const parts = Object.entries(value).map(([key, inner]) => `${humanizeKey(key)}: ${formatGenericValue(inner, depth + 1)}`);
    return parts.length === 0 ? EMPTY_VALUE : parts.join('; ');
  }
  return EMPTY_VALUE;
};

const isRecordList = (value: unknown): value is readonly Record<string, unknown>[] =>
  Array.isArray(value) && value.length > 0 && value.every(isRecord);

type Field = { key: string; value: unknown };

const fieldsOf = (block: UnknownBlock): readonly Field[] =>
  Object.entries(block)
    .filter(([key]) => !HIDDEN_KEYS.has(key))
    .map(([key, value]) => ({ key, value }));

const columnsOf = (rows: readonly Record<string, unknown>[]): readonly string[] => {
  const keys: string[] = [];
  rows.forEach((row) => Object.keys(row).forEach((key) => (keys.includes(key) ? undefined : keys.push(key))));
  return keys;
};

const COLUMN_WIDTH = 140;

type RecordTableProps = { rows: readonly Record<string, unknown>[] };

const RecordTable = ({ rows }: RecordTableProps) => {
  const columns = columnsOf(rows);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View role="table">
        <View role="row" style={styles.tableHeader}>
          {columns.map((column) => (
            <View key={column} role="columnheader" style={styles.tableCell}>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {humanizeKey(column)}
              </AppText>
            </View>
          ))}
        </View>
        {rows.map((row, index) => (
          <View key={index} role="row" style={styles.tableRow}>
            {columns.map((column) => (
              <View key={column} role="cell" style={styles.tableCell}>
                <AppText variant="monoSmall" selectable numberOfLines={2}>
                  {formatGenericValue(row[column])}
                </AppText>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

/**
 * The fallback for any block kind this client has no component for: a labelled key/value list,
 * with arrays of records shown as a table. It renders whatever it is given and never throws.
 */
export const GenericBlock = ({ block }: BlockComponentProps) => {
  const fields = fieldsOf(block);
  const scalars = fields.filter((field) => !isRecordList(field.value));
  const tables = fields.filter((field) => isRecordList(field.value));

  return (
    <View style={styles.root}>
      <View style={styles.eyebrow}>
        <Icon name="box" size={16} />
        <AppText variant="label" tone="muted">
          {humanizeKey(block.kind)}
        </AppText>
      </View>

      {scalars.length > 0 ? (
        <View style={styles.list}>
          {scalars.map((field) => (
            <View key={field.key} style={styles.item}>
              <AppText variant="caption" tone="muted" style={styles.itemLabel}>
                {humanizeKey(field.key)}
              </AppText>
              <AppText variant="mono" selectable style={styles.itemValue}>
                {formatGenericValue(field.value)}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {tables.map((field) =>
        isRecordList(field.value) ? (
          <View key={field.key} style={styles.tableGroup}>
            <AppText variant="label">{humanizeKey(field.key)}</AppText>
            <RecordTable rows={field.value} />
          </View>
        ) : null,
      )}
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
  list: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.pane },
  item: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'baseline' },
  itemLabel: { width: 128 },
  itemValue: { flex: 1, minWidth: 160 },
  tableGroup: { gap: spacing.sm },
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.pane },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  tableCell: { width: COLUMN_WIDTH, minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
