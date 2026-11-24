import { putConversation } from '@/api/endpoints';
import type { Conversation } from '@/contract/api';
import type { Session } from '@/domain/types';

import type { SpireStore } from './store';

const SAVE_DEBOUNCE_MS = 400;

const toConversation = (session: Session): Conversation => ({
  id: session.id,
  title: session.title,
  createdAt: session.createdAt,
  updatedAt: session.updatedAt,
  messages: session.messages,
});

export type Persistence = {
  /** Declare that this exact session object came from the server (or was just saved), so it is not saved again. */
  markClean: (session: Session) => void;
  /** Save one conversation now. Resolves when the request finished, successfully or not. */
  flush: (sessionId: string) => Promise<void>;
  flushAll: () => Promise<void>;
  /** Drop every pending save and forget what was clean. Used on logout. */
  reset: () => void;
  dispose: () => void;
};

/**
 * Server-side persistence of conversations. Any change to a loaded conversation (including streamed
 * updates) schedules a debounced whole-conversation PUT; `flush` skips the wait.
 */
export const createPersistence = (store: SpireStore): Persistence => {
  const clean = new Map<string, Session>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const inFlight = new Map<string, Promise<void>>();

  const cancel = (sessionId: string): void => {
    const timer = timers.get(sessionId);
    if (timer !== undefined) clearTimeout(timer);
    timers.delete(sessionId);
  };

  const save = async (sessionId: string): Promise<void> => {
    cancel(sessionId);
    const state = store.getState();
    const session = state.sessions[sessionId];
    if (!session || state.conversationLoad[sessionId] !== 'loaded' || state.auth.status !== 'authenticated') return;
    if (clean.get(sessionId) === session) return;
    const previous = inFlight.get(sessionId);
    if (previous) await previous;
    const request = putConversation(toConversation(session))
      .then(() => {
        clean.set(sessionId, session);
      })
      .catch(() => {
        // The conversation stays dirty; the next change (or flush) retries.
      })
      .finally(() => {
        inFlight.delete(sessionId);
      });
    inFlight.set(sessionId, request);
    await request;
  };

  const unsubscribe = store.subscribe(() => {
    const state = store.getState();
    if (state.auth.status !== 'authenticated') return;
    Object.values(state.sessions).forEach((session) => {
      if (state.conversationLoad[session.id] !== 'loaded' || clean.get(session.id) === session) return;
      if (timers.has(session.id)) cancel(session.id);
      timers.set(
        session.id,
        setTimeout(() => {
          void save(session.id);
        }, SAVE_DEBOUNCE_MS),
      );
    });
  });

  return {
    markClean: (session) => {
      clean.set(session.id, session);
    },
    flush: save,
    flushAll: async () => {
      await Promise.all([...timers.keys()].map(save));
    },
    reset: () => {
      [...timers.keys()].forEach(cancel);
      clean.clear();
    },
    dispose: unsubscribe,
  };
};
