import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { registerBlock } from '@/features/blocks/registry';
import type { BlockComponentProps } from '@/features/blocks/registry';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Badge } from '@/ui/Badge';
import { Icon } from '@/ui/Icon';

type FacilityBookingBlock = {
  id: string;
  kind: 'facility_booking';
  room: string;
  building: string;
  start: string;
  end: string;
  capacity: number;
  status: string;
  [field: string]: unknown;
};

const facilityBookingSchema: z.ZodType<FacilityBookingBlock> = z.looseObject({
  id: z.string(),
  kind: z.literal('facility_booking'),
  room: z.string(),
  building: z.string(),
  start: z.string(),
  end: z.string(),
  capacity: z.number(),
  status: z.string(),
});

const formatWhen = (iso: string): string => {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  return at.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const statusLabel = (status: string): string => status.charAt(0).toUpperCase() + status.slice(1);

type RowProps = { label: string; value: string; mono?: boolean };

const Row = ({ label, value, mono = false }: RowProps) => (
  <View style={styles.row}>
    <AppText variant="caption" tone="muted" style={styles.label}>
      {label}
    </AppText>
    <AppText variant={mono ? 'mono' : 'body'} selectable style={styles.value}>
      {value}
    </AppText>
  </View>
);

/** A held room booking from the facilities MCP. */
export const FacilityBookingCard = ({ block }: BlockComponentProps<FacilityBookingBlock>) => (
  <View style={styles.root}>
    <View style={styles.eyebrow}>
      <Icon name="map-pin" size={16} />
      <AppText variant="label" tone="muted">
        Facility booking
      </AppText>
      <Badge label={statusLabel(block.status)} tone={block.status === 'held' ? 'running' : 'neutral'} />
    </View>
    <AppText variant="heading">{block.room}</AppText>
    <View style={styles.facts}>
      <Row label="Building" value={block.building} />
      <Row label="Starts" value={formatWhen(block.start)} mono />
      <Row label="Ends" value={formatWhen(block.end)} mono />
      <Row label="Capacity" value={`${block.capacity} people`} mono />
    </View>
  </View>
);

registerBlock('facility_booking', { component: FacilityBookingCard, schema: facilityBookingSchema });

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
  facts: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.pane },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'baseline' },
  label: { width: 96 },
  value: { flex: 1, minWidth: 160 },
});
