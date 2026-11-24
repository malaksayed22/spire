import { randomBytes } from 'node:crypto';

import { z } from 'zod';

import type { AgentRunRequest, StreamEvent } from '@/contract';

import type { AgentContext } from '../adapters/AgentAdapter';
import { sleepScaled } from '../sleep';
import { SCENARIO_IDS, TOOL_IDS } from '../catalog';
import { ApiError, INTERNAL_ERROR_MESSAGE, logInternalError, newCorrelationId } from '../errors';
import type { Router } from '../http';
import { randomId } from '../ids';

const MAX_PROMPT_LENGTH = 20_000;

const runRequestSchema = z.object({
  conversationId: z.string().min(1).max(128),
  messageId: z.string().min(1).max(128),
  /** Not trimmed or normalised: it is stored exactly as submitted. */
  prompt: z.string().min(1).max(MAX_PROMPT_LENGTH),
  directive: z
    .object({
      scenarioId: z.enum(SCENARIO_IDS),
      params: z.record(z.string(), z.string()),
    })
    .nullable()
    .default(null),
  invoke: z
    .object({ commandId: z.string().min(1).max(64), toolId: z.enum(TOOL_IDS) })
    .nullable()
    .default(null),
  sources: z.array(z.string().max(64)).max(32).optional(),
  previousScenarioId: z.enum(SCENARIO_IDS).nullable().default(null),
  attachments: z
    .array(z.object({ name: z.string().max(256), sizeBytes: z.number().nonnegative() }))
    .max(20)
    .default([]),
});

const isAbort = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError';

export const registerAgentRoutes = (router: Router): void => {
  router.post('/api/agent/run', {}, async ({ req, res, app, auth, body }) => {
    const parsed = await body(runRequestSchema);

    // The request is validated before anything is stored: a 400 never creates an audit row.
    if (parsed.invoke) {
      const { commandId, toolId } = parsed.invoke;
      const command = app.adapter.commands().find((candidate) => candidate.id === commandId);
      if (!command || command.toolId !== toolId) {
        throw new ApiError(400, 'invalid_request', 'The slash command is not recognised.');
      }
    }

    const sources = parsed.sources ?? [...auth.enabledSources];
    const enabledForRun = new Set(sources.filter((id) => auth.enabledSources.has(id)));

    const request: AgentRunRequest = {
      conversationId: parsed.conversationId,
      messageId: parsed.messageId,
      prompt: parsed.prompt,
      directive: parsed.directive,
      invoke: parsed.invoke,
      sources,
      previousScenarioId: parsed.previousScenarioId,
      attachments: parsed.attachments,
    };

    // Stored first, exactly as submitted, whether or not any tool call follows.
    const promptRow = app.store.audit.insertPrompt({
      userId: auth.user.id,
      sessionId: request.conversationId,
      prompt: request.prompt,
    });

    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });

    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Transfer-Encoding': 'chunked',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    });
    req.socket.setNoDelay(true);
    res.flushHeaders();

    const emit = async (event: StreamEvent): Promise<void> => {
      if (abort.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const flushed = res.write(`${JSON.stringify(event)}\n`);
      if (!flushed) {
        await new Promise<void>((resolve) => {
          res.once('drain', resolve);
          res.once('close', resolve);
        });
      }
    };

    const ctx: AgentContext = {
      runId: randomId('run'),
      user: { id: auth.user.id, personaId: auth.user.personaId, role: auth.user.role, displayName: auth.user.displayName },
      conversationId: request.conversationId,
      promptId: promptRow.id,
      mode: auth.session.mode,
      enabledSources: enabledForRun,
      sourceBaseUrl: app.config.sourceBaseUrl,
      delayScale: app.config.stepDelayScale,
      signal: abort.signal,
      sleep: (ms) => sleepScaled(ms, app.config.stepDelayScale, abort.signal),
      newCorrelationId,
      recordToolCall: (call) =>
        app.store.audit.appendCall({
          promptId: promptRow.id,
          userId: auth.user.id,
          sessionId: request.conversationId,
          prompt: request.prompt,
          ...call,
        }),
      registerPendingAction: (proposal) => {
        const id = `ACT-${randomBytes(4).toString('hex')}`;
        app.store.actions.insert(
          {
            userId: auth.user.id,
            sessionId: request.conversationId,
            conversationId: request.conversationId,
            promptId: promptRow.id,
            prompt: request.prompt,
            title: proposal.title,
            risk: proposal.risk,
            mutation: proposal.mutation,
          },
          id,
        );
        return id;
      },
    };

    try {
      await app.adapter.run(request, ctx, emit);
    } catch (error) {
      if (!isAbort(error) && !abort.signal.aborted) {
        const correlationId = newCorrelationId();
        logInternalError(correlationId, error, 'agent run');
        await emit({
          type: 'error',
          code: 'internal_error',
          message: INTERNAL_ERROR_MESSAGE,
          step: null,
          advice: 'Retry the request. If it keeps failing, quote the reference to support.',
          correlationId,
          retryable: true,
          ts: new Date().toISOString(),
        }).catch(() => undefined);
      }
    } finally {
      if (!res.writableEnded) res.end();
    }
  });
};
