import { useCallback } from 'react';

type AnyRef = ((node: never) => void) | { current: unknown } | null | undefined;

const assign = (ref: AnyRef, node: unknown): void => {
  if (typeof ref === 'function') ref(node as never);
  else if (ref) ref.current = node;
};

/**
 * One ref callback that feeds two refs. Its identity changes when either ref's does, so React detaches and
 * re-attaches it, which is how `useDomAttributes` re-applies attributes whose values changed.
 */
export const useMergedRef = (first: AnyRef, second: AnyRef): ((node: unknown) => void) =>
  useCallback(
    (node: unknown) => {
      assign(first, node);
      assign(second, node);
    },
    [first, second],
  );
