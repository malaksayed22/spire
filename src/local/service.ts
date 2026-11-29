/**
 * The on-device Spire service. It answers the same endpoints the app used to call over HTTP
 * (see docs/spire-agent-contract.md), but runs inside the app with the mock agent and local storage.
 * `handleRequest` serves the REST endpoints; `startAgentRun` serves `/agent/run` as an event stream.
 */
import { z } from 'zod';

import type {
  AgentRunRequest,
  AuditCall,
  CapexRequest,
  ChallengeResponse,
  Conversation,
  ConversationSummary,
  DecisionItem,
  DeclineResponse,
  ExecuteResponse,
  GroundingSource,
  HealthResponse,
  LoginResponse,
  MenuItem,
  Mode,
  PendingAction,
  SessionInfo,
  StreamEvent,
  Workspace,
} from '@/contract';
import { personas } from '@/domain/personas';
import type { PersonaId } from '@/domain/types';

import type { AgentAdapter, AgentContext } from './adapters/AgentAdapter';
import { createMockAdapter } from './adapters/mock';
import {
  buildMenu,
  buildToolDescriptors,
  DEFAULT_ENABLED_SOURCES,
  isKnownSource,
  SCENARIO_IDS,
  TOOL_IDS,
  toGroundingSources,
} from './catalog';
import { errorBody, INTERNAL_ERROR_MESSAGE, LocalApiError, newCorrelationId } from './errors';
import { nowIso, randomId, randomToken, sha256Hex } from './ids';
import { sleepScaled } from './sleep';
import { mutationHash, openStore, toPendingAction } from './store';
import type { ActionRecord, AuthSessionRecord, Role, Store, UserRecord } from './store';

const DEMO_PASSWORD = 'spire-demo';
const SOURCE_BASE_URL = 'https://erp.veridian.example';
const SERVICE_VERSION = '1.0.0';
const DELAY_SCALE = 1;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const CONFIRM_TOKEN_TTL_MS = 120_000;
const PASSWORD_FAILURES_PER_MINUTE = 5;
const MAX_PROMPT_LENGTH = 20_000;
const DEFAULT_AUDIT_LIMIT = 100;
const MAX_AUDIT_LIMIT = 500;

export type ServiceResponse = { status: number; body: unknown };

export type ServiceRequest = {
  method: string;
  /** Path below `/api`, optionally with a query string, e.g. `/conversations?q=invoice`. */
  path: string;
  token: string | null;
  body?: unknown;
};

/* ───────── Demo accounts and sessions ───────── */

type DemoAccount = { personaId: PersonaId; role: Role; defaultMode: Mode };

const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { personaId: 'ceo', role: 'executive', defaultMode: 'read-only' },
  { personaId: 'cfo', role: 'finance', defaultMode: 'executing' },
  { personaId: 'it', role: 'it', defaultMode: 'executing' },
];

const toUserFields = (account: DemoAccount): Omit<UserRecord, 'demoSeeded'> => {
  const persona = personas[account.personaId];
  return {
    id: `usr_${account.personaId}`,
    personaId: account.personaId,
    displayName: persona.name,
    title: persona.title,
    initials: persona.initials,
    role: account.role,
    defaultMode: account.defaultMode,
  };
};

type Auth = { user: UserRecord; session: AuthSessionRecord };

const buildSessionInfo = (auth: Auth): SessionInfo => {
  const persona = personas[auth.user.personaId];
  const menu: readonly MenuItem[] = buildMenu(auth.user.role);
  const sources: readonly GroundingSource[] = toGroundingSources(new Set(auth.session.enabledSources), SOURCE_BASE_URL);
  return {
    userId: auth.user.id,
    personaId: auth.user.personaId,
    displayName: auth.user.displayName,
    title: auth.user.title,
    initials: auth.user.initials,
    role: auth.user.role,
    menu,
    suggestionSeeds: persona.suggestions,
    defaultMode: auth.user.defaultMode,
    mode: auth.session.mode,
    sources,
  };
};

