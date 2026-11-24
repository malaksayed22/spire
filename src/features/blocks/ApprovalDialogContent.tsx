import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ApprovalBlock } from '@/domain/types';
import type { ApprovalNotice } from '@/state/types';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { CodeBlock } from '@/ui/CodeBlock';
import { Icon } from '@/ui/Icon';
import { Skeleton } from '@/ui/Skeleton';
import { TextField } from '@/ui/TextField';
import { useFocusRing } from '@/ui/useFocusRing';
import { riskIcon, riskLabel, summarizeApproval } from './approvalMeta';

export type ApprovalDialogProps = {
  block: ApprovalBlock;
  notice: ApprovalNotice | null;
  /** Whether the dialog is showing. */
  visible: boolean;
  /** Closes the dialog without sending anything. The approval stays pending. */
  onCancel: () => void;
  /** The password is only passed for destructive actions. */
  onDecide: (decision: 'approve' | 'decline', password?: string) => void;
  onSwitchToExecuting: () => void;
};

export const dialogIds = (blockId: string) => ({
  title: `approval-title-${blockId}`,
  description: `approval-description-${blockId}`,
});

type SummaryRowProps = { label: string; children: string };

const SummaryRow = ({ label, children }: SummaryRowProps) => (
  <View style={styles.summaryRow}>
    <AppText variant="caption" tone="muted" style={styles.summaryLabel}>
      {label}
    </AppText>
    <AppText variant="mono" selectable style={styles.summaryValue}>
      {children}
    </AppText>
  </View>
);

const PayloadToggle = ({ block }: { block: ApprovalBlock }) => {
  const [open, setOpen] = useState(false);
  const { ringStyle, focusHandlers } = useFocusRing();
  const text = open ? 'Hide request payload' : 'Show request payload';
  return (
    <View style={styles.payloadGroup}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text}
        aria-expanded={open}
        onPress={() => setOpen((current) => !current)}
        {...focusHandlers}
        style={[styles.payloadToggle, ringStyle]}
      >
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
        <AppText variant="label" tone="muted">
          {text}
        </AppText>
      </Pressable>
      {open ? (
        <View style={styles.payload}>
          <AppText variant="monoSmall" tone="muted">
            {block.mutation.protocol} · {block.mutation.operation}
          </AppText>
          <CodeBlock code={block.mutation.payload} label="Request payload" />
        </View>
      ) : null}
    </View>
  );
};

/**
 * What the confirmation dialog says: the action, the target and the amount, then the controls.
 * The dialog shell (modal on native, an alertdialog portal on the web) wraps this.
 */
export const ApprovalDialogContent = ({ block, notice, onCancel, onDecide, onSwitchToExecuting }: ApprovalDialogProps) => {
  const [password, setPassword] = useState('');
  const ids = dialogIds(block.id);
  const summary = summarizeApproval(block);
  const destructive = block.risk === 'destructive';
  const executing = block.decision.status === 'executing';
  const needsPassword = destructive && password.length === 0;

  return (
    <View style={styles.root}>
      <View style={styles.eyebrow}>
        <Icon name={riskIcon[block.risk]} size={18} color="danger" />
        <AppText variant="label" tone="danger">
          {`Approval required · ${riskLabel[block.risk]}`}
        </AppText>
      </View>

      <View style={styles.heading}>
        <AppText variant="title" nativeID={ids.title} accessibilityRole="header">
          {block.title}
        </AppText>
        <AppText tone="muted" nativeID={ids.description}>
          {`${block.summary} Nothing is sent to the system of record until you confirm.`}
        </AppText>
      </View>

      <View style={styles.summary}>
        <SummaryRow label="ACTION">{summary.action}</SummaryRow>
        <SummaryRow label="TARGET">{summary.target}</SummaryRow>
        <SummaryRow label="AMOUNT">{summary.amount}</SummaryRow>
      </View>

      {summary.details.length > 0 ? (
        <View style={styles.details}>
          {summary.details.map((fact) => (
            <View key={fact.label} style={styles.detail}>
              <AppText variant="caption" tone="muted" style={styles.summaryLabel}>
                {fact.label}
              </AppText>
              <AppText variant="mono" selectable style={styles.summaryValue}>
                {fact.value}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      <PayloadToggle block={block} />

      {destructive ? (
        <View style={styles.field}>
          <AppText variant="label">Confirm your password</AppText>
          <TextField
            accessibilityLabel="Confirm your password"
            secureTextEntry
            autoComplete="current-password"
            editable={!executing}
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => !needsPassword && !executing && onDecide('approve', password)}
          />
          {notice?.kind === 'invalid_credentials' ? (
            <AppText variant="caption" tone="danger" role="alert">
              {notice.message}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {notice?.kind === 'read_only' ? (
        <View style={styles.blocked} role="alert">
          <AppText variant="label" tone="running">
            Read-only mode
          </AppText>
          <AppText tone="muted">
            Nothing was sent. This identity is in Read-only mode, so changes to a system of record are refused.
          </AppText>
          <View style={styles.buttons}>
            <Button label="Switch to Executing mode" onPress={onSwitchToExecuting} />
          </View>
        </View>
      ) : null}

      {notice?.kind === 'error' ? (
        <View style={styles.blocked} role="alert">
          <AppText tone="danger">{notice.message}</AppText>
          <AppText variant="mono" selectable tone="muted">
            {notice.correlationId}
          </AppText>
        </View>
      ) : null}

      {executing ? (
        <View style={styles.executing} role="status">
          <Badge label="Executing POST…" tone="running" mono />
          <Skeleton width="60%" height={12} />
        </View>
      ) : null}

      <View style={styles.buttons}>
        <Button label="Cancel" onPress={onCancel} disabled={executing} />
        <Button
          label={block.confirmLabel}
          variant={destructive ? 'danger' : 'primary'}
          disabled={needsPassword || executing}
          disabledReason={
            executing ? 'Sending' : needsPassword ? 'Enter your password to confirm this destructive action' : undefined
          }
          onPress={() => onDecide('approve', destructive ? password : undefined)}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heading: { gap: spacing.xs },
  summary: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.terminal,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'baseline' },
  summaryLabel: { width: 88, letterSpacing: 0.8 },
  summaryValue: { flex: 1, minWidth: 160 },
  details: { gap: spacing.sm },
  detail: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'baseline' },
  payloadGroup: { gap: spacing.sm },
  payloadToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, alignSelf: 'flex-start' },
  payload: { gap: spacing.sm },
  field: { gap: spacing.xs },
  blocked: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.running,
    backgroundColor: colors.runningTint,
  },
  executing: { gap: spacing.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
});
