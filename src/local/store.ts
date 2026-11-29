/**
 * In-memory data store for the on-device Spire service, saved to device storage so conversations,
 * decisions and the audit trail survive a reload. The audit trail is append-only: this module offers
 * no way to change or remove a row once it is written.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  AuditCall,
  AuditPrompt,
  AuditVerification,
  Conversation,
  Mode,
  PendingAction,
  PendingActionStatus,
  ResponseStatus,
  Workspace,
} from '@/contract';
import type { LedgerAccess, McpToolId, Mutation, PersonaId, WireProtocol } from '@/domain/types';

import { nowIso, sha256Hex } from './ids';

export const GENESIS_HASH = '0'.repeat(64);

const STORAGE_KEY = 'spire.local.db.v1';
const SAVE_DELAY_MS = 250;

export type Role = 'executive' | 'finance' | 'it';
export type StoredActionStatus = 'pending' | 'executing' | 'executed' | 'declined';

export type UserRecord = {
  id: string;
  personaId: PersonaId;
  displayName: string;
  title: string;
  initials: string;
  role: Role;
  defaultMode: Mode;
  demoSeeded: boolean;
};

export type AuthSessionRecord = {
  token: string;
  sessionId: string;
  userId: string;
  mode: Mode;
  enabledSources: readonly string[];
  createdAt: string;
  expiresAt: string;
};

export type ActionRecord = {
  id: string;
  userId: string;
  sessionId: string;
  conversationId: string;
  promptId: string;
  prompt: string;
  title: string;
  risk: 'standard' | 'financial' | 'destructive';
  mutation: Mutation;
  payloadHash: string;
  status: StoredActionStatus;
  createdAt: string;
  decidedAt: string | null;
  ledgerId: string | null;
};

export type TokenRecord = {
  tokenHash: string;
  actionId: string;
  userId: string;
  payloadHash: string;
  expiresAt: string;
  usedAt: string | null;
};

type StoredConversation = { userId: string; conversation: Conversation };
type StoredWorkspace = { userId: string; workspace: Workspace };
type StoredAuditCall = { call: AuditCall; actionId: string | null };

type Snapshot = {
  users: UserRecord[];
  sessions: AuthSessionRecord[];
  conversations: StoredConversation[];
  workspaces: StoredWorkspace[];
  prompts: AuditPrompt[];
  calls: StoredAuditCall[];
  actions: ActionRecord[];
  tokens: TokenRecord[];
  promptSequence: number;
  callSequence: number;
};

const emptySnapshot = (): Snapshot => ({
  users: [],
  sessions: [],
  conversations: [],
  workspaces: [],
  prompts: [],
  calls: [],
  actions: [],
  tokens: [],
  promptSequence: 73000,
  callSequence: 73000,
});

const isSnapshot = (value: unknown): value is Snapshot =>
  typeof value === 'object' &&
  value !== null &&
  'users' in value &&
  Array.isArray(value.users) &&
  'sessions' in value &&
  Array.isArray(value.sessions) &&
  'conversations' in value &&
  Array.isArray(value.conversations) &&
  'workspaces' in value &&
  Array.isArray(value.workspaces) &&
  'prompts' in value &&
  Array.isArray(value.prompts) &&
  'calls' in value &&
  Array.isArray(value.calls) &&
  'actions' in value &&
  Array.isArray(value.actions) &&
  'tokens' in value &&
  Array.isArray(value.tokens) &&
  'promptSequence' in value &&
  typeof value.promptSequence === 'number' &&
  'callSequence' in value &&
  typeof value.callSequence === 'number';

const loadSnapshot = async (): Promise<Snapshot> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === null) return emptySnapshot();
    const parsed: unknown = JSON.parse(raw);
    return isSnapshot(parsed) ? parsed : emptySnapshot();
  } catch {
    return emptySnapshot();
  }
};

/** An in-flight execution is still "pending" to the outside world. */
export const publicStatus = (status: StoredActionStatus): PendingActionStatus =>
  status === 'executing' ? 'pending' : status;

export const toPendingAction = (action: ActionRecord): PendingAction => ({
  id: action.id,
  conversationId: action.conversationId,
  title: action.title,
  risk: action.risk,
  status: publicStatus(action.status),
  createdAt: action.createdAt,
  decidedAt: action.decidedAt,
});

export const mutationHash = (mutation: Mutation): string =>
  sha256Hex([mutation.tool, mutation.operation, mutation.protocol, mutation.payload].join('|'));

/** sha256(prevHash|id|ts|tool|operation|responseStatus|prompt|requestPayload) */
export const computeCallHash = (
  call: Pick<AuditCall, 'prevHash' | 'id' | 'ts' | 'tool' | 'operation' | 'responseStatus' | 'prompt' | 'requestPayload'>,
): string =>
  sha256Hex(
    [call.prevHash, call.id, call.ts, call.tool, call.operation, call.responseStatus, call.prompt, call.requestPayload].join(
      '|',
    ),
  );

