import { z } from 'zod';

import type { LoginResponse, SessionInfo } from '@/contract';

import { buildSessionInfo, openSession, toAuthContext, verifyPassword } from '../auth';
import { isKnownSource } from '../catalog';
import { ApiError } from '../errors';
import { sendJson } from '../http';
import type { Router } from '../http';
import { ensureDemoData } from '../seeding';

const personaSchema = z.enum(['ceo', 'cfo', 'it']);

const loginSchema = z.object({ personaId: personaSchema, password: z.string().max(256) });
const switchSchema = z.object({ personaId: personaSchema });
const modeSchema = z.object({ mode: z.enum(['read-only', 'executing']) });
const sourcesSchema = z.object({ enabledSourceIds: z.array(z.string().max(64)).max(32) });

export const registerAuthRoutes = (router: Router): void => {
  router.post('/api/auth/login', { auth: false }, async ({ res, app, body }) => {
    const { personaId, password } = await body(loginSchema);
    const throttleKey = `login:${personaId}`;
    if (app.loginLimiter.isBlocked(throttleKey)) {
      throw new ApiError(429, 'invalid_credentials', 'Too many failed sign-in attempts. Wait a minute and try again.', {
        'Retry-After': '60',
      });
    }
    const user = app.store.users.byPersona(personaId);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      app.loginLimiter.recordFailure(throttleKey);
      throw new ApiError(401, 'invalid_credentials', 'The password is not correct.');
    }
    app.loginLimiter.clear(throttleKey);
    ensureDemoData(app, user);
    const { token, auth } = openSession(app.store, app.store.users.byId(user.id) ?? user);
    const response: LoginResponse = {
      token,
      expiresAt: auth.session.expiresAt,
      session: buildSessionInfo(auth, app.config.sourceBaseUrl),
    };
    sendJson(res, 200, response);
  });

  router.post('/api/auth/logout', {}, ({ res, app, auth }) => {
    app.store.sessions.delete(auth.session.tokenHash);
    sendJson(res, 200, { ok: true });
  });

  router.get('/api/auth/me', {}, ({ res, app, auth }) => {
    const session: SessionInfo = buildSessionInfo(auth, app.config.sourceBaseUrl);
    sendJson(res, 200, session);
  });

  router.post('/api/auth/switch', {}, async ({ res, app, auth, body }) => {
    if (!app.config.demo) {
      throw new ApiError(403, 'forbidden_role', 'Switching persona is only available in demo mode.');
    }
    const { personaId } = await body(switchSchema);
    const target = app.store.users.byPersona(personaId);
    if (!target) throw new ApiError(404, 'not_found', 'That persona does not exist.');
    ensureDemoData(app, target);
    const opened = openSession(app.store, app.store.users.byId(target.id) ?? target);
    app.store.sessions.delete(auth.session.tokenHash);
    const response: LoginResponse = {
      token: opened.token,
      expiresAt: opened.auth.session.expiresAt,
      session: buildSessionInfo(opened.auth, app.config.sourceBaseUrl),
    };
    sendJson(res, 200, response);
  });

  router.put('/api/session/mode', {}, async ({ res, app, auth, body }) => {
    const { mode } = await body(modeSchema);
    app.store.sessions.setMode(auth.session.tokenHash, mode);
    const updated = app.store.sessions.byTokenHash(auth.session.tokenHash);
    if (!updated) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
    sendJson(res, 200, buildSessionInfo(toAuthContext(auth.user, updated), app.config.sourceBaseUrl));
  });

  router.put('/api/session/sources', {}, async ({ res, app, auth, body }) => {
    const { enabledSourceIds } = await body(sourcesSchema);
    if (enabledSourceIds.some((id) => !isKnownSource(id))) {
      throw new ApiError(400, 'invalid_request', 'The request names a source that does not exist.');
    }
    app.store.sessions.setSources(auth.session.tokenHash, [...new Set(enabledSourceIds)]);
    const updated = app.store.sessions.byTokenHash(auth.session.tokenHash);
    if (!updated) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
    sendJson(res, 200, buildSessionInfo(toAuthContext(auth.user, updated), app.config.sourceBaseUrl));
  });
};
