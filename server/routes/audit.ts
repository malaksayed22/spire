import { z } from 'zod';

import type { AuditCall, AuditVerification } from '@/contract';

import { TOOL_IDS } from '../catalog';
import { ApiError } from '../errors';
import { sendJson } from '../http';
import type { Router } from '../http';

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

const appendSchema = z.object({
  sessionId: z.string().min(1).max(128),
  prompt: z.string().min(1).max(20_000),
  tool: z.enum(TOOL_IDS),
  operation: z.string().min(1).max(200),
  access: z.enum(['read', 'write']),
  protocol: z.enum(['xml-rpc', 'json-rpc']),
  requestPayload: z.string().max(200_000),
  responseStatus: z.enum(['ok', 'declined', 'failed', 'blocked']),
});

const querySchema = z.object({
  sessionId: z.string().min(1).max(128).optional(),
  access: z.enum(['read', 'write']).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
});

export const registerAuditRoutes = (router: Router): void => {
  router.get('/api/audit', {}, ({ res, app, auth, url }) => {
    const parsed = querySchema.safeParse({
      sessionId: url.searchParams.get('sessionId') ?? undefined,
      access: url.searchParams.get('access') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });
    if (!parsed.success) throw new ApiError(400, 'invalid_request', 'The audit filter is not valid.');
    const rows: AuditCall[] = app.store.audit.calls({ userId: auth.user.id, ...parsed.data });
    sendJson(res, 200, rows);
  });

  router.get('/api/audit/verify', {}, ({ res, app }) => {
    const verification: AuditVerification = app.store.audit.verify();
    sendJson(res, 200, verification);
  });

  /** Append only. The server stamps id, user, time and hash; a prompt row is stored with the call. */
  router.post('/api/audit', {}, async ({ res, app, auth, body }) => {
    const input = await body(appendSchema);
    const entry = app.db.tx(() => {
      const prompt = app.store.audit.insertPrompt({ userId: auth.user.id, sessionId: input.sessionId, prompt: input.prompt });
      return app.store.audit.appendCall({
        promptId: prompt.id,
        userId: auth.user.id,
        sessionId: input.sessionId,
        prompt: input.prompt,
        tool: input.tool,
        operation: input.operation,
        access: input.access,
        protocol: input.protocol,
        requestPayload: input.requestPayload,
        responseStatus: input.responseStatus,
      });
    });
    sendJson(res, 201, entry);
  });
};