export type NewPrompt = { userId: string; sessionId: string; prompt: string };

export type NewCall = {
  promptId: string;
  userId: string;
  sessionId: string;
  prompt: string;
  tool: McpToolId;
  operation: string;
  access: LedgerAccess;
  protocol: WireProtocol;
  requestPayload: string;
  responseStatus: ResponseStatus;
  actionId?: string | null;
};

export type NewAction = {
  userId: string;
  sessionId: string;
  conversationId: string;
  promptId: string;
  prompt: string;
  title: string;
  risk: ActionRecord['risk'];
  mutation: Mutation;
};

const formatId = (prefix: string, value: number): string => `${prefix}-${String(value).padStart(5, '0')}`;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export const createStore = (data: Snapshot, onChange: () => void) => {
  const users = {
    byPersona: (personaId: string): UserRecord | null => data.users.find((user) => user.personaId === personaId) ?? null,
    byId: (id: string): UserRecord | null => data.users.find((user) => user.id === id) ?? null,
    insertIfMissing: (user: Omit<UserRecord, 'demoSeeded'>): void => {
      if (data.users.some((existing) => existing.id === user.id || existing.personaId === user.personaId)) return;
      data.users.push({ ...user, demoSeeded: false });
      onChange();
    },
    /** Keeps the stored identity in step with the app's current persona definitions. */
    syncProfile: (user: Omit<UserRecord, 'demoSeeded'>): void => {
      const existing = data.users.find((candidate) => candidate.id === user.id);
      if (!existing) return;
      Object.assign(existing, user);
      onChange();
    },
    markSeeded: (id: string): void => {
      const user = data.users.find((candidate) => candidate.id === id);
      if (user) user.demoSeeded = true;
      onChange();
    },
  };

  const sessions = {
    insert: (session: AuthSessionRecord): void => {
      data.sessions.push(session);
      onChange();
    },
    byToken: (token: string): AuthSessionRecord | null => data.sessions.find((session) => session.token === token) ?? null,
    delete: (token: string): void => {
      data.sessions = data.sessions.filter((session) => session.token !== token);
      onChange();
    },
    deleteExpired: (now: string): void => {
      data.sessions = data.sessions.filter((session) => session.expiresAt > now);
      onChange();
    },
    setMode: (token: string, mode: Mode): void => {
      const session = data.sessions.find((candidate) => candidate.token === token);
      if (session) session.mode = mode;
      onChange();
    },
    setSources: (token: string, sources: readonly string[]): void => {
      const session = data.sessions.find((candidate) => candidate.token === token);
      if (session) session.enabledSources = [...sources];
      onChange();
    },
  };

  const conversations = {
    list: (userId: string): { summary: { id: string; title: string; createdAt: number; updatedAt: number }; conversation: Conversation }[] =>
      data.conversations
        .filter((row) => row.userId === userId)
        .sort((a, b) => b.conversation.updatedAt - a.conversation.updatedAt)
        .map(({ conversation }) => ({
          summary: {
            id: conversation.id,
            title: conversation.title,
            createdAt: conversation.createdAt,
            updatedAt: conversation.updatedAt,
          },
          conversation,
        })),
    get: (userId: string, id: string): Conversation | null =>
      clone(data.conversations.find((row) => row.conversation.id === id && row.userId === userId)?.conversation ?? null),
    ownerOf: (id: string): string | null => data.conversations.find((row) => row.conversation.id === id)?.userId ?? null,
    title: (userId: string, id: string): string | null =>
      data.conversations.find((row) => row.conversation.id === id && row.userId === userId)?.conversation.title ?? null,
    upsert: (userId: string, conversation: Conversation): void => {
      const existing = data.conversations.find((row) => row.conversation.id === conversation.id);
      if (existing) {
        if (existing.userId !== userId) return;
        existing.conversation = clone(conversation);
      } else {
        data.conversations.push({ userId, conversation: clone(conversation) });
      }
      onChange();
    },
    delete: (userId: string, id: string): boolean => {
      const before = data.conversations.length;
      data.conversations = data.conversations.filter((row) => !(row.conversation.id === id && row.userId === userId));
      onChange();
      return data.conversations.length < before;
    },
  };

  const workspaces = {
    list: (userId: string): Workspace[] =>
      data.workspaces.filter((row) => row.userId === userId).map((row) => clone(row.workspace)),
    insert: (userId: string, workspace: Workspace): void => {
      data.workspaces.push({ userId, workspace: clone(workspace) });
      onChange();
    },
    delete: (userId: string, id: string): boolean => {
      const before = data.workspaces.length;
      data.workspaces = data.workspaces.filter((row) => !(row.workspace.id === id && row.userId === userId));
      onChange();
      return data.workspaces.length < before;
    },
  };

  const audit = {
    insertPrompt: (input: NewPrompt): AuditPrompt => {
      data.promptSequence += 1;
      const prompt: AuditPrompt = {
        id: formatId('PRM', data.promptSequence),
        userId: input.userId,
        sessionId: input.sessionId,
        ts: nowIso(),
        prompt: input.prompt,
      };
      data.prompts.push(prompt);
      onChange();
      return clone(prompt);
    },

    appendCall: (input: NewCall): AuditCall => {
      const head = data.calls[data.calls.length - 1];
      data.callSequence += 1;
      const call: AuditCall = {
        id: formatId('ADT', data.callSequence),
        promptId: input.promptId,
        userId: input.userId,
        sessionId: input.sessionId,
        ts: nowIso(),
        prompt: input.prompt,
        tool: input.tool,
        operation: input.operation,
        access: input.access,
        protocol: input.protocol,
        requestPayload: input.requestPayload,
        responseStatus: input.responseStatus,
        prevHash: head ? head.call.hash : GENESIS_HASH,
        hash: '',
      };
      const sealed: AuditCall = { ...call, hash: computeCallHash(call) };
      data.calls.push({ call: sealed, actionId: input.actionId ?? null });
      onChange();
      return clone(sealed);
    },

    calls: (filter: { userId: string; sessionId?: string; access?: LedgerAccess; limit: number }): AuditCall[] =>
      data.calls
        .map((row) => row.call)
        .filter(
          (call) =>
            call.userId === filter.userId &&
            (filter.sessionId === undefined || call.sessionId === filter.sessionId) &&
            (filter.access === undefined || call.access === filter.access),
        )
        .reverse()
        .slice(0, filter.limit)
        .map(clone),

    /** Re-computes the whole chain from genesis. */
    verify: (): AuditVerification => {
      let expectedPrev = GENESIS_HASH;
      let intact = true;
      for (const { call } of data.calls) {
        if (call.prevHash !== expectedPrev || call.hash !== computeCallHash(call)) intact = false;
        expectedPrev = call.hash;
      }
      return { intact, count: data.calls.length, headHash: expectedPrev };
    },
  };

  const actionById = (id: string): ActionRecord | null => data.actions.find((action) => action.id === id) ?? null;

  const actions = {
    insert: (input: NewAction, id: string): ActionRecord => {
      const action: ActionRecord = {
        id,
        ...input,
        payloadHash: mutationHash(input.mutation),
        status: 'pending',
        createdAt: nowIso(),
        decidedAt: null,
        ledgerId: null,
      };
      data.actions.push(action);
      onChange();
      return clone(action);
    },
    byId: (id: string): ActionRecord | null => clone(actionById(id)),
    listForUser: (userId: string): ActionRecord[] =>
      data.actions
        .filter((action) => action.userId === userId)
        .reverse()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
        .map(clone),
    /** Moves pending -> executing. Returns false if another request already claimed it. */
    claim: (id: string): boolean => {
      const action = actionById(id);
      if (!action || action.status !== 'pending') return false;
      action.status = 'executing';
      onChange();
      return true;
    },
    release: (id: string): void => {
      const action = actionById(id);
      if (action && action.status === 'executing') action.status = 'pending';
      onChange();
    },
    finish: (id: string, status: 'executed' | 'declined', ledgerId: string): void => {
      const action = actionById(id);
      if (!action) return;
      action.status = status;
      action.decidedAt = nowIso();
      action.ledgerId = ledgerId;
      onChange();
    },
    /** Executions interrupted by a reload never reached the audit trail, so they are pending again. */
    recoverInterrupted: (): void => {
      for (const action of data.actions) if (action.status === 'executing') action.status = 'pending';
      onChange();
    },
    executedOperations: (operation: string): ActionRecord[] =>
      data.actions.filter((action) => action.status === 'executed' && action.mutation.operation === operation).map(clone),
  };

  const tokens = {
    insert: (token: Omit<TokenRecord, 'usedAt'>): void => {
      data.tokens.push({ ...token, usedAt: null });
      onChange();
    },
    byHash: (tokenHash: string): TokenRecord | null => data.tokens.find((token) => token.tokenHash === tokenHash) ?? null,
    markUsed: (tokenHash: string): void => {
      const token = data.tokens.find((candidate) => candidate.tokenHash === tokenHash);
      if (token && token.usedAt === null) token.usedAt = nowIso();
      onChange();
    },
  };

  return { users, sessions, conversations, workspaces, audit, actions, tokens };
};

export type Store = ReturnType<typeof createStore>;

/** Loads the saved data (or starts empty) and returns a store that saves itself shortly after every change. */
export const openStore = async (): Promise<Store> => {
  const data = await loadSnapshot();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = (): void => {
    timer = null;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {
      // Storage is blocked or full: the app keeps working for this session.
    });
  };
  const onChange = (): void => {
    if (timer === null) timer = setTimeout(save, SAVE_DELAY_MS);
  };
  return createStore(data, onChange);
};
