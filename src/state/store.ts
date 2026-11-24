import { spireReducer } from './reducer';
import type { SpireAction, SpireState } from './types';

export type SpireStore = {
  getState: () => SpireState;
  dispatch: (action: SpireAction) => void;
  subscribe: (listener: () => void) => () => void;
};

/**
 * A minimal external store. Async agent runs read `getState()` between steps,
 * so state must be readable synchronously, outside React's render cycle.
 */
export const createSpireStore = (initialState: SpireState): SpireStore => {
  let state = initialState;
  const listeners = new Set<() => void>();

  return {
    getState: () => state,
    dispatch: (action) => {
      state = spireReducer(state, action);
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
