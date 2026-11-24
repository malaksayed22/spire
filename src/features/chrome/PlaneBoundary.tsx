import { Component, useSyncExternalStore } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';

export type PlaneName = 'left' | 'centre' | 'right';

const planeLabels = {
  left: 'Session Memory',
  centre: 'Conversation',
  right: 'Run settings',
} as const satisfies Record<PlaneName, string>;

/*
 * End-to-end test hook. Only registered when the bundle was built with EXPO_PUBLIC_E2E=1.
 * `window.__spireCrash('right')` makes that plane throw while rendering, so a test can prove the other two keep working.
 */

const crashed = new Set<PlaneName>();
const listeners = new Set<() => void>();
let crashSnapshot = '';

const notify = (): void => {
  crashSnapshot = [...crashed].sort().join(',');
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const isPlaneName = (value: unknown): value is PlaneName => value === 'left' || value === 'centre' || value === 'right';

if (process.env.EXPO_PUBLIC_E2E === '1' && Platform.OS === 'web' && typeof window !== 'undefined') {
  Object.assign(window, {
    __spireCrash: (plane: unknown): void => {
      if (!isPlaneName(plane)) throw new Error("Plane must be 'left', 'centre' or 'right'.");
      crashed.add(plane);
      notify();
    },
  });
}

/** Throws during render while the plane is flagged by the test hook. Renders nothing otherwise. */
const CrashProbe = ({ plane }: { plane: PlaneName }) => {
  useSyncExternalStore(subscribe, () => crashSnapshot);
  if (crashed.has(plane)) throw new Error(`Test crash in the ${plane} plane`);
  return null;
};

type PlaneBoundaryProps = {
  plane: PlaneName;
  /** When this value changes the boundary tries again (e.g. the route, so leaving a broken page recovers it). */
  resetKey?: string;
  children: ReactNode;
};

type PlaneBoundaryState = { failed: boolean; attempt: number };

/**
 * One per plane. A render error inside a plane is contained: it shows a calm fallback with a reload button,
 * and the other two planes keep working. No stack trace or error text reaches the screen.
 */
export class PlaneBoundary extends Component<PlaneBoundaryProps, PlaneBoundaryState> {
  override state: PlaneBoundaryState = { failed: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<PlaneBoundaryState> {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept for developers and monitoring; never rendered.
    console.warn(`[spire] The ${this.props.plane} plane failed: ${error.message}`, info.componentStack);
  }

  override componentDidUpdate(previous: PlaneBoundaryProps): void {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.reload();
  }

  private reload = (): void => {
    crashed.delete(this.props.plane);
    notify();
    this.setState((state) => ({ failed: false, attempt: state.attempt + 1 }));
  };

  override render(): ReactNode {
    const { plane, children } = this.props;
    if (this.state.failed) return <PlaneFallback plane={plane} onReload={this.reload} />;
    return (
      <View key={this.state.attempt} style={styles.fill}>
        <CrashProbe plane={plane} />
        {children}
      </View>
    );
  }
}

type PlaneFallbackProps = { plane: PlaneName; onReload: () => void };

const PlaneFallback = ({ plane, onReload }: PlaneFallbackProps) => (
  <View style={styles.fallback} role="alert" accessibilityLabel={`${planeLabels[plane]} panel problem`}>
    <Icon name="alert-circle" size={24} />
    <AppText variant="heading" style={styles.centred}>
      This panel hit a problem
    </AppText>
    <AppText tone="muted" variant="caption" style={styles.centred}>
      The rest of the app is unaffected. Reload this panel to try again.
    </AppText>
    <Button label="Reload this panel" icon="refresh-cw" onPress={onReload} />
  </View>
);

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0, minWidth: 0 },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.pane,
  },
  centred: { textAlign: 'center' },
});
