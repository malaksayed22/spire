import { z } from 'zod';

import * as api from '@/api/endpoints';
import { setAuthToken, setUnauthorizedHandler } from '@/api/client';
import { isApiError } from '@/api/errors';
import type { ApiError } from '@/api/errors';
import { clearPrefs, clearToken, readPrefsJson, readToken, writePrefsJson, writeToken } from '@/api/storage';
import type { Mode, SessionInfo } from '@/contract/api';
import type { PersonaId, Session } from '@/domain/types';

import { DEFAULT_PREFS } from '../types';
import type { Prefs } from '../types';
import { abortAllRuns } from './context';
import type { ActionContext } from './context';

export type LoginResult = { ok: true } | { ok: false; error: ApiError };

const FLUSH_TIMEOUT_MS = 2000;

const prefsSchema: z.ZodType<Prefs> = z.object({ collapsedGroups: z.array(z.string()), rightPaneOpen: z.boolean().optional() });

const parsePrefs = (json: string | null): Prefs => {
  if (json === null) return DEFAULT_PREFS;
  try {
    const parsed = prefsSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
};

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const toSession = (summary: { id: string; title: string; createdAt: number; updatedAt: number }, ownerId: PersonaId): Session => ({
  ...summary,
  ownerId,
  messages: [],
});

/** Everything a signed-in persona sees: conversation summaries, the audit ledger, slash commands and saved preferences. */
const loadWorkspace = async (ctx: ActionContext, session: SessionInfo): Promise<void> => {
  const { dispatch, getState } = ctx.store;
  const [summaries, audit, commands, prefsJson] = await Promise.allSettled([
    api.listConversations(),
    api.listAudit(),
    api.listCommands(),
    readPrefsJson(),
  ]);

  if (summaries.status === 'fulfilled') {
    dispatch({ type: 'conversations-listed', sessions: summaries.value.map((summary) => toSession(summary, session.personaId)) });
  } else if (!getState().sessionsLoaded) {
    dispatch({ type: 'conversations-listed', sessions: [] });
  }
  if (audit.status === 'fulfilled') dispatch({ type: 'ledger-set', entries: audit.value });
  if (commands.status === 'fulfilled') dispatch({ type: 'commands-set', commands: commands.value });
  dispatch({ type: 'prefs-set', prefs: parsePrefs(prefsJson.status === 'fulfilled' ? prefsJson.value : null) });
};

const clearLocalIdentity = async (ctx: ActionContext): Promise<void> => {
  abortAllRuns(ctx);
  ctx.persistence.reset();
  setAuthToken(null);
  await Promise.all([clearToken(), clearPrefs()]);
  ctx.store.dispatch({ type: 'state-reset' });
};

export const createAuthActions = (ctx: ActionContext) => {
  const { dispatch, getState } = ctx.store;

  const enter = async (token: string, session: SessionInfo): Promise<void> => {
    setAuthToken(token);
    await writeToken(token);
    dispatch({ type: 'auth-authenticated', token, session });
    await loadWorkspace(ctx, session);
  };

  // A 401 on any authenticated call means the token is gone: drop everything and let the route guard show /login.
  setUnauthorizedHandler(() => {
    if (getState().auth.status === 'authenticated') void clearLocalIdentity(ctx);
  });

  const bootstrap = async (): Promise<void> => {
    dispatch({ type: 'auth-loading' });
    const token = await readToken();
    if (token === null) {
      dispatch({ type: 'auth-anonymous' });
      return;
    }
    setAuthToken(token);
    try {
      const session = await api.fetchMe();
      dispatch({ type: 'auth-authenticated', token, session });
      await loadWorkspace(ctx, session);
    } catch (error) {
      if (isApiError(error) && error.code === 'unauthenticated') {
        await clearLocalIdentity(ctx);
        return;
      }
      // The server is unreachable: keep the stored token for the next attempt, but show the sign-in screen.
      setAuthToken(null);
      dispatch({ type: 'auth-anonymous' });
    }
  };

  const login = async (personaId: PersonaId, password: string): Promise<LoginResult> => {
    try {
      const response = await api.login(personaId, password);
      await enter(response.token, response.session);
      return { ok: true };
    } catch (error) {
      if (isApiError(error)) return { ok: false, error };
      throw error;
    }
  };

  const logout = async (): Promise<void> => {
    abortAllRuns(ctx);
    await Promise.race([ctx.persistence.flushAll(), wait(FLUSH_TIMEOUT_MS)]);
    try {
      await api.logout();
    } catch {
      // The local sign-out below is what matters; an unreachable server must not trap the user.
    }
    await clearLocalIdentity(ctx);
  };

  const switchPersona = async (personaId: PersonaId): Promise<boolean> => {
    if (getState().auth.session?.personaId === personaId) return true;
    abortAllRuns(ctx);
    await Promise.race([ctx.persistence.flushAll(), wait(FLUSH_TIMEOUT_MS)]);
    try {
      const update = await api.switchPersona(personaId);
      const token = update.token ?? getState().auth.token;
      if (token === null) return false;
      setAuthToken(token);
      await writeToken(token);
      ctx.persistence.reset();
      dispatch({ type: 'workspace-reset' });
      dispatch({ type: 'auth-authenticated', token, session: update.session });
      await loadWorkspace(ctx, update.session);
      return true;
    } catch {
      return false;
    }
  };

  const setMode = async (mode: Mode): Promise<boolean> => {
    try {
      dispatch({ type: 'session-info-updated', session: await api.putMode(mode) });
      return true;
    } catch {
      return false;
    }
  };

  const toggleSource = async (sourceId: string): Promise<boolean> => {
    const session = getState().auth.session;
    if (!session) return false;
    const enabled = session.sources.filter((source) => source.enabled).map((source) => source.id);
    const next = enabled.includes(sourceId) ? enabled.filter((id) => id !== sourceId) : [...enabled, sourceId];
    try {
      dispatch({ type: 'session-info-updated', session: await api.putSources(next) });
      return true;
    } catch {
      return false;
    }
  };

  const updatePrefs = (update: Partial<Prefs>): void => {
    const prefs = { ...getState().prefs, ...update };
    dispatch({ type: 'prefs-set', prefs });
    void writePrefsJson(JSON.stringify(prefs));
  };

  return { bootstrap, login, logout, switchPersona, setMode, toggleSource, updatePrefs };
};