/** Sliding window counter, e.g. 5 failures per minute per key. */
const createFailureLimiter = (maxFailures: number, windowMs: number) => {
  const failures = new Map<string, number[]>();
  const recent = (key: string, now: number): number[] => {
    const kept = (failures.get(key) ?? []).filter((at) => now - at < windowMs);
    failures.set(key, kept);
    return kept;
  };
  return {
    isBlocked: (key: string, now = Date.now()): boolean => recent(key, now).length >= maxFailures,
    recordFailure: (key: string, now = Date.now()): void => {
      recent(key, now).push(now);
    },
    clear: (key: string): void => {
      failures.delete(key);
    },
  };
};

/* ───────── Request plumbing ───────── */

const describeIssues = (error: z.ZodError): string => {
  const fields = [...new Set(error.issues.map((issue) => issue.path.join('.') || 'body'))];
  return `The request is invalid. Check: ${fields.join(', ')}.`;
};

const parseBody = <S extends z.ZodType>(schema: S, body: unknown): z.output<S> => {
  const result = schema.safeParse(body);
  if (!result.success) throw new LocalApiError(400, 'invalid_request', describeIssues(result.error));
  return result.data;
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const unauthenticated = (): LocalApiError => new LocalApiError(401, 'unauthenticated', 'Sign in to continue.');

type Context = {
  store: Store;
  adapter: AgentAdapter;
  passwordLimiter: ReturnType<typeof createFailureLimiter>;
};

type RouteInput = {
  ctx: Context;
  auth: Auth;
  params: Readonly<Record<string, string>>;
  query: URLSearchParams;
  body: unknown;
};

type Route = {
  method: string;
  pattern: RegExp;
  keys: readonly string[];
  /** Default true. */
  auth?: boolean;
  roles?: readonly Role[];
  handler: (input: RouteInput) => ServiceResponse | Promise<ServiceResponse>;
};

const ok = (body: unknown, status = 200): ServiceResponse => ({ status, body });

const compile = (path: string): { pattern: RegExp; keys: string[] } => {
  const keys: string[] = [];
  const source = path.replace(/:([A-Za-z]+)/g, (_match, key: string) => {
    keys.push(key);
    return '([^/]+)';
  });
  return { pattern: new RegExp(`^${source}/?$`), keys };
};

const routes: Route[] = [];

const route = (
  method: string,
  path: string,
  options: { auth?: boolean; roles?: readonly Role[] },
  handler: Route['handler'],
): void => {
  const { pattern, keys } = compile(path);
  routes.push({ method, pattern, keys, ...options, handler });
};

/* ───────── Routes: session ───────── */

const personaSchema = z.enum(['ceo', 'cfo', 'it']);
const loginSchema = z.object({ personaId: personaSchema, password: z.string().max(256) });
const switchSchema = z.object({ personaId: personaSchema });
const modeSchema = z.object({ mode: z.enum(['read-only', 'executing']) });
const sourcesSchema = z.object({ enabledSourceIds: z.array(z.string().max(64)).max(32) });

/** Creates the adapter's demo conversations and workspaces once per account. */
const ensureDemoData = ({ store, adapter }: Context, user: UserRecord): void => {
  if (user.demoSeeded) return;
  const seed = adapter.demoSeed?.(user.personaId, Date.now(), SOURCE_BASE_URL);
  if (seed) {
    for (const conversation of seed.conversations) store.conversations.upsert(user.id, conversation);
    const base = Date.now();
    seed.workspaces.forEach((workspace, index) => {
      store.workspaces.insert(user.id, { ...workspace, createdAt: new Date(base + index).toISOString() });
    });
  }
  store.users.markSeeded(user.id);
};

const openSession = (store: Store, user: UserRecord): { token: string; auth: Auth } => {
  const token = randomToken();
  const now = Date.now();
  const session: AuthSessionRecord = {
    token,
    sessionId: randomId('ses', 6),
    userId: user.id,
    mode: user.defaultMode,
    enabledSources: DEFAULT_ENABLED_SOURCES,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
  store.sessions.insert(session);
  return { token, auth: { user, session } };
};

const toLoginResponse = (token: string, auth: Auth): LoginResponse => ({
  token,
  expiresAt: auth.session.expiresAt,
  session: buildSessionInfo(auth),
});

route('GET', '/health', { auth: false }, ({ ctx }) => {
  const health: HealthResponse = { status: 'ok', adapter: ctx.adapter.name, version: SERVICE_VERSION };
  return ok(health);
});

route('POST', '/auth/login', { auth: false }, ({ ctx, body }) => {
  const { personaId, password } = parseBody(loginSchema, body);
  const user = ctx.store.users.byPersona(personaId);
  if (!user || password !== DEMO_PASSWORD) {
    throw new LocalApiError(401, 'invalid_credentials', 'The password is not correct.');
  }
  ensureDemoData(ctx, user);
  const fresh = ctx.store.users.byId(user.id) ?? user;
  const { token, auth } = openSession(ctx.store, fresh);
  return ok(toLoginResponse(token, auth));
});

route('POST', '/auth/logout', {}, ({ ctx, auth }) => {
  ctx.store.sessions.delete(auth.session.token);
  return ok({ ok: true });
});

route('GET', '/auth/me', {}, ({ auth }) => ok(buildSessionInfo(auth)));

route('POST', '/auth/switch', {}, ({ ctx, auth, body }) => {
  const { personaId } = parseBody(switchSchema, body);
  const target = ctx.store.users.byPersona(personaId);
  if (!target) throw new LocalApiError(404, 'not_found', 'That persona does not exist.');
  ensureDemoData(ctx, target);
  const opened = openSession(ctx.store, ctx.store.users.byId(target.id) ?? target);
  ctx.store.sessions.delete(auth.session.token);
  return ok(toLoginResponse(opened.token, opened.auth));
});

route('PUT', '/session/mode', {}, ({ ctx, auth, body }) => {
  const { mode } = parseBody(modeSchema, body);
  ctx.store.sessions.setMode(auth.session.token, mode);
  const updated = ctx.store.sessions.byToken(auth.session.token);
  if (!updated) throw unauthenticated();
  return ok(buildSessionInfo({ user: auth.user, session: updated }));
});

route('PUT', '/session/sources', {}, ({ ctx, auth, body }) => {
  const { enabledSourceIds } = parseBody(sourcesSchema, body);
  if (enabledSourceIds.some((id) => !isKnownSource(id))) {
    throw new LocalApiError(400, 'invalid_request', 'The request names a source that does not exist.');
  }
  ctx.store.sessions.setSources(auth.session.token, [...new Set(enabledSourceIds)]);
  const updated = ctx.store.sessions.byToken(auth.session.token);
  if (!updated) throw unauthenticated();
  return ok(buildSessionInfo({ user: auth.user, session: updated }));
});

/* ───────── Routes: conversations ───────── */

const conversationSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  messages: z.array(z.looseObject({ id: z.string(), role: z.enum(['user', 'assistant']) })),
});

