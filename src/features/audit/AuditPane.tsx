import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChromeButton } from '@/features/chrome/ChromeButton';
import { surfaceColor } from '@/features/chrome/surface';
import { useDomAttributes } from '@/features/chrome/useDomAttributes';
import { useShell } from '@/features/shell/ShellProvider';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';
import { AuditLedger } from './AuditLedger';
import { ExecutionGraph } from './ExecutionGraph';
import { GroundingSources } from './GroundingSources';
import { RawEventsView } from './RawEventsView';
import { SourceList } from './SourceList';
import { useAuditSubject } from './useAuditSubject';

const RAW_TOGGLE_LABEL = 'Raw event view';

type RawToggleProps = { on: boolean; onToggle: () => void };

/** The `</>` switch in the header: swaps the body between the readable sections and the raw stream events. */
const RawToggle = ({ on, onToggle }: RawToggleProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const title = on ? 'Show the readable view' : 'Show raw stream events';
  const domRef = useDomAttributes({ title });
  return (
    <Pressable
      ref={domRef}
      role="switch"
      aria-checked={on}
      accessibilityLabel={RAW_TOGGLE_LABEL}
      accessibilityHint={title}
      onPress={onToggle}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        styles.rawToggle,
        { backgroundColor: surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }, on) },
        ringStyle,
      ]}
    >
      {({ hovered }) => <Icon name="code" size={20} color={on || hovered ? 'text' : 'textMuted'} />}
    </Pressable>
  );
};

type EvidenceBannerProps = { label: string; found: boolean; onClear: () => void };

const EvidenceBanner = ({ label, found, onClear }: EvidenceBannerProps) => (
  <View role="status" style={styles.banner}>
    <View style={styles.bannerText}>
      <AppText variant="label">Evidence for {label}</AppText>
      <AppText variant="caption" tone="muted">
        {found
          ? 'Its steps, ledger lines and sources are marked below.'
          : 'That answer is no longer on this device, so nothing is marked.'}
      </AppText>
    </View>
    <Button label="Clear" compact onPress={onClear} />
  </View>
);

/**
 * Right plane, titled "Run settings" and described as the Control and Audit Plane: how the answer was produced
 * (Execution Graph), what was called (Immutable Audit Ledger) and what it is grounded in (Grounding Sources).
 * Closing it hides the pane only: the run and its logging carry on.
 */
export const AuditPane = () => {
  const insets = useSafeAreaInsets();
  const { closeRight, evidence: requested, clearEvidence, graphRequest } = useShell();
  const subject = useAuditSubject();
  // The raw view is switched off whenever something asks for the graph (a new request number), without an effect.
  const [rawView, setRawView] = useState({ on: false, atRequest: graphRequest });
  const raw = rawView.on && rawView.atRequest === graphRequest;
  const scroller = useRef<ScrollViewInstance>(null);
  const graphTop = useRef(0);
  const message = subject.message;
  const showingEvidence = subject.evidence !== null;

  // "Show execution graph" and "evidence" both bring the graph into view, in the readable view.
  useEffect(() => {
    if (graphRequest === 0) return;
    const frame = requestAnimationFrame(() => scroller.current?.scrollTo({ y: Math.max(graphTop.current - spacing.md, 0), animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [graphRequest]);

  return (
    <View role="complementary" accessibilityLabel="Control and audit plane" style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.titles}>
          <AppText variant="heading" accessibilityRole="header">
            Run settings
          </AppText>
          <AppText variant="caption" tone="muted">
            Control & Audit Plane
          </AppText>
        </View>
        <RawToggle on={raw} onToggle={() => setRawView({ on: !raw, atRequest: graphRequest })} />
        <ChromeButton
          icon="x"
          label="Close Run settings pane"
          tooltip="Close the Run settings pane"
          shortcut="rightPane"
          onPress={closeRight}
        />
      </View>

      <ScrollView ref={scroller} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        {requested ? <EvidenceBanner label={requested.label} found={showingEvidence} onClear={clearEvidence} /> : null}

        {raw ? (
          <RawEventsView messageId={message?.id} />
        ) : (
          <>
            <View
              onLayout={(event) => {
                graphTop.current = event.nativeEvent.layout.y;
              }}
            >
              <ExecutionGraph steps={message?.steps ?? []} status={message?.status} highlighted={showingEvidence} />
            </View>
            <View style={styles.divider} />
            <AuditLedger subject={subject} />
            <View style={styles.divider} />
            <GroundingSources />
            <View style={styles.divider} />
            <SourceList citations={message?.citations ?? []} highlighted={showingEvidence} />
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: colors.pane },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 64,
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  titles: { flex: 1, minWidth: 0 },
  rawToggle: {
    width: HIT_TARGET,
    height: HIT_TARGET,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { gap: spacing.xl, padding: spacing.xl },
  divider: { height: 1, backgroundColor: colors.border },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.raised,
  },
  bannerText: { flex: 1, minWidth: 0, gap: 2 },
});
