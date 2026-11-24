/**
 * The confirmation gate. A state-changing call registered by the agent can only run through
 * challenge -> execute, and every outcome (executed or declined) is appended to audit_calls.
 */
import { z } from 'zod';

import type {
  ChallengeResponse,
  DeclineResponse,
  ExecuteResponse,
  PendingAction,
} from '@/contract';

import type { AuthContext } from '../auth';
import { verifyPassword } from '../auth';
import type { AppContext } from '../context';
import { mutationHash, toPendingAction } from '../db';
import type { ActionRecord } from '../db';
import { ApiError, logInternalError } from '../errors';
import { sendJson } from '../http';
import type { Router } from '../http';
import { nowIso, randomToken, sha256Hex } from '../ids';

export const CONFIRM_TOKEN_TTL_MS = 120_000;
/** Wrong destructive-confirmation passwords allowed per user per minute. */
export const PASSWORD_FAILURES_PER_MINUTE = 5;

const challengeSchema = z.object({ password: z.string().max(256).optional() }).default({});
const executeSchema = z.object({ confirmToken: z.string().max(256).optional() }).default({});
const statusFilterSchema = z.enum(['pending', 'executed', 'declined', 'all']);

/** The caller's own action. Someone else's action is indistinguishable from a missing one. */
const loadOwned = (app: AppContext, auth: AuthContext, id: string | undefined): ActionRecord => {
  const action = id ? app.store.actions.byId(id) : null;
  if (!action || action.userId !== auth.user.id) {
    throw new ApiError(404, 'not_found', 'That action does not exist.');
  }
  return action;
};

const currentMode = (app: AppContext, auth: AuthContext) =>
  app.store.sessions.byTokenHash(auth.session.tokenHash)?.mode ?? 'read-only';

const requireExecuting = (app: AppContext, auth: AuthContext): void => {
  if (currentMode(app, auth) !== 'executing') {
    throw new ApiError(403, 'read_only_mode', 'This session is read-only. Switch to executing mode to make changes.');
  }
};

const requirePending = (action: ActionRecord): void => {
  if (action.status !== 'pending') {
    throw new ApiError(409, 'already_decided', 'This action has already been decided.');
  }
};

