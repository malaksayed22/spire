import type { PressableProps } from 'react-native';

/** The event a Pressable's `onKeyDown` receives. On web `nativeEvent` is the DOM KeyboardEvent. */
export type PressKeyEvent = Parameters<NonNullable<PressableProps['onKeyDown']>>[0];

/** Key name (`ArrowDown`, `Enter`, `Escape`, ' ') of a key press. */
export const keyOf = (event: PressKeyEvent): string => event.nativeEvent.key;