/** Text a search should match: the title, every user message and every text block of an answer. */
const searchableText = (conversation: Conversation): string => {
  const parts: string[] = [conversation.title];
  for (const message of conversation.messages) {
    if (message.role === 'user') {
      parts.push(message.text);
      continue;
    }
    for (const block of message.blocks) {
      if (block.kind === 'text' && typeof block.text === 'string') parts.push(block.text);
    }
  }
  return parts.join('\n').toLowerCase();
};

route('GET', '/conversations', {}, ({ ctx, auth, query }) => {
  const search = (query.get('q') ?? '').trim().toLowerCase();
  const rows = ctx.store.conversations.list(auth.user.id);
  const matching = search ? rows.filter((row) => searchableText(row.conversation).includes(search)) : rows;
  const summaries: ConversationSummary[] = matching.map((row) => row.summary);
  return ok(summaries);
});

route('GET', '/conversations/:id', {}, ({ ctx, auth, params }) => {
  const conversation = ctx.store.conversations.get(auth.user.id, params.id ?? '');
  if (!conversation) throw new LocalApiError(404, 'not_found', 'That conversation does not exist.');
  return ok(conversation);
});

route('PUT', '/conversations/:id', {}, ({ ctx, auth, params, body }) => {
  const parsed = parseBody(conversationSchema, body);
  if (parsed.id !== params.id) {
    throw new LocalApiError(400, 'invalid_request', 'The conversation id in the body must match the URL.');
  }
  const owner = ctx.store.conversations.ownerOf(parsed.id);
  if (owner !== null && owner !== auth.user.id) throw new LocalApiError(404, 'not_found', 'That conversation does not exist.');
  // The body passed the structural check above; messages keep any extra fields the app stores on them.
  ctx.store.conversations.upsert(auth.user.id, clone(body) as Conversation);
  return ok(ctx.store.conversations.get(auth.user.id, parsed.id));
});