export const registerActionRoutes = (router: Router): void => {
  router.get('/api/actions', {}, ({ res, app, auth, url }) => {
    const parsedFilter = statusFilterSchema.safeParse(url.searchParams.get('status') ?? 'pending');
    if (!parsedFilter.success) throw new ApiError(400, 'invalid_request', 'The status filter is not recognised.');
    const filter = parsedFilter.data;
    const actions: PendingAction[] = app.store.actions
      .listForUser(auth.user.id)
      .map(toPendingAction)
      .filter((action) => filter === 'all' || action.status === filter);
    sendJson(res, 200, actions);
  });

  router.post('/api/actions/:id/challenge', {}, async ({ res, app, auth, params, body }) => {
    const action = loadOwned(app, auth, params.id);
    const { password } = await body(challengeSchema);
    requirePending(action);
    requireExecuting(app, auth);

    if (action.risk === 'destructive') {
      const throttleKey = `confirm:${auth.user.id}`;
      if (app.passwordLimiter.isBlocked(throttleKey)) {
        throw new ApiError(429, 'invalid_credentials', 'Too many wrong passwords. Wait a minute and try again.', {
          'Retry-After': '60',
        });
      }
      if (!password) {
        throw new ApiError(403, 'invalid_credentials', 'Enter your password to confirm a destructive action.');
      }
      if (!verifyPassword(password, auth.user.passwordHash)) {
        app.passwordLimiter.recordFailure(throttleKey);
        throw new ApiError(403, 'invalid_credentials', 'The password is not correct.');
      }
      app.passwordLimiter.clear(throttleKey);
    }

    const token = randomToken();
    const expiresAt = new Date(Date.now() + CONFIRM_TOKEN_TTL_MS).toISOString();
    app.store.tokens.insert({
      tokenHash: sha256Hex(token),
      actionId: action.id,
      userId: auth.user.id,
      payloadHash: mutationHash(action.mutation),
      expiresAt,
    });
    const response: ChallengeResponse = { confirmToken: token, expiresAt };
    sendJson(res, 200, response);
  });

  router.post('/api/actions/:id/execute', {}, async ({ res, app, auth, params, body, correlationId }) => {
    const initial = loadOwned(app, auth, params.id);
    const { confirmToken } = await body(executeSchema);
    if (!confirmToken) {
      throw new ApiError(403, 'confirmation_required', 'Confirm this action before it can run.');
    }
    const tokenHash = sha256Hex(confirmToken);

    // Phase 1, one synchronous transaction: validate, burn the token, claim the action.
    // Two simultaneous requests cannot both pass: the second sees a used token.
    const action = app.db.tx((): ActionRecord => {
      const invalid = new ApiError(403, 'confirmation_invalid', 'The confirmation is not valid for this action.');
      const token = app.store.tokens.byHash(tokenHash);
      if (!token || token.userId !== auth.user.id || token.actionId !== initial.id) throw invalid;
      if (token.usedAt !== null) {
        throw new ApiError(403, 'confirmation_used', 'This confirmation has already been used.');
      }
      if (token.expiresAt <= nowIso()) throw invalid;

      const fresh = app.store.actions.byId(initial.id);
      if (!fresh || fresh.userId !== auth.user.id) throw invalid;
      if (token.payloadHash !== mutationHash(fresh.mutation)) throw invalid;
      requirePending(fresh);
      requireExecuting(app, auth);

      app.store.tokens.markUsed(tokenHash);
      if (!app.store.actions.claim(fresh.id)) {
        throw new ApiError(409, 'already_decided', 'This action has already been decided.');
      }
      return fresh;
    });

    // Phase 2: the write itself (simulated by the mock adapter).
    try {
      await app.adapter.commit(action.mutation, {
        actionId: action.id,
        user: { id: auth.user.id, personaId: auth.user.personaId, role: auth.user.role, displayName: auth.user.displayName },
        delayScale: app.config.stepDelayScale,
      });
    } catch (error) {
      logInternalError(correlationId, error, `commit ${action.id}`);
      app.db.tx(() => {
        app.store.actions.release(action.id);
        app.store.audit.appendCall({
          promptId: action.promptId,
          userId: action.userId,
          sessionId: action.sessionId,
          prompt: action.prompt,
          tool: action.mutation.tool,
          operation: action.mutation.operation,
          access: 'write',
          protocol: action.mutation.protocol,
          requestPayload: action.mutation.payload,
          responseStatus: 'failed',
        });
      });
      throw error;
    }

    // Phase 3: the single audit row for this write, and the final status.
    const entry = app.db.tx(() => {
      const written = app.store.audit.appendCall({
        promptId: action.promptId,
        userId: action.userId,
        sessionId: action.sessionId,
        prompt: action.prompt,
        tool: action.mutation.tool,
        operation: action.mutation.operation,
        access: 'write',
        protocol: action.mutation.protocol,
        requestPayload: action.mutation.payload,
        responseStatus: 'ok',
        actionId: action.id,
      });
      app.store.actions.finish(action.id, 'executed', written.id);
      return written;
    });

    const response: ExecuteResponse = { ledgerId: entry.id, entry };
    sendJson(res, 200, response);
  });

  router.post('/api/actions/:id/decline', {}, ({ res, app, auth, params }) => {
    const owned = loadOwned(app, auth, params.id);
    const entry = app.db.tx(() => {
      const action = app.store.actions.byId(owned.id);
      if (!action) throw new ApiError(404, 'not_found', 'That action does not exist.');
      requirePending(action);
      const declined = app.store.audit.appendCall({
        promptId: action.promptId,
        userId: action.userId,
        sessionId: action.sessionId,
        prompt: action.prompt,
        tool: action.mutation.tool,
        operation: action.mutation.operation,
        access: 'write',
        protocol: action.mutation.protocol,
        requestPayload: action.mutation.payload,
        responseStatus: 'declined',
        actionId: action.id,
      });
      app.store.actions.finish(action.id, 'declined', declined.id);
      return declined;
    });
    const response: DeclineResponse = { ledgerId: entry.id, entry };
    sendJson(res, 200, response);
  });
};
