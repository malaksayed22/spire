import { StyleSheet, View } from 'react-native';

import type { ApiError } from '@/api/errors';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/Icon';
import { Skeleton } from '@/ui/Skeleton';

type SkeletonShape = 'cards' | 'rows' | 'table' | 'stats';

const repeat = (count: number): readonly number[] => Array.from({ length: count }, (_, index) => index);

type PageSkeletonProps = { shape: SkeletonShape; label: string };

/** Placeholder shaped like the content that is loading; the container carries the accessible "Loading" label. */
export const PageSkeleton = ({ shape, label }: PageSkeletonProps) => (
  <View accessibilityRole="progressbar" accessibilityLabel={label} aria-busy style={styles.skeleton}>
    {shape === 'stats' ? (
      <View style={styles.statRow}>
        {repeat(3).map((index) => (
          <View key={index} style={styles.statTile}>
            <Skeleton width={72} height={12} />
            <Skeleton width={48} height={28} />
          </View>
        ))}
      </View>
    ) : null}
    {shape === 'cards' ? (
      <View style={styles.cardGrid}>
        {repeat(2).map((index) => (
          <View key={index} style={styles.cardSkeleton}>
            <Skeleton width="55%" height={16} />
            <Skeleton width="90%" />
            <Skeleton width="100%" height={48} />
            <View style={styles.buttonRow}>
              <Skeleton width={72} height={36} />
              <Skeleton width={72} height={36} />
            </View>
          </View>
        ))}
      </View>
    ) : null}
    {shape === 'rows' ? (
      <View style={styles.panel}>
        {repeat(4).map((index) => (
          <View key={index} style={styles.rowSkeleton}>
            <View style={styles.rowText}>
              <Skeleton width="60%" height={16} />
              <Skeleton width="35%" />
            </View>
            <Skeleton width={72} height={22} />
            <Skeleton width={120} height={36} />
          </View>
        ))}
      </View>
    ) : null}
    {shape === 'table' ? (
      <View style={styles.panel}>
        <Skeleton height={36} />
        {repeat(8).map((index) => (
          <View key={index} style={styles.tableRowSkeleton}>
            <Skeleton width="18%" />
            <Skeleton width="14%" />
            <Skeleton width="24%" />
            <Skeleton width="12%" />
            <Skeleton width="14%" height={20} />
          </View>
        ))}
      </View>
    ) : null}
  </View>
);

type EmptyStateProps = {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
};

/** What is empty, why it matters, and the one thing to do next. */
export const EmptyState = ({ icon, title, body, action }: EmptyStateProps) => (
  <View style={styles.state}>
    <Icon name={icon} size={24} />
    <AppText variant="heading">{title}</AppText>
    <AppText tone="muted" style={styles.stateText}>
      {body}
    </AppText>
    {action ? <Button label={action.label} onPress={action.onPress} /> : null}
  </View>
);

const HEADLINES: Readonly<Record<string, string>> = {
  network_error: 'The server could not be reached',
  invalid_payload: 'The server sent data this app could not read',
};

type ErrorStateProps = { error: ApiError; what: string; onRetry: () => void };

/** What happened, what to do, a retry, and the reference to quote for support. */
export const ErrorState = ({ error, what, onRetry }: ErrorStateProps) => (
  <View style={styles.state} accessibilityRole="alert">
    <Icon name="alert-triangle" size={24} color="danger" />
    <AppText variant="heading">{HEADLINES[error.code] ?? `${what} could not be loaded`}</AppText>
    <AppText tone="muted" style={styles.stateText}>
      {error.message} Try again, and if it keeps failing quote this reference to support.
    </AppText>
    <AppText variant="mono" selectable>
      {error.correlationId}
    </AppText>
    <Button label="Retry" icon="refresh-cw" onPress={onRetry} />
  </View>
);

const styles = StyleSheet.create({
  skeleton: { gap: spacing.lg },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  statTile: {
    flexGrow: 1,
    flexBasis: 140,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  cardSkeleton: {
    flexGrow: 1,
    flexBasis: 300,
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  buttonRow: { flexDirection: 'row', gap: spacing.sm },
  panel: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  rowSkeleton: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  rowText: { flex: 1, gap: spacing.sm },
  tableRowSkeleton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  state: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xxl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  stateText: { textAlign: 'center', maxWidth: 460 },
});
