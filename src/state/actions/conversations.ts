import * as api from '@/api/endpoints';
import { isApiError } from '@/api/errors';

import { sanitizeConversation } from '../sanitize';
import type { ActionContext } from './context';

export const createConversationActions = ({ store, persistence }: ActionContext) => {
  const { dispatch, getState } = store;

  /** Fetches the full conversation when only its summary is cached. */
  const openConversation = async (sessionId: string): Promise<void> => {
    const state = getState();
    const load = state.conversationLoad[sessionId];
    const personaId = state.auth.session?.personaId;
    if (load === 'loaded' || load === 'loading' || !personaId) return;
    dispatch({ type: 'conversation-loading', sessionId });
    try {
      const session = sanitizeConversation(await api.getConversation(sessionId), personaId);
      // Declare it clean first: the store notifies subscribers synchronously, and a fetched conversation needs no save.
      persistence.markClean(session);
      dispatch({ type: 'conversation-loaded', session });
    } catch (error) {
      const missing = isApiError(error) && (error.code === 'not_found' || error.code === 'forbidden_role');
      dispatch({ type: 'conversation-load-failed', sessionId, reason: missing ? 'missing' : 'error' });
    }
  };

  const retryOpenConversation = async (sessionId: string): Promise<void> => {
    dispatch({ type: 'conversation-load-failed', sessionId, reason: 'error' });
    await openConversation(sessionId);
  };

  const deleteConversation = async (sessionId: string): Promise<boolean> => {
    try {
      await api.deleteConversation(sessionId);
    } catch {
      return false;
    }
    dispatch({ type: 'conversation-removed', sessionId });
    return true;
  };

  /** Server-side search over titles and prompts. An empty query clears the results. */
  const searchConversations = async (query: string): Promise<void> => {
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      dispatch({ type: 'search-results', results: null });
      return;
    }
    try {
      const matches = await api.listConversations(trimmed);
      // The result carries its query so the caller can tell a stale answer from the current one.
      dispatch({ type: 'search-results', results: { query: trimmed, ids: matches.map((match) => match.id) } });
    } catch {
      dispatch({ type: 'search-results', results: null });
    }
  };

  const verifyLedger = async (): Promise<void> => {
    try {
      dispatch({ type: 'verification-set', verification: await api.verifyAudit() });
    } catch {
      dispatch({ type: 'verification-set', verification: null });
    }
  };

  const refreshLedger = async (): Promise<void> => {
    try {
      dispatch({ type: 'ledger-set', entries: await api.listAudit() });
    } catch {
      // Keep what is on screen; the next refresh retries.
    }
  };

  return { openConversation, retryOpenConversation, deleteConversation, searchConversations, verifyLedger, refreshLedger };
};
