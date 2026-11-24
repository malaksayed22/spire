import { useEffect, useRef } from 'react';
import type { ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { surfaceColor } from '@/features/chrome/surface';
import { useSessionInfo } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { Badge } from '@/ui/Badge';
import { useFocusRing } from '@/ui/useFocusRing';

const EXPLANATION =
  'Read-only: the agent can only read from systems of record. Executing: approved actions are written to them. Press to switch.';

/**
 * Global context indicator and control: whether the agent may only read, or may write to a system of record.
 * The server holds the mode; pressing the badge asks it to switch.
 */
export const ModeBadge = () => {
  const session = useSessionInfo();
  const { setMode } = useSpireActions();
  const { ringStyle, focusHandlers } = useFocusRing();
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const signedIn = session !== null;

  // react-native-web does not forward `title`, the browser's native tooltip, so set it on the DOM node directly.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof HTMLElement === 'undefined') return;
    const node: unknown = ref.current;
    if (node instanceof HTMLElement) node.setAttribute('title', EXPLANATION);
  }, [signedIn]);

  if (!session) return null;
  const executing = session.mode === 'executing';

  return (
    <Pressable
      ref={ref}
      role="switch"
      aria-checked={executing}
      aria-label="Executing mode"
      accessibilityHint={EXPLANATION}
      onPress={() => void setMode(executing ? 'read-only' : 'executing')}
      {...focusHandlers}
      style={({ hovered, pressed }) => [
        styles.target,
        { backgroundColor: surfaceColor({ pressed, hovered }) },
        ringStyle,
      ]}
    >
      <Badge label={executing ? 'Mode: Executing' : 'Mode: Read-only'} tone={executing ? 'running' : 'neutral'} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  target: {
    minHeight: HIT_TARGET,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
  },
});