route('DELETE', '/conversations/:id', {}, ({ ctx, auth, params }) => {
  if (!ctx.store.conversations.delete(auth.user.id, params.id ?? '')) {
    throw new LocalApiError(404, 'not_found', 'That conversation does not exist.');
  }
  return ok({ ok: true });
});

/* ───────── Routes: pages ───────── */

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500),
  prompt: z.string().max(4_000),
});

const approvedRequestSchema = z.object({ params: z.object({ request: z.string() }) });

route('GET', '/commands', {}, ({ ctx }) => ok(ctx.adapter.commands()));

route('GET', '/tools', {}, ({ ctx }) => ok(buildToolDescriptors(ctx.adapter.commands())));

route('GET', '/sources', {}, ({ auth }) => ok(toGroundingSources(new Set(auth.session.enabledSources), SOURCE_BASE_URL)));

route('GET', '/workspaces', {}, ({ ctx, auth }) => ok(ctx.store.workspaces.list(auth.user.id)));

route('POST', '/workspaces', {}, ({ ctx, auth, body }) => {
  const input = parseBody(createWorkspaceSchema, body);
  const workspace: Workspace = { id: randomId('ws'), createdAt: nowIso(), ...input };
  ctx.store.workspaces.insert(auth.user.id, workspace);
  return ok(workspace, 201);
});

route('DELETE', '/workspaces/:id', {}, ({ ctx, auth, params }) => {
  if (!ctx.store.workspaces.delete(auth.user.id, params.id ?? '')) {
    throw new LocalApiError(404, 'not_found', 'That workspace does not exist.');
  }
  return ok({ ok: true });
});

route('GET', '/decisions', {}, ({ ctx, auth }) => {
  const decisions: DecisionItem[] = ctx.store.actions.listForUser(auth.user.id).map((action) => ({
    ...toPendingAction(action),
    conversationTitle: ctx.store.conversations.title(auth.user.id, action.conversationId) ?? 'Untitled conversation',
  }));
  return ok(decisions);
});

route('GET', '/fleet', { roles: ['it'] }, ({ ctx }) => ok(ctx.adapter.data.listFleet()));

route('GET', '/capex', { roles: ['finance'] }, ({ ctx }) => {
  // A request approved through the confirmation gate shows as approved here.
  const approvedIds = new Set(
    ctx.store.actions.executedOperations('capex.approve').flatMap((action) => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(action.mutation.payload);
      } catch {
        return [];
      }
      const parsed = approvedRequestSchema.safeParse(payload);
      return parsed.success ? [parsed.data.params.request] : [];
    }),
  );
  const rows: CapexRequest[] = ctx.adapter.data
    .listCapex()
    .map((request) => (approvedIds.has(request.id) ? { ...request, status: 'approved' as const } : request));
  return ok(rows);
});

/* ───────── Routes: audit ───────── */

const auditQuerySchema = z.object({
  sessionId: z.string().min(1).max(128).optional(),
  access: z.enum(['read', 'write']).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_AUDIT_LIMIT).default(DEFAULT_AUDIT_LIMIT),
});

route('GET', '/audit', {}, ({ ctx, auth, query }) => {
  const parsed = auditQuerySchema.safeParse({
    sessionId: query.get('sessionId') ?? undefined,
    access: query.get('access') ?? undefined,
    limit: query.get('limit') ?? undefined,
  });
  if (!parsed.success) throw new LocalApiError(400, 'invalid_request', 'The audit filter is not valid.');
  const rows: AuditCall[] = ctx.store.audit.calls({ userId: auth.user.id, ...parsed.data });
  return ok(rows);
});

route('GET', '/audit/verify', {}, ({ ctx }) => ok(ctx.store.audit.verify()));

/* ───────── Routes: the confirmation gate ───────── */

const challengeSchema = z.object({ password: z.string().max(256).optional() }).default({});
const executeSchema = z.object({ confirmToken: z.string().max(256).optional() }).default({});
const statusFilterSchema = z.enum(['pending', 'executed', 'declined', 'all']);

