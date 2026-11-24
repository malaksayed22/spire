import { useCallback } from 'react';
import { Platform } from 'react-native';

export type DomAttributes = Readonly<Record<string, string | undefined>>;

/**
 * react-native-web drops `title` (the browser tooltip) and some ARIA attributes React Native has no prop for
 * (`aria-keyshortcuts`, `aria-haspopup`, `aria-current`, `aria-owns`...). This returns a ref callback that sets
 * them on the DOM node. On native it does nothing. A value of `undefined` removes the attribute.
 */
export const useDomAttributes = (attributes: DomAttributes): ((node: unknown) => void) => {
  const serialized = JSON.stringify(attributes);
  return useCallback(
    (node: unknown) => {
      if (Platform.OS !== 'web' || typeof HTMLElement === 'undefined' || !(node instanceof HTMLElement)) return;
      const parsed: Record<string, string | null> = JSON.parse(serialized);
      Object.keys(attributes).forEach((name) => {
        const value = parsed[name];
        if (value === undefined || value === null) node.removeAttribute(name);
        else node.setAttribute(name, value);
      });
    },
    // `serialized` is the value identity of `attributes`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [serialized],
  );
};
