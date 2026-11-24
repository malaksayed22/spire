import { useEffect, useRef } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import { Platform, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

type TitledViewProps = {
  /** The browser's native tooltip (a `title` attribute). Native platforms have no equivalent and ignore it. */
  title: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** react-native-web does not forward `title`, so it is set on the DOM node directly (as ModeBadge does). */
export const TitledView = ({ title, style, children }: TitledViewProps) => {
  const ref = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof HTMLElement === 'undefined') return;
    const node: unknown = ref.current;
    if (node instanceof HTMLElement) node.setAttribute('title', title);
  }, [title]);

  return (
    <View ref={ref} style={style}>
      {children}
    </View>
  );
};
