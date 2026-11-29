/**
 * Runtime validation of REST responses. The wire types live in `@/contract/api`;
 * these schemas only confirm the server sent that shape before the app stores it.
 */
import { z } from 'zod';

import type {
  AuditCall,
  AuditVerification,
  CapexRequest,
  ChallengeResponse,
  CommandEntry,
  Conversation,
  ConversationSummary,
  DecisionItem,
  DeclineResponse,
  ExecuteResponse,
  FleetServer,
  LoginResponse,
  SessionInfo,
  ToolDescriptor,
  Workspace,
} from '@/contract/api';
import { SCENARIO_IDS, TOOL_IDS } from './enums';
import type { AssistantMessage, Message, UserMessage } from '@/domain/types';

const toolId = z.enum(TOOL_IDS);
const scenarioId = z.enum(SCENARIO_IDS);
const mode = z.enum(['read-only', 'executing']);

export const sessionInfoSchema: z.ZodType<SessionInfo> = z.object({
  userId: z.string(),
  personaId: z.enum(['ceo', 'cfo', 'it']),
  displayName: z.string(),
  title: z.string(),
  initials: z.string(),
  role: z.enum(['executive', 'finance', 'it']),
  menu: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      icon: z.string(),
      route: z.enum(['/', '/tasks', '/workspaces', '/decisions', '/history', '/news', '/agent-studio', '/fleet', '/capex']),
    }),
  ),
  suggestionSeeds: z.array(z.string()),
  defaultMode: mode,
  mode,
  sources: z.array(
    z.object({ id: z.string(), label: z.string(), system: z.string(), url: z.string(), enabled: z.boolean() }),
  ),
});

export const loginResponseSchema: z.ZodType<LoginResponse> = z.object({
  token: z.string().min(1),
  expiresAt: z.string(),
  session: sessionInfoSchema,
});

export const auditCallSchema: z.ZodType<AuditCall> = z.object({
  id: z.string(),
  promptId: z.string(),
  userId: z.string(),
  sessionId: z.string(),
  ts: z.string(),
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

const summarySchema: z.ZodType<ConversationSummary> = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

const stepStatus = z.enum(['pending', 'running', 'done', 'failed', 'blocked']);

const citationSchema = z.object({
  id: z.string(),
  title: z.string(),
  reference: z.string(),
  system: z.string(),
  url: z.string(),
  claim: z.string(),
  sourceId: z.string(),
});

/** Blocks are checked at the envelope only; each block is validated by its registered schema in `sanitizeConversation`. */
const blockEnvelope = z.looseObject({ id: z.string().min(1), kind: z.string().min(1) });

const userMessageSchema: z.ZodType<UserMessage> = z.object({
  id: z.string(),
  role: z.literal('user'),
  at: z.number(),
  text: z.string(),
  attachments: z.array(z.object({ id: z.string(), name: z.string(), sizeBytes: z.number() })),
});

const assistantMessageSchema: z.ZodType<AssistantMessage> = z.object({
  id: z.string(),
  role: z.literal('assistant'),
  at: z.number(),
  status: z.enum(['running', 'complete', 'failed', 'awaiting-input']),
  scenarioId,
  expects: z.string(),
  steps: z.array(z.object({ id: z.string(), label: z.string(), tool: toolId.nullable(), status: stepStatus })),
  blocks: z.array(blockEnvelope),
  citations: z.array(citationSchema),
  followUps: z.array(z.string()),
});

export const messageSchema: z.ZodType<Message> = z.union([userMessageSchema, assistantMessageSchema]);

/** A conversation as stored: the shell is strict, individual messages are checked one by one by the caller. */
export type RawConversation = Omit<Conversation, 'messages'> & { messages: readonly unknown[] };

export const conversationSchema: z.ZodType<RawConversation> = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  messages: z.array(z.unknown()),
});

export const auditVerificationSchema: z.ZodType<AuditVerification> = z.object({
  intact: z.boolean(),
  count: z.number(),
  headHash: z.string(),
});

export const challengeResponseSchema: z.ZodType<ChallengeResponse> = z.object({
  confirmToken: z.string(),
  expiresAt: z.string(),
});

export const executeResponseSchema: z.ZodType<ExecuteResponse> = z.object({
  ledgerId: z.string(),
  entry: auditCallSchema,
});

export const declineResponseSchema: z.ZodType<DeclineResponse> = z.object({
  ledgerId: z.string(),
  entry: auditCallSchema,
});

export const commandEntrySchema: z.ZodType<CommandEntry> = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string(),
  toolId,
  template: z.string(),
  scenarioId,
});

/** Lists arrive either bare or wrapped in an object under a conventional key; both are accepted. */
const listOf = <Item>(item: z.ZodType<Item>, key: string): z.ZodType<readonly Item[]> =>
  z.union([z.array(item), z.object({ [key]: z.array(item) }).transform((wrapped) => wrapped[key] ?? [])]);

export const summaryListSchema = listOf(summarySchema, 'conversations');
export const auditListSchema = listOf(auditCallSchema, 'entries');
export const commandListSchema = listOf(commandEntrySchema, 'commands');

/** A session payload, bare or wrapped as `{ session }`, optionally with a fresh token. */
export const sessionEnvelopeSchema = z.union([
  loginResponseSchema,
  z.object({ session: sessionInfoSchema }).transform((wrapped) => ({ token: null, expiresAt: null, session: wrapped.session })),
  sessionInfoSchema.transform((session) => ({ token: null, expiresAt: null, session })),
]);

/* ───────── Page data (workspaces, decisions, tools, fleet, CapEx) ───────── */

export const workspaceSchema: z.ZodType<Workspace> = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  prompt: z.string(),
  createdAt: z.string(),
});

export const decisionItemSchema: z.ZodType<DecisionItem> = z.object({
  id: z.string(),
  conversationId: z.string(),
  title: z.string(),
  risk: z.enum(['standard', 'financial', 'destructive']),
  status: z.enum(['pending', 'executed', 'declined']),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  conversationTitle: z.string(),
});

export const toolDescriptorSchema: z.ZodType<ToolDescriptor> = z.object({
  id: toolId,
  label: z.string(),
  system: z.string(),
  access: z.array(z.enum(['read', 'write'])),
  renders: z.array(z.string()),
  commandId: z.string().nullable(),
});

export const fleetServerSchema: z.ZodType<FleetServer> = z.object({
  host: z.string(),
  site: z.string(),
  model: z.string(),
  ageYears: z.number(),
  warrantyEnds: z.string(),
  status: z.string(),
  mac: z.string(),
});

export const capexRequestSchema: z.ZodType<CapexRequest> = z.object({
  id: z.string(),
  title: z.string(),
  requester: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(['pending', 'approved', 'declined']),
  submittedAt: z.string(),
});

export const workspaceListSchema = listOf(workspaceSchema, 'workspaces');
export const decisionListSchema = listOf(decisionItemSchema, 'decisions');
export const toolListSchema = listOf(toolDescriptorSchema, 'tools');
export const fleetListSchema = listOf(fleetServerSchema, 'servers');
export const capexListSchema = listOf(capexRequestSchema, 'requests');
