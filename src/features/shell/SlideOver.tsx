import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import { useFocusTrap } from '@/features/chrome/useFocusTrap';
import { colors, durations, layout } from '@/theme/tokens';
import { useReducedMotion } from '@/theme/useReducedMotion';

type SlideOverProps = {
  side: 'left' | 'right';
  open: boolean;
  onClose: () => void;
  /** Accessible name of the panel. */
  label: string;
  children: ReactNode;
};

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const MAX_WIDTH_RATIO = 0.88;

/** A panel that slides in over the content with a dismissing scrim. Stays mounted until its exit finishes. */
export const SlideOver = ({ side, open, onClose, label, children }: SlideOverProps) => {
  const reducedMotion = useReducedMotion();
  const { width: windowWidth } = useWindowDimensions();
  const panelWidth = Math.min(layout.drawerWidth, windowWidth * MAX_WIDTH_RATIO);
  const [progress] = useState(() => new Animated.Value(open ? 1 : 0));
  const [mounted, setMounted] = useState(open);
  const panelRef = useRef<unknown>(null);

  // Tab stays inside the panel, Escape closes it, and focus goes back to whatever opened it.
  useFocusTrap(panelRef, open && mounted, onClose);

  useEffect(() => {
    // The panel must exist before it can slide in; it unmounts when the exit animation ends.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setMounted(true);
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reducedMotion ? 0 : durations.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    animation.start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
    return () => animation.stop();
  }, [open, progress, reducedMotion]);

  if (!mounted) return null;

  const hiddenOffset = side === 'left' ? -panelWidth : panelWidth;
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [hiddenOffset, 0] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root]} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Close ${label}`}
          tabIndex={-1}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        ref={panelRef as never}
        role="dialog"
        aria-modal
        accessibilityLabel={label}
        style={[
          styles.panel,
          side === 'left' ? styles.left : styles.right,
          { width: panelWidth, transform: [{ translateX }] },
        ]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: { zIndex: 20 },
  scrim: { backgroundColor: colors.scrim },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: colors.pane,
    borderColor: colors.border,
  },
  left: { left: 0, borderRightWidth: 1 },
  right: { right: 0, borderLeftWidth: 1 },
});