/** The caller's own action. Someone else's action is indistinguishable from a missing one. */
const loadOwned = (ctx: Context, auth: Auth, id: string | undefined): ActionRecord => {
  const action = id ? ctx.store.actions.byId(id) : null;
  if (!action || action.userId !== auth.user.id) throw new LocalApiError(404, 'not_found', 'That action does not exist.');
  return action;
};

const requireExecuting = (ctx: Context, auth: Auth): void => {
  const mode = ctx.store.sessions.byToken(auth.session.token)?.mode ?? 'read-only';
  if (mode !== 'executing') {
    throw new LocalApiError(403, 'read_only_mode', 'This session is read-only. Switch to executing mode to make changes.');
  }
};

const requirePending = (action: ActionRecord): void => {
  if (action.status !== 'pending') throw new LocalApiError(409, 'already_decided', 'This action has already been decided.');
};

const agentUser = (auth: Auth) => ({
  id: auth.user.id,
  personaId: auth.user.personaId,
  role: auth.user.role,
  displayName: auth.user.displayName,
});

route('GET', '/actions', {}, ({ ctx, auth, query }) => {
  const parsedFilter = statusFilterSchema.safeParse(query.get('status') ?? 'pending');
  if (!parsedFilter.success) throw new LocalApiError(400, 'invalid_request', 'The status filter is not recognised.');
  const filter = parsedFilter.data;
  const actions: PendingAction[] = ctx.store.actions
    .listForUser(auth.user.id)
    .map(toPendingAction)
    .filter((action) => filter === 'all' || action.status === filter);
  return ok(actions);
});

route('POST', '/actions/:id/challenge', {}, ({ ctx, auth, params, body }) => {
  const action = loadOwned(ctx, auth, params.id);
  const { password } = parseBody(challengeSchema, body);
  requirePending(action);
  requireExecuting(ctx, auth);

  if (action.risk === 'destructive') {
    const throttleKey = `confirm:${auth.user.id}`;
    if (ctx.passwordLimiter.isBlocked(throttleKey)) {
      throw new LocalApiError(429, 'invalid_credentials', 'Too many wrong passwords. Wait a minute and try again.');
    }
    if (!password) throw new LocalApiError(403, 'invalid_credentials', 'Enter your password to confirm a destructive action.');
    if (password !== DEMO_PASSWORD) {
      ctx.passwordLimiter.recordFailure(throttleKey);
      throw new LocalApiError(403, 'invalid_credentials', 'The password is not correct.');
    }
    ctx.passwordLimiter.clear(throttleKey);
  }

  const token = randomToken();
  const expiresAt = new Date(Date.now() + CONFIRM_TOKEN_TTL_MS).toISOString();
  ctx.store.tokens.insert({
    tokenHash: sha256Hex(token),
    actionId: action.id,
    userId: auth.user.id,
    payloadHash: mutationHash(action.mutation),
    expiresAt,
  });
  const response: ChallengeResponse = { confirmToken: token, expiresAt };
  return ok(response);
});

