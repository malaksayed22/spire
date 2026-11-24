import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { createSpireActions } from './actions';
import type { SpireActions } from './actions';
import { createInitialState } from './reducer';
import { createSpireStore } from './store';
import type { SpireStore } from './store';
import type { SpireState } from './types';

type SpireContextValue = {
  store: SpireStore;
  actions: SpireActions;
};

const SpireContext = createContext<SpireContextValue | null>(null);

const createSpire = (): SpireContextValue => {
  const store = createSpireStore(createInitialState());
  return { store, actions: createSpireActions(store) };
};

type SpireProviderProps = { children: ReactNode };

export const SpireProvider = ({ children }: SpireProviderProps) => {
  const [value] = useState(createSpire);

  // Restore the signed-in user from the stored token, once per app start.
  useEffect(() => {
    void value.actions.bootstrap();
  }, [value]);

  return <SpireContext.Provider value={value}>{children}</SpireContext.Provider>;
};

const useSpireContext = (): SpireContextValue => {
  const value = useContext(SpireContext);
  if (!value) throw new Error('useSpire hooks must be used inside <SpireProvider>.');
  return value;
};

/**
 * Subscribes to a slice of state. The selector must return a value that is
 * referentially stable between unrelated updates (a field, never a fresh array).
 */
export const useSpireSelector = <Selected,>(selector: (state: SpireState) => Selected): Selected => {
  const { store } = useSpireContext();
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
};

export const useSpireActions = (): SpireActions => useSpireContext().actions;
