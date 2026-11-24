import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import type { RunStatus, RunStep, StepStatus } from '@/domain/types';
import { colors, radius, spacing } from '@/theme/tokens';
import type { ColorName } from '@/theme/tokens';
import { useReducedMotion } from '@/theme/useReducedMotion';
import { AppText } from '@/ui/AppText';
import type { TextTone } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/Icon';

type ExecutionGraphProps = {
  steps: readonly RunStep[];
  /** Status of the answer the steps belong to: decides what to say before any step has been planned. */
  status?: RunStatus;
  /** The user asked for evidence of this answer: its steps are marked. */
  highlighted?: boolean;
};

type StepPresentation = {
  icon: IconName | null;
  iconColor: ColorName;
  ring: string;
  tone: TextTone;
  caption: (step: RunStep) => string;
};

const presentation = {
  pending: {
    icon: null,
    iconColor: 'textMuted',
    ring: colors.borderStrong,
    tone: 'muted',
    caption: () => 'Queued',
  },
  running: {
    icon: 'loader',
    iconColor: 'running',
    ring: colors.running,
    tone: 'running',
    caption: (step) => (step.tool ? 'Fetching…' : 'In progress…'),
  },
  done: { icon: 'check', iconColor: 'success', ring: colors.success, tone: 'success', caption: () => 'Done' },
  failed: { icon: 'x', iconColor: 'danger', ring: colors.danger, tone: 'danger', caption: () => 'Failed' },
  blocked: { icon: 'lock', iconColor: 'danger', ring: colors.danger, tone: 'danger', caption: () => 'Waiting for a decision' },
} as const satisfies Record<StepStatus, StepPresentation>;

const PULSE_MS = 900;

/** A gentle opacity pulse for the step that is running. Holds still when the system asks for reduced motion. */
const Pulse = ({ active, children }: { active: boolean; children: ReactNode }) => {
  const reducedMotion = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!active || reducedMotion) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: PULSE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(opacity, { toValue: 1, duration: PULSE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, reducedMotion, opacity]);

  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
};

type StepRowProps = { step: RunStep; last: boolean };

const StepRow = ({ step, last }: StepRowProps) => {
  const view = presentation[step.status];
  return (
    <View role="listitem" style={styles.row} accessible accessibilityLabel={`${step.label}: ${view.caption(step)}`}>
      <View style={styles.rail}>
        <Pulse active={step.status === 'running'}>
          <View style={[styles.marker, { borderColor: view.ring }]}>
            {view.icon ? <Icon name={view.icon} size={12} color={view.iconColor} /> : null}
          </View>
        </Pulse>
        {last ? null : <View style={[styles.connector, step.status === 'done' && styles.connectorDone]} />}
      </View>
      <View style={styles.text}>
        <AppText variant="label" tone={step.status === 'pending' ? 'muted' : 'default'}>
          {step.label}
        </AppText>
        <AppText variant="caption" tone={view.tone}>
          {view.caption(step)}
        </AppText>
      </View>
    </View>
  );
};

const emptyCopy = (status: RunStatus | undefined): string =>
  status === 'running'
    ? 'The agent is planning its steps…'
    : 'Send a prompt and every step the agent takes will appear here.';

/**
 * A vertical stepper of the agent's loop for one answer: which MCP it is calling and what state each call is in.
 * It is a polite live region, so assistive technology hears steps change without being interrupted.
 */
export const ExecutionGraph = ({ steps, status, highlighted = false }: ExecutionGraphProps) => (
  <View style={styles.root}>
    <AppText variant="heading" accessibilityRole="header">
      Execution Graph
    </AppText>
    <View
      role="list"
      aria-live="polite"
      accessibilityLabel="Execution steps"
      style={[styles.steps, highlighted && styles.highlighted]}
    >
      {steps.length === 0 ? (
        <AppText variant="caption" tone="muted">
          {emptyCopy(status)}
        </AppText>
      ) : (
        steps.map((step, index) => <StepRow key={step.id} step={step} last={index === steps.length - 1} />)
      )}
    </View>
  </View>
);

const MARKER_SIZE = 22;

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  steps: { borderRadius: radius.md },
  highlighted: { backgroundColor: colors.interactive, padding: spacing.md, borderWidth: 1, borderColor: colors.borderStrong },
  row: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: MARKER_SIZE },
  marker: {
    width: MARKER_SIZE,
    height: MARKER_SIZE,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pane,
  },
  connector: { flex: 1, width: 2, minHeight: spacing.md, backgroundColor: colors.border },
  connectorDone: { backgroundColor: colors.success },
  text: { flex: 1, minWidth: 0, paddingBottom: spacing.lg, gap: 2 },
});