route('POST', '/actions/:id/execute', {}, async ({ ctx, auth, params, body }) => {
  const initial = loadOwned(ctx, auth, params.id);
  const { confirmToken } = parseBody(executeSchema, body);
  if (!confirmToken) throw new LocalApiError(403, 'confirmation_required', 'Confirm this action before it can run.');
  const tokenHash = sha256Hex(confirmToken);

  // Phase 1, synchronous: validate, burn the token, claim the action. A second request sees a used token.
  const invalid = new LocalApiError(403, 'confirmation_invalid', 'The confirmation is not valid for this action.');
  const token = ctx.store.tokens.byHash(tokenHash);
  if (!token || token.userId !== auth.user.id || token.actionId !== initial.id) throw invalid;
  if (token.usedAt !== null) throw new LocalApiError(403, 'confirmation_used', 'This confirmation has already been used.');
  if (token.expiresAt <= nowIso()) throw invalid;

  const action = ctx.store.actions.byId(initial.id);
  if (!action || action.userId !== auth.user.id) throw invalid;
  if (token.payloadHash !== mutationHash(action.mutation)) throw invalid;
  requirePending(action);
  requireExecuting(ctx, auth);

  ctx.store.tokens.markUsed(tokenHash);
  if (!ctx.store.actions.claim(action.id)) {
    throw new LocalApiError(409, 'already_decided', 'This action has already been decided.');
  }

  // Phase 2: the write itself (simulated by the mock adapter).
  try {
    await ctx.adapter.commit(action.mutation, { actionId: action.id, user: agentUser(auth), delayScale: DELAY_SCALE });
  } catch (error) {
    ctx.store.actions.release(action.id);
    ctx.store.audit.appendCall({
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
    throw error;
  }

  // Phase 3: the single audit row for this write, and the final status.
  const entry = ctx.store.audit.appendCall({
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
  ctx.store.actions.finish(action.id, 'executed', entry.id);
  const response: ExecuteResponse = { ledgerId: entry.id, entry };
  return ok(response);
});

route('POST', '/actions/:id/decline', {}, ({ ctx, auth, params }) => {
  const owned = loadOwned(ctx, auth, params.id);
  requirePending(owned);
  const entry = ctx.store.audit.appendCall({
    promptId: owned.promptId,
    userId: owned.userId,
    sessionId: owned.sessionId,
    prompt: owned.prompt,
    tool: owned.mutation.tool,
    operation: owned.mutation.operation,
    access: 'write',
    protocol: owned.mutation.protocol,
    requestPayload: owned.mutation.payload,
    responseStatus: 'declined',
    actionId: owned.id,
  });
  ctx.store.actions.finish(owned.id, 'declined', entry.id);
  const response: DeclineResponse = { ledgerId: entry.id, entry };
  return ok(response);
});

/* ───────── Agent run ───────── */

const runRequestSchema = z.object({
  conversationId: z.string().min(1).max(128),
  messageId: z.string().min(1).max(128),
  /** Not trimmed or normalised: it is stored exactly as submitted. */
  prompt: z.string().min(1).max(MAX_PROMPT_LENGTH),
  directive: z
    .object({ scenarioId: z.enum(SCENARIO_IDS), params: z.record(z.string(), z.string()) })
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

const abortError = (): Error => {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
};

/**
 * Validates the request, then returns the run as a stream of events. A bad request throws a
 * LocalApiError before any audit row is written. Aborting `signal` stops the run quietly.
 */
export const startAgentRun = async (
  token: string | null,
  rawBody: unknown,
  signal?: AbortSignal,
): Promise<AsyncGenerator<StreamEvent>> => {
  const ctx = await getContext();
  const auth = authenticate(ctx, token);
  const parsed = parseBody(runRequestSchema, rawBody);

  if (parsed.invoke) {
    const { commandId, toolId } = parsed.invoke;
    const command = ctx.adapter.commands().find((candidate) => candidate.id === commandId);
    if (!command || command.toolId !== toolId) {
      throw new LocalApiError(400, 'invalid_request', 'The slash command is not recognised.');
    }
  }

  const sessionSources = new Set(auth.session.enabledSources);
  const sources = parsed.sources ?? [...sessionSources];
  const enabledForRun = new Set(sources.filter((id) => sessionSources.has(id)));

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
  const promptRow = ctx.store.audit.insertPrompt({
    userId: auth.user.id,
    sessionId: request.conversationId,
    prompt: request.prompt,
  });

  const abort = new AbortController();
  const forwardAbort = (): void => abort.abort();
  if (signal?.aborted) abort.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });

  const queue: StreamEvent[] = [];
  let finished = false;
  let wake: (() => void) | null = null;
  const notify = (): void => {
    const waiting = wake;
    wake = null;
    waiting?.();
  };

  const emit = async (event: StreamEvent): Promise<void> => {
    if (abort.signal.aborted) throw abortError();
    queue.push(clone(event));
    notify();
  };

  const agentContext: AgentContext = {
    runId: randomId('run'),
    user: agentUser(auth),
    conversationId: request.conversationId,
    promptId: promptRow.id,
    mode: auth.session.mode,
    enabledSources: enabledForRun,
    sourceBaseUrl: SOURCE_BASE_URL,
    delayScale: DELAY_SCALE,
    signal: abort.signal,
    sleep: (ms) => sleepScaled(ms, DELAY_SCALE, abort.signal),
    newCorrelationId,
    recordToolCall: (call) =>
      ctx.store.audit.appendCall({
        promptId: promptRow.id,
        userId: auth.user.id,
        sessionId: request.conversationId,
        prompt: request.prompt,
        ...call,
      }),
    registerPendingAction: (proposal) => {
      const id = `ACT-${randomId('x').slice(2)}`;
      ctx.store.actions.insert(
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

  const run = async (): Promise<void> => {
    try {
      await ctx.adapter.run(request, agentContext, emit);
    } catch (error) {
      if (!isAbort(error) && !abort.signal.aborted) {
        await emit({
          type: 'error',
          code: 'internal_error',
          message: INTERNAL_ERROR_MESSAGE,
          step: null,
          advice: 'Retry the request. If it keeps failing, quote the reference to support.',
          correlationId: newCorrelationId(),
          retryable: true,
          ts: nowIso(),
        }).catch(() => undefined);
      }
    } finally {
      finished = true;
      notify();
    }
  };

  async function* events(): AsyncGenerator<StreamEvent> {
    void run();
    try {
      for (;;) {
        const next = queue.shift();
        if (next) {
          yield next;
          continue;
        }
        if (finished) return;
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    } finally {
      abort.abort();
      signal?.removeEventListener('abort', forwardAbort);
    }
  }

  return events();
};

/* ───────── Entry points ───────── */

let contextPromise: Promise<Context> | null = null;

const getContext = (): Promise<Context> => {
  contextPromise ??= (async () => {
    const store = await openStore();
    for (const account of DEMO_ACCOUNTS) {
      const fields = toUserFields(account);
      store.users.insertIfMissing(fields);
      store.users.syncProfile(fields);
    }
    store.actions.recoverInterrupted();
    store.sessions.deleteExpired(nowIso());
    return { store, adapter: createMockAdapter(), passwordLimiter: createFailureLimiter(PASSWORD_FAILURES_PER_MINUTE, 60_000) };
  })();
  return contextPromise;
};

const authenticate = (ctx: Context, token: string | null): Auth => {
  if (!token) throw unauthenticated();
  const session = ctx.store.sessions.byToken(token);
  if (!session) throw unauthenticated();
  if (session.expiresAt <= nowIso()) {
    ctx.store.sessions.delete(session.token);
    throw unauthenticated();
  }
  const user = ctx.store.users.byId(session.userId);
  if (!user) throw unauthenticated();
  return { user, session };
};

const dispatch = async (request: ServiceRequest): Promise<ServiceResponse> => {
  const ctx = await getContext();
  const url = new URL(request.path, 'http://spire.local');
  const pathname = url.pathname;

  if ((pathname === '/audit' || pathname.startsWith('/audit/')) && ['PUT', 'PATCH', 'DELETE'].includes(request.method)) {
    throw new LocalApiError(405, 'audit_immutable', 'The audit trail is append-only and cannot be changed or removed.');
  }

  for (const candidate of routes) {
    if (candidate.method !== request.method) continue;
    const match = candidate.pattern.exec(pathname);
    if (!match) continue;
    const params: Record<string, string> = {};
    candidate.keys.forEach((key, index) => {
      params[key] = decodeURIComponent(match[index + 1] ?? '');
    });

    const needsAuth = candidate.auth !== false;
    // Public routes never read `auth`; a handler that does would get a 401 instead of a null.
    const auth: Auth = needsAuth ? authenticate(ctx, request.token) : { get user(): UserRecord { throw unauthenticated(); }, get session(): AuthSessionRecord { throw unauthenticated(); } };
    if (needsAuth && candidate.roles && !candidate.roles.includes(auth.user.role)) {
      throw new LocalApiError(403, 'forbidden_role', 'Your role does not have access to this resource.');
    }
    return candidate.handler({ ctx, auth, params, query: url.searchParams, body: request.body });
  }
  throw new LocalApiError(404, 'not_found', 'That endpoint does not exist.');
};

/** Answers one REST request. Never throws: every failure becomes an error response with a reference. */
export const handleRequest = async (request: ServiceRequest): Promise<ServiceResponse> => {
  try {
    const response = await dispatch(request);
    return { status: response.status, body: clone(response.body) };
  } catch (error) {
    const correlationId = newCorrelationId();
    if (error instanceof LocalApiError) {
      return { status: error.status, body: errorBody(error.code, error.message, correlationId) };
    }
    return { status: 500, body: errorBody('internal_error', INTERNAL_ERROR_MESSAGE, correlationId) };
  }
};
