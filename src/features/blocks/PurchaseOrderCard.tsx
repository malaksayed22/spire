import { ScrollView, StyleSheet, View } from 'react-native';

import { formatMoney } from '@/domain/format';
import type { PurchaseOrderBlock } from '@/domain/types';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Badge } from '@/ui/Badge';
import type { BadgeTone } from '@/ui/Badge';
import { Icon } from '@/ui/Icon';
import { EvidenceFigure } from './EvidenceFigure';
import type { BlockComponentProps } from './registry';

const statusBadge = {
  draft: { label: 'Draft', tone: 'neutral' },
  'pending-approval': { label: 'Pending approval', tone: 'running' },
  submitted: { label: 'Submitted', tone: 'success' },
} as const satisfies Record<PurchaseOrderBlock['status'], { label: string; tone: BadgeTone }>;

const DESCRIPTION_WIDTH = 220;
const QUANTITY_WIDTH = 72;
const MONEY_WIDTH = 136;

type LinesTableProps = { block: PurchaseOrderBlock; messageId: string };

const HeaderCell = ({ label, width, end = false }: { label: string; width: number; end?: boolean }) => (
  <View role="columnheader" style={[styles.cell, end && styles.end, columnSizing(width, end)]}>
    <AppText variant="caption" tone="muted">
      {label}
    </AppText>
  </View>
);

/** The description column takes the spare width; the figure columns keep theirs. */
const columnSizing = (width: number, fixed: boolean) =>
  fixed ? { width } : { flexGrow: 1, flexBasis: width, minWidth: width };

const LinesTable = ({ block, messageId }: LinesTableProps) => (
  <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.scrollContent}>
    <View role="table" aria-label={`Lines of ${block.poNumber}`} style={styles.table}>
      <View role="row" style={styles.headerRow}>
        <HeaderCell label="Description" width={DESCRIPTION_WIDTH} />
        <HeaderCell label="Qty" width={QUANTITY_WIDTH} end />
        <HeaderCell label="Unit price" width={MONEY_WIDTH} end />
        <HeaderCell label="Line total" width={MONEY_WIDTH} end />
      </View>
      {block.lines.map((line, index) => {
        const unitPrice = formatMoney(line.unitPrice, block.currency);
        const lineTotal = formatMoney(line.quantity * line.unitPrice, block.currency);
        return (
          <View key={`${line.description}-${index}`} role="row" style={styles.row}>
            <View role="cell" style={[styles.cell, columnSizing(DESCRIPTION_WIDTH, false)]}>
              <AppText variant="label" selectable numberOfLines={2}>
                {line.description}
              </AppText>
            </View>
            <View role="cell" style={[styles.cell, styles.end, columnSizing(QUANTITY_WIDTH, true)]}>
              <AppText variant="monoSmall" selectable>
                {line.quantity}
              </AppText>
            </View>
            <View role="cell" style={[styles.cell, styles.end, columnSizing(MONEY_WIDTH, true)]}>
              <EvidenceFigure text={unitPrice} label={`${unitPrice} unit price, ${line.description}`} messageId={messageId} align="end" />
            </View>
            <View role="cell" style={[styles.cell, styles.end, columnSizing(MONEY_WIDTH, true)]}>
              <EvidenceFigure text={lineTotal} label={`${lineTotal} line total, ${line.description}`} messageId={messageId} align="end" />
            </View>
          </View>
        );
      })}
    </View>
  </ScrollView>
);

/** A draft purchase order from the procurement MCP: who it is for, what is on it, and what it costs. */
export const PurchaseOrderCard = ({ block, messageId }: BlockComponentProps<PurchaseOrderBlock>) => {
  const badge = statusBadge[block.status];
  const total = formatMoney(block.total, block.currency);
  return (
    <View style={styles.root}>
      <View style={styles.eyebrow}>
        <Icon name="shopping-cart" size={16} />
        <AppText variant="label" tone="muted">
          Purchase order
        </AppText>
        <Badge label={badge.label} tone={badge.tone} />
      </View>

      <View style={styles.titleGroup}>
        <AppText variant="mono" selectable>
          {block.poNumber}
        </AppText>
        <AppText variant="heading">{block.vendor}</AppText>
      </View>

      <LinesTable block={block} messageId={messageId} />

      <View style={styles.total}>
        <AppText variant="label" tone="muted">
          Total ({block.currency})
        </AppText>
        <EvidenceFigure text={total} label={`${total} total of ${block.poNumber}`} messageId={messageId} variant="mono" align="end" />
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
  scrollContent: { flexGrow: 1 },
  table: { flexGrow: 1 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titleGroup: { gap: spacing.xs },
  headerRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.pane,
  },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border },
  cell: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  end: { alignItems: 'flex-end' },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
});
