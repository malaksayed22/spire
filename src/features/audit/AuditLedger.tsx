import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';

import type { AuditCall } from '@/contract/api';
import { surfaceColor } from '@/features/chrome/surface';
import { useSpireActions, useSpireSelector } from '@/state/SpireProvider';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { useFocusRing } from '@/ui/useFocusRing';
import { LedgerEntryRow } from './LedgerEntryRow';
import type { AuditSubject } from './useAuditSubject';

type LedgerFilter = 'all' | 'changes';

const filters = [
  { id: 'all', label: 'All calls' },
  { id: 'changes', label: 'Changes only' },
] as const satisfies readonly { id: LedgerFilter; label: string }[];

const TERMINAL_MAX_HEIGHT = 320;

type FilterTabProps = { label: string; selected: boolean; onPress: () => void };

const FilterTab = ({ label, selected, onPress }: FilterTabProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  return (
    <Pressable
      role="tab"
      accessibilityLabel={label}
      aria-selected={selected}
      onPress={onPress}
      {...focusHandlers}
      style={({ hovered, pressed }) => [
        styles.tab,
        { backgroundColor: surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }, selected) },
        ringStyle,
      ]}
    >
      <AppText variant="caption" tone={selected ? 'default' : 'muted'}>
        {label}
      </AppText>
    </Pressable>
  );
};

type AuditLedgerProps = { subject: AuditSubject };

/**
 * The immutable audit ledger: a read-only terminal of every call the agent made for this user, oldest at the top and
 * newest at the bottom. The lines come from the server's append-only store, and the closing line reports whether the
 * server could verify the hash chain.
 */
export const AuditLedger = ({ subject }: AuditLedgerProps) => {
  const ledger = useSpireSelector((state) => state.ledger);
  const verification = useSpireSelector((state) => state.verification);
  const { verifyLedger } = useSpireActions();
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const scroller = useRef<ScrollViewInstance>(null);

  // The store holds the server's list (newest first) followed by entries streamed in later, so order it here:
  // oldest at the top, newest at the bottom.
  const chronological = useMemo<readonly AuditCall[]>(
    () => [...ledger].sort((a, b) => a.ts.localeCompare(b.ts) || a.id.localeCompare(b.id)),
    [ledger],
  );
  const visible = useMemo<readonly AuditCall[]>(
    () => (filter === 'changes' ? chronological.filter((entry) => entry.access === 'write') : chronological),
    [chronological, filter],
  );

  // The server holds the chain, so the server verifies it: on open, and again whenever an entry is added.
  useEffect(() => {
    void verifyLedger();
  }, [ledger.length, verifyLedger]);

  // Newest at the bottom: keep it in view as lines arrive.
  useEffect(() => {
    scroller.current?.scrollToEnd({ animated: false });
  }, [visible.length, verification]);

  const verdict =
    verification === null ? 'checking' : verification.intact ? 'verified' : 'failed';

  return (
    <View style={styles.root}>
      <AppText variant="heading" accessibilityRole="header">
        Immutable Audit Ledger
      </AppText>

      <View role="tablist" accessibilityLabel="Ledger filter" style={styles.tabs}>
        {filters.map((option) => (
          <FilterTab
            key={option.id}
            label={option.label}
            selected={filter === option.id}
            onPress={() => {
              setFilter(option.id);
              setOpenId(null);
            }}
          />
        ))}
      </View>

      <View style={styles.terminal}>
        <ScrollView
          ref={scroller}
          style={styles.scroller}
          nestedScrollEnabled
          role="log"
          aria-live="polite"
          accessibilityLabel="Audit ledger"
        >
          {visible.length === 0 ? (
            <View style={styles.empty}>
              <AppText variant="monoSmall" tone="muted">
                {filter === 'changes' ? 'No changes have been made yet.' : 'No calls recorded yet.'}
              </AppText>
            </View>
          ) : (
            visible.map((entry) => (
              <LedgerEntryRow
                key={entry.id}
                entry={entry}
                open={openId === entry.id}
                highlighted={subject.evidence !== null && subject.ownsLedgerEntry(entry)}
                onToggle={() => setOpenId((current) => (current === entry.id ? null : entry.id))}
              />
            ))
          )}
          {visible.length > 0 && verdict === 'verified' ? (
            <View style={styles.verdict}>
              <AppText variant="monoSmall" tone="success">
                Ledger commit verified
              </AppText>
            </View>
          ) : null}
          {visible.length > 0 && verdict === 'failed' ? (
            <View style={styles.verdict}>
              <AppText variant="monoSmall" tone="danger">
                Ledger verification failed
              </AppText>
            </View>
          ) : null}
          {visible.length > 0 && verdict === 'checking' ? (
            <View style={styles.verdict}>
              <AppText variant="monoSmall" tone="muted">
                Verifying ledger…
              </AppText>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  tabs: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  tab: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  terminal: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.terminal,
    overflow: 'hidden',
  },
  scroller: { maxHeight: TERMINAL_MAX_HEIGHT },
  empty: { padding: spacing.md },
  verdict: { minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.md },
});
