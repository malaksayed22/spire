/**
 * Runtime validation for everything that arrives over the stream.
 * A payload that fails validation becomes a failure block (see parseStreamLine), never a crash.
 */
import { z } from 'zod';

import type { StreamEvent } from './api';

const iso = z.string().min(1);
const stepState = z.enum(['pending', 'running', 'done', 'failed', 'blocked']);
const toolId = z.enum(['odoo-finance', 'odoo-hr', 'asset-mgmt', 'procurement', 'policy-rag', 'identity', 'facility-mgmt']);

const runStep = z.object({
  id: z.string(),
  label: z.string(),
  tool: toolId.nullable(),
  status: stepState,
});

const citation = z.object({
  id: z.string(),
  title: z.string(),
  reference: z.string(),
  system: z.string(),
  url: z.string(),
  claim: z.string(),
  sourceId: z.string(),
});

const auditCall = z.object({
  id: z.string(),
  promptId: z.string(),
  userId: z.string(),
  sessionId: z.string(),
  ts: iso,
  prompt: z.string(),
  tool: toolId,
  operation: z.string(),
  access: z.enum(['read', 'write']),
  protocol: z.enum(['xml-rpc', 'json-rpc']),
  requestPayload: z.string(),
  responseStatus: z.enum(['ok', 'declined', 'failed', 'blocked']),
  prevHash: z.string(),
  hash: z.string(),
});

/** Any block. Known kinds are checked by their own component's schema; here we only require the envelope. */
const blockEnvelope = z.looseObject({ id: z.string().min(1), kind: z.string().min(1) });

export const streamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('run.started'),
    runId: z.string(),
    messageId: z.string(),
    routing: z.object({
      mode: z.enum(['intent', 'forced']),
      scenarioId: z.string(),
      toolId: toolId.nullable(),
    }),
    expects: z.string(),
    ts: iso,
  }),
  z.object({ type: z.literal('steps.planned'), steps: z.array(runStep), ts: iso }),
  z.object({ type: z.literal('step'), stepId: z.string(), state: stepState, label: z.string().optional(), ts: iso }),
  z.object({ type: z.literal('ledger'), entry: auditCall, ts: iso }),
  z.object({ type: z.literal('block'), block: blockEnvelope, ts: iso }),
  z.object({
    type: z.literal('block.append'),
    blockId: z.string(),
    rows: z.array(z.unknown()).optional(),
    text: z.string().optional(),
    ts: iso,
  }),
  z.object({ type: z.literal('citations'), citations: z.array(citation), ts: iso }),
  z.object({ type: z.literal('followups'), items: z.array(z.string()), ts: iso }),
  z.object({
    type: z.literal('run.finished'),
    status: z.enum(['running', 'complete', 'failed', 'awaiting-input']),
    ts: iso,
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
    step: z.string().nullable(),
    advice: z.string(),
    correlationId: z.string(),
    retryable: z.boolean(),
    ts: iso,
  }),
]);

export type ParsedLine = { ok: true; event: StreamEvent } | { ok: false; reason: string };

/** Parses one NDJSON line. Never throws. */
export const parseStreamLine = (line: string): ParsedLine => {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return { ok: false, reason: 'not_json' };
  }
  const result = streamEventSchema.safeParse(raw);
  if (!result.success) return { ok: false, reason: 'invalid_event' };
  return { ok: true, event: result.data as StreamEvent };
};
