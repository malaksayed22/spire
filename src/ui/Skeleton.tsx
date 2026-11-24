import { useEffect, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';

import { colors, durations, radius } from '@/theme/tokens';
import { useReducedMotion } from '@/theme/useReducedMotion';

type SkeletonProps = {
  width?: DimensionValue;
  height?: number;
  style?: StyleProp<ViewStyle>;
};

const PULSE_LOW = 0.45;
const PULSE_HIGH = 0.9;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/** Placeholder shaped like the data that is about to arrive. Static when reduced motion is on. */
export const Skeleton = ({ width = '100%', height = 14, style }: SkeletonProps) => {
  const reducedMotion = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(PULSE_LOW));

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(0.6);
      return;
    }
    const halfCycle = durations.skeleton / 2;
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: PULSE_HIGH,
          duration: halfCycle,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(opacity, {
          toValue: PULSE_LOW,
          duration: halfCycle,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reducedMotion]);

  return (
    <Animated.View
      accessible={false}
      style={[{ width, height, borderRadius: radius.sm, backgroundColor: colors.interactive, opacity }, style]}
    />
  );
};
