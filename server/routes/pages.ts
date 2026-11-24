import { randomBytes } from 'node:crypto';

import { z } from 'zod';

import type { CapexRequest, DecisionItem, HealthResponse, Workspace } from '@/contract';

import { buildToolDescriptors, toGroundingSources } from '../catalog';
import { toPendingAction } from '../db';
import { ApiError } from '../errors';
import { sendJson } from '../http';
import type { Router } from '../http';
import { nowIso } from '../ids';

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500),
  prompt: z.string().max(4_000),
});

const approvedRequestSchema = z.object({ params: z.object({ request: z.string() }) });

export const registerPageRoutes = (router: Router): void => {
  router.get('/api/health', { auth: false }, ({ res, app }) => {
    const health: HealthResponse = { status: 'ok', adapter: app.adapter.name, version: app.config.version };
    sendJson(res, 200, health);
  });

  router.get('/api/commands', {}, ({ res, app }) => sendJson(res, 200, app.adapter.commands()));

  router.get('/api/tools', {}, ({ res, app }) => sendJson(res, 200, buildToolDescriptors(app.adapter.commands())));

  router.get('/api/sources', {}, ({ res, app, auth }) =>
    sendJson(res, 200, toGroundingSources(auth.enabledSources, app.config.sourceBaseUrl)),
  );

  router.get('/api/workspaces', {}, ({ res, app, auth }) => sendJson(res, 200, app.store.workspaces.list(auth.user.id)));

  router.post('/api/workspaces', {}, async ({ res, app, auth, body }) => {
    const input = await body(createWorkspaceSchema);
    const workspace: Workspace = { id: `ws_${randomBytes(4).toString('hex')}`, createdAt: nowIso(), ...input };
    app.store.workspaces.insert(auth.user.id, workspace);
    sendJson(res, 201, workspace);
  });

  router.delete('/api/workspaces/:id', {}, ({ res, app, auth, params }) => {
    if (!app.store.workspaces.delete(auth.user.id, params.id ?? '')) {
      throw new ApiError(404, 'not_found', 'That workspace does not exist.');
    }
    sendJson(res, 200, { ok: true });
  });

  router.get('/api/decisions', {}, ({ res, app, auth }) => {
    const decisions: DecisionItem[] = app.store.actions.listForUser(auth.user.id).map((action) => ({
      ...toPendingAction(action),
      conversationTitle: app.store.conversations.title(auth.user.id, action.conversationId) ?? 'Untitled conversation',
    }));
    sendJson(res, 200, decisions);
  });

  router.get('/api/fleet', { roles: ['it'] }, ({ res, app }) => sendJson(res, 200, app.adapter.data.listFleet()));

  router.get('/api/capex', { roles: ['finance'] }, ({ res, app }) => {
    // A request approved through the confirmation gate shows as approved here.
    const approvedIds = new Set(
      app.store.actions.executedOperations('capex.approve').flatMap((action) => {
        const parsed = approvedRequestSchema.safeParse(JSON.parse(action.mutation.payload));
        return parsed.success ? [parsed.data.params.request] : [];
      }),
    );
    const rows: CapexRequest[] = app.adapter.data
      .listCapex()
      .map((request) => (approvedIds.has(request.id) ? { ...request, status: 'approved' as const } : request));
    sendJson(res, 200, rows);
  });
};
