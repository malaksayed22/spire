import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ComponentRef } from 'react';

import type { ApprovalBlock } from '@/domain/types';
import type { ApprovalNotice } from '@/state/types';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { CodeBlock } from '@/ui/CodeBlock';
import { Icon } from '@/ui/Icon';
import { Skeleton } from '@/ui/Skeleton';
import { useFocusRing } from '@/ui/useFocusRing';
import { ApprovalDialog } from './ApprovalDialog';
import { MoneyText } from './EvidenceFigure';
import { riskIcon, riskLabel } from './approvalMeta';

type ApprovalCardProps = {
  block: ApprovalBlock;
  /** Why the last attempt did not go through, if it did not. The decision stays pending. */
  notice: ApprovalNotice | null;
  /** The password is only passed for destructive actions. */
  onDecide: (decision: 'approve' | 'decline', password?: string) => void;
  onSwitchToExecuting: () => void;
  /** The assistant message the card belongs to. Lets an amount in the facts open its evidence. */
  messageId?: string;
};

type PayloadDisclosureProps = { protocol: string; operation: string; payload: string };

const PayloadDisclosure = ({ protocol, operation, payload }: PayloadDisclosureProps) => {
  const [open, setOpen] = useState(false);
  const { ringStyle, focusHandlers } = useFocusRing();
  const text = open ? 'Hide request payload' : 'Show request payload';

  return (
    <View style={styles.disclosure}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text}
        aria-expanded={open}
        onPress={() => setOpen((current) => !current)}
        {...focusHandlers}
        style={[styles.disclosureToggle, ringStyle]}
      >
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
        <AppText variant="label" tone="muted">
          {text}
        </AppText>
      </Pressable>
      {open ? (
        <View style={styles.payload}>
          <AppText variant="monoSmall" tone="muted">
            {protocol} · {operation}
          </AppText>
          <CodeBlock code={payload} label="Request payload" />
        </View>
      ) : null}
    </View>
  );
};

/**
 * Human-in-the-loop gate. While an action is pending, a modal dialog states what will happen and holds it until a
 * person confirms. This card stays in the feed as the record, with a Review button that reopens the dialog.
 * Nothing is sent until the confirm button in the dialog is pressed.
 */
export const ApprovalCard = ({ block, notice, onDecide, onSwitchToExecuting, messageId }: ApprovalCardProps) => {
  const status = block.decision.status;
  const pending = status === 'pending';
  const [dialogOpen, setDialogOpen] = useState(pending);
  const reviewRef = useRef<ComponentRef<typeof View>>(null);
  const wasOpen = useRef(dialogOpen);
  const dialogVisible = dialogOpen && (status === 'pending' || status === 'executing');

  // A new approval halts the conversation: its dialog opens by itself.
  const [wasPending, setWasPending] = useState(pending);
  if (pending !== wasPending) {
    setWasPending(pending);
    if (pending) setDialogOpen(true);
  }

  // Closing the dialog returns focus to where it came from: the Review button (or the card once it has settled).
  useEffect(() => {
    if (wasOpen.current && !dialogVisible) {
      const target = reviewRef.current as unknown as { focus?: () => void } | null;
      target?.focus?.();
    }
    wasOpen.current = dialogVisible;
  }, [dialogVisible]);

  const cancel = () => setDialogOpen(false);

  return (
    <View style={[styles.root, pending && styles.rootPending]}>
      <View style={styles.eyebrow}>
        <Icon name={riskIcon[block.risk]} size={16} color={pending ? 'danger' : 'textMuted'} />
        <AppText variant="label" tone={pending ? 'danger' : 'muted'}>
          {pending ? `Approval required · ${riskLabel[block.risk]}` : riskLabel[block.risk]}
        </AppText>
      </View>

      <View style={styles.titleGroup}>
        <AppText variant="heading" accessibilityRole="header">
          {block.title}
        </AppText>
        <AppText tone="muted">{block.summary}</AppText>
      </View>

      <View style={styles.facts}>
        {block.facts.map((fact) => (
          <View key={fact.label} style={styles.fact}>
            <AppText variant="caption" tone="muted" style={styles.factLabel}>
              {fact.label}
            </AppText>
            <View style={styles.factValue}>
              <MoneyText text={fact.value} context={fact.label} messageId={messageId} />
            </View>
          </View>
        ))}
      </View>

      <PayloadDisclosure
        protocol={block.mutation.protocol}
        operation={block.mutation.operation}
        payload={block.mutation.payload}
      />

      {pending ? (
        <View style={styles.decision}>
          {!dialogVisible && notice?.kind === 'error' ? (
            <View style={styles.blocked} role="alert">
              <AppText tone="danger">{notice.message}</AppText>
              <AppText variant="mono" selectable tone="muted">
                {notice.correlationId}
              </AppText>
            </View>
          ) : null}
          <View style={styles.buttons}>
            <Button label="Decline" onPress={() => onDecide('decline')} />
            <Button label="Review" variant="primary" buttonRef={reviewRef} onPress={() => setDialogOpen(true)} />
          </View>
        </View>
      ) : null}

      {status === 'executing' ? (
        <View style={styles.outcome} role="status">
          <Badge label="Executing POST…" tone="running" mono />
          <Skeleton width="60%" height={12} />
        </View>
      ) : null}

      {block.decision.status === 'executed' ? (
        <View style={styles.outcome}>
          <Badge label={`Committed · ${block.decision.ledgerId}`} tone="success" mono />
          <AppText variant="caption" tone="muted">
            Recorded in the audit ledger.
          </AppText>
        </View>
      ) : null}

      {status === 'declined' ? (
        <View style={styles.outcome}>
          <Badge label="Declined · nothing was sent" tone="neutral" />
        </View>
      ) : null}

      <ApprovalDialog
        block={block}
        notice={notice}
        visible={dialogVisible}
        onCancel={cancel}
        onDecide={onDecide}
        onSwitchToExecuting={onSwitchToExecuting}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: spacing.xl,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  rootPending: { borderColor: colors.danger, borderWidth: 2 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titleGroup: { gap: spacing.xs },
  facts: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.pane,
  },
  fact: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'baseline' },
  factLabel: { width: 128 },
  factValue: { flex: 1, minWidth: 160 },
  disclosure: { gap: spacing.sm },
  disclosureToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    alignSelf: 'flex-start',
  },
  payload: { gap: spacing.sm },
  decision: { gap: spacing.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
  outcome: { gap: spacing.sm },
  blocked: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.running,
    backgroundColor: colors.runningTint,
  },
});
