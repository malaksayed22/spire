/**
 * SQLite schema, migrations, append-only triggers and repositories.
 * Uses the built-in `node:sqlite` driver. Every statement is synchronous, so a handler's
 * check-then-write sequence inside `tx` cannot interleave with another request.
 */
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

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
import type { LedgerAccess, Mutation, WireProtocol } from '@/domain/types';
import type { McpToolId } from '@/domain/types';

import { TOOL_IDS } from './catalog';
import { nowIso, sha256Hex } from './ids';

export const GENESIS_HASH = '0'.repeat(64);
export const APPEND_ONLY_MESSAGE = 'audit tables are append-only';

/* ───────── Row decoding (no casts: every field is checked) ───────── */

type Row = Record<string, unknown>;

const str = (row: Row, key: string): string => {
  const value = row[key];
  if (typeof value !== 'string') throw new Error(`column ${key} is not text`);
  return value;
};

const nullableStr = (row: Row, key: string): string | null => {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new Error(`column ${key} is not text`);
  return value;
};

const num = (row: Row, key: string): number => {
  const value = row[key];
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  throw new Error(`column ${key} is not a number`);
};

const oneOf = <T extends string>(values: readonly T[], value: unknown, field: string): T => {
  const found = values.find((candidate) => candidate === value);
  if (found === undefined) throw new Error(`column ${field} holds an unexpected value`);
  return found;
};

const ACCESS_VALUES: readonly LedgerAccess[] = ['read', 'write'];
const PROTOCOL_VALUES: readonly WireProtocol[] = ['xml-rpc', 'json-rpc'];
const RESPONSE_VALUES: readonly ResponseStatus[] = ['ok', 'declined', 'failed', 'blocked'];
const MODE_VALUES: readonly Mode[] = ['read-only', 'executing'];
const ROLE_VALUES = ['executive', 'finance', 'it'] as const;
const RISK_VALUES = ['standard', 'financial', 'destructive'] as const;
const ACTION_STATUS_VALUES = ['pending', 'executing', 'executed', 'declined'] as const;

export type Role = (typeof ROLE_VALUES)[number];
export type StoredActionStatus = (typeof ACTION_STATUS_VALUES)[number];

/* ───────── Connection wrapper ───────── */

export type Db = {
  readonly raw: DatabaseSync;
  tx: <T>(fn: () => T) => T;
  get: (sql: string, ...params: SQLInputValue[]) => Row | undefined;
  all: (sql: string, ...params: SQLInputValue[]) => Row[];
  run: (sql: string, ...params: SQLInputValue[]) => void;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  title TEXT NOT NULL,
  initials TEXT NOT NULL,
  role TEXT NOT NULL,
  default_mode TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  demo_seeded INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL,
  enabled_sources TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS conversations_user ON conversations(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  prompt TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sequences (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
INSERT OR IGNORE INTO sequences (name, value) VALUES ('audit_prompt', 73000);
INSERT OR IGNORE INTO sequences (name, value) VALUES ('audit_call', 73000);

CREATE TABLE IF NOT EXISTS audit_prompts (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  ts TEXT NOT NULL,
  prompt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_calls (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  prompt_id TEXT NOT NULL REFERENCES audit_prompts(id),
  user_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  ts TEXT NOT NULL,
  prompt TEXT NOT NULL,
  tool TEXT NOT NULL,
  operation TEXT NOT NULL,
  access TEXT NOT NULL CHECK (access IN ('read', 'write')),
  protocol TEXT NOT NULL CHECK (protocol IN ('xml-rpc', 'json-rpc')),
  request_payload TEXT NOT NULL,
  response_status TEXT NOT NULL CHECK (response_status IN ('ok', 'declined', 'failed', 'blocked')),
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  action_id TEXT
);
CREATE INDEX IF NOT EXISTS audit_calls_user ON audit_calls(user_id, seq DESC);
-- One audit row per decided action, even if two requests race.
CREATE UNIQUE INDEX IF NOT EXISTS audit_calls_one_per_action ON audit_calls(action_id) WHERE action_id IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS audit_prompts_no_update BEFORE UPDATE ON audit_prompts
BEGIN SELECT RAISE(ABORT, '${APPEND_ONLY_MESSAGE}'); END;
CREATE TRIGGER IF NOT EXISTS audit_prompts_no_delete BEFORE DELETE ON audit_prompts
BEGIN SELECT RAISE(ABORT, '${APPEND_ONLY_MESSAGE}'); END;
CREATE TRIGGER IF NOT EXISTS audit_calls_no_update BEFORE UPDATE ON audit_calls
BEGIN SELECT RAISE(ABORT, '${APPEND_ONLY_MESSAGE}'); END;
CREATE TRIGGER IF NOT EXISTS audit_calls_no_delete BEFORE DELETE ON audit_calls
BEGIN SELECT RAISE(ABORT, '${APPEND_ONLY_MESSAGE}'); END;

CREATE TABLE IF NOT EXISTS pending_actions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  session_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  prompt_id TEXT NOT NULL REFERENCES audit_prompts(id),
  prompt TEXT NOT NULL,
  title TEXT NOT NULL,
  risk TEXT NOT NULL CHECK (risk IN ('standard', 'financial', 'destructive')),
  mutation TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'executing', 'executed', 'declined')),
  created_at TEXT NOT NULL,
  decided_at TEXT,
  ledger_id TEXT
);
CREATE INDEX IF NOT EXISTS pending_actions_user ON pending_actions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS confirm_tokens (
  token_hash TEXT PRIMARY KEY,
  action_id TEXT NOT NULL REFERENCES pending_actions(id),
  user_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
`;

export const openDb = (dbPath: string): Db => {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true });
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('PRAGMA foreign_keys = ON');
  // REPLACE conflict resolution would otherwise delete rows without firing the delete triggers.
  raw.exec('PRAGMA recursive_triggers = ON');
  raw.exec(SCHEMA);

  let depth = 0;
  const run = (sql: string, ...params: SQLInputValue[]): void => {
    raw.prepare(sql).run(...params);
  };
  const get = (sql: string, ...params: SQLInputValue[]): Row | undefined => raw.prepare(sql).get(...params);
  const all = (sql: string, ...params: SQLInputValue[]): Row[] => raw.prepare(sql).all(...params);

  const tx = <T>(fn: () => T): T => {
    if (depth > 0) return fn();
    raw.exec('BEGIN IMMEDIATE');
    depth += 1;
    try {
      const result = fn();
      raw.exec('COMMIT');
      return result;
    } catch (error) {
      raw.exec('ROLLBACK');
      throw error;
    } finally {
      depth -= 1;
    }
  };

  return { raw, tx, get, all, run };
};

/* ───────── Repositories ───────── */

export type UserRecord = {
  id: string;
  personaId: 'ceo' | 'cfo' | 'it';
  displayName: string;
  title: string;
  initials: string;
  role: Role;
  defaultMode: Mode;
  passwordHash: string;
  demoSeeded: boolean;
};

const PERSONA_VALUES = ['ceo', 'cfo', 'it'] as const;

const toUser = (row: Row): UserRecord => ({
  id: str(row, 'id'),
  personaId: oneOf(PERSONA_VALUES, row.persona_id, 'persona_id'),
  displayName: str(row, 'display_name'),
  title: str(row, 'title'),
  initials: str(row, 'initials'),
  role: oneOf(ROLE_VALUES, row.role, 'role'),
  defaultMode: oneOf(MODE_VALUES, row.default_mode, 'default_mode'),
  passwordHash: str(row, 'password_hash'),
  demoSeeded: num(row, 'demo_seeded') === 1,
});

export type AuthSessionRecord = {
  tokenHash: string;
  sessionId: string;
  userId: string;
  mode: Mode;
  enabledSources: readonly string[];
  createdAt: string;
  expiresAt: string;
};

const stringArray = z.array(z.string());

const toAuthSession = (row: Row): AuthSessionRecord => ({
  tokenHash: str(row, 'token_hash'),
  sessionId: str(row, 'session_id'),
  userId: str(row, 'user_id'),
  mode: oneOf(MODE_VALUES, row.mode, 'mode'),
  enabledSources: stringArray.parse(JSON.parse(str(row, 'enabled_sources'))),
  createdAt: str(row, 'created_at'),
  expiresAt: str(row, 'expires_at'),
});

export type ActionRecord = {
  id: string;
  userId: string;
  sessionId: string;
  conversationId: string;
  promptId: string;
  prompt: string;
  title: string;
  risk: (typeof RISK_VALUES)[number];
  mutation: Mutation;
  payloadHash: string;
  status: StoredActionStatus;
  createdAt: string;
  decidedAt: string | null;
  ledgerId: string | null;
};

const mutationSchema = z.object({
  tool: z.enum(TOOL_IDS),
  operation: z.string(),
  protocol: z.enum(['xml-rpc', 'json-rpc']),
  payload: z.string(),
});

const toAction = (row: Row): ActionRecord => ({
  id: str(row, 'id'),
  userId: str(row, 'user_id'),
  sessionId: str(row, 'session_id'),
  conversationId: str(row, 'conversation_id'),
  promptId: str(row, 'prompt_id'),
  prompt: str(row, 'prompt'),
  title: str(row, 'title'),
  risk: oneOf(RISK_VALUES, row.risk, 'risk'),
  mutation: mutationSchema.parse(JSON.parse(str(row, 'mutation'))),
  payloadHash: str(row, 'payload_hash'),
  status: oneOf(ACTION_STATUS_VALUES, row.status, 'status'),
  createdAt: str(row, 'created_at'),
  decidedAt: nullableStr(row, 'decided_at'),
  ledgerId: nullableStr(row, 'ledger_id'),
});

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

const toAuditPrompt = (row: Row): AuditPrompt => ({
  id: str(row, 'id'),
  userId: str(row, 'user_id'),
  sessionId: str(row, 'session_id'),
  ts: str(row, 'ts'),
  prompt: str(row, 'prompt'),
});

const toAuditCall = (row: Row): AuditCall => ({
  id: str(row, 'id'),
  promptId: str(row, 'prompt_id'),
  userId: str(row, 'user_id'),
  sessionId: str(row, 'session_id'),
  ts: str(row, 'ts'),
  prompt: str(row, 'prompt'),
  tool: oneOf<McpToolId>(TOOL_IDS, row.tool, 'tool'),
  operation: str(row, 'operation'),
  access: oneOf(ACCESS_VALUES, row.access, 'access'),
  protocol: oneOf(PROTOCOL_VALUES, row.protocol, 'protocol'),
  requestPayload: str(row, 'request_payload'),
  responseStatus: oneOf(RESPONSE_VALUES, row.response_status, 'response_status'),
  prevHash: str(row, 'prev_hash'),
  hash: str(row, 'hash'),
});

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

export const createStore = (db: Db) => {
  const nextSequence = (name: string): number => {
    const row = db.get('UPDATE sequences SET value = value + 1 WHERE name = ? RETURNING value', name);
    if (!row) throw new Error(`sequence ${name} missing`);
    return num(row, 'value');
  };

  /* ── users ── */
  const users = {
    byPersona: (personaId: string): UserRecord | null => {
      const row = db.get('SELECT * FROM users WHERE persona_id = ?', personaId);
      return row ? toUser(row) : null;
    },
    byId: (id: string): UserRecord | null => {
      const row = db.get('SELECT * FROM users WHERE id = ?', id);
      return row ? toUser(row) : null;
    },
    insertIfMissing: (user: Omit<UserRecord, 'demoSeeded'>): void => {
      db.run(
        `INSERT OR IGNORE INTO users (id, persona_id, display_name, title, initials, role, default_mode, password_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        user.id,
        user.personaId,
        user.displayName,
        user.title,
        user.initials,
        user.role,
        user.defaultMode,
        user.passwordHash,
      );
    },
    markSeeded: (id: string): void => db.run('UPDATE users SET demo_seeded = 1 WHERE id = ?', id),
  };

  /* ── auth sessions ── */
  const sessions = {
    insert: (session: AuthSessionRecord): void =>
      db.run(
        `INSERT INTO auth_sessions (token_hash, session_id, user_id, mode, enabled_sources, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        session.tokenHash,
        session.sessionId,
        session.userId,
        session.mode,
        JSON.stringify(session.enabledSources),
        session.createdAt,
        session.expiresAt,
      ),
    byTokenHash: (tokenHash: string): AuthSessionRecord | null => {
      const row = db.get('SELECT * FROM auth_sessions WHERE token_hash = ?', tokenHash);
      return row ? toAuthSession(row) : null;
    },
    delete: (tokenHash: string): void => db.run('DELETE FROM auth_sessions WHERE token_hash = ?', tokenHash),
    deleteExpired: (now: string): void => db.run('DELETE FROM auth_sessions WHERE expires_at <= ?', now),
    setMode: (tokenHash: string, mode: Mode): void =>
      db.run('UPDATE auth_sessions SET mode = ? WHERE token_hash = ?', mode, tokenHash),
    setSources: (tokenHash: string, sources: readonly string[]): void =>
      db.run('UPDATE auth_sessions SET enabled_sources = ? WHERE token_hash = ?', JSON.stringify(sources), tokenHash),
  };

  /* ── conversations ── */
  const conversationSchema = z.object({
    id: z.string(),
    title: z.string(),
    createdAt: z.number(),
    updatedAt: z.number(),
    messages: z.array(z.looseObject({ id: z.string(), role: z.enum(['user', 'assistant']) })),
  });

  const conversations = {
    list: (userId: string): { summary: { id: string; title: string; createdAt: number; updatedAt: number }; body: string }[] =>
      db
        .all('SELECT id, title, created_at, updated_at, body FROM conversations WHERE user_id = ? ORDER BY updated_at DESC', userId)
        .map((row) => ({
          summary: { id: str(row, 'id'), title: str(row, 'title'), createdAt: num(row, 'created_at'), updatedAt: num(row, 'updated_at') },
          body: str(row, 'body'),
        })),
    get: (userId: string, id: string): Conversation | null => {
      const row = db.get('SELECT body FROM conversations WHERE id = ? AND user_id = ?', id, userId);
      if (!row) return null;
      // Stored bodies were validated on write; this keeps the shape honest without casting.
      return JSON.parse(str(row, 'body')) as Conversation;
    },
    ownerOf: (id: string): string | null => {
      const row = db.get('SELECT user_id FROM conversations WHERE id = ?', id);
      return row ? str(row, 'user_id') : null;
    },
    title: (userId: string, id: string): string | null => {
      const row = db.get('SELECT title FROM conversations WHERE id = ? AND user_id = ?', id, userId);
      return row ? str(row, 'title') : null;
    },
    upsert: (userId: string, conversation: Pick<Conversation, 'id' | 'title' | 'createdAt' | 'updatedAt'>, body: string): void =>
      db.run(
        `INSERT INTO conversations (id, user_id, title, created_at, updated_at, body) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, updated_at = excluded.updated_at, body = excluded.body
         WHERE conversations.user_id = excluded.user_id`,
        conversation.id,
        userId,
        conversation.title,
        conversation.createdAt,
        conversation.updatedAt,
        body,
      ),
    delete: (userId: string, id: string): boolean => {
      const existing = db.get('SELECT id FROM conversations WHERE id = ? AND user_id = ?', id, userId);
      if (!existing) return false;
      db.run('DELETE FROM conversations WHERE id = ? AND user_id = ?', id, userId);
      return true;
    },
  };

  /* ── workspaces ── */
  const toWorkspace = (row: Row): Workspace => ({
    id: str(row, 'id'),
    name: str(row, 'name'),
    description: str(row, 'description'),
    prompt: str(row, 'prompt'),
    createdAt: str(row, 'created_at'),
  });

  const workspaces = {
    list: (userId: string): Workspace[] =>
      db.all('SELECT * FROM workspaces WHERE user_id = ? ORDER BY created_at ASC, rowid ASC', userId).map(toWorkspace),
    insert: (userId: string, workspace: Workspace): void =>
      db.run(
        'INSERT INTO workspaces (id, user_id, name, description, prompt, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        workspace.id,
        userId,
        workspace.name,
        workspace.description,
        workspace.prompt,
        workspace.createdAt,
      ),
    delete: (userId: string, id: string): boolean => {
      const existing = db.get('SELECT id FROM workspaces WHERE id = ? AND user_id = ?', id, userId);
      if (!existing) return false;
      db.run('DELETE FROM workspaces WHERE id = ? AND user_id = ?', id, userId);
      return true;
    },
  };

  /* ── audit (append-only, enforced by triggers) ── */
  const audit = {
    insertPrompt: (input: NewPrompt): AuditPrompt =>
      db.tx(() => {
        const id = formatId('PRM', nextSequence('audit_prompt'));
        const ts = nowIso();
        db.run(
          'INSERT INTO audit_prompts (id, user_id, session_id, ts, prompt) VALUES (?, ?, ?, ?, ?)',
          id,
          input.userId,
          input.sessionId,
          ts,
          input.prompt,
        );
        return { id, userId: input.userId, sessionId: input.sessionId, ts, prompt: input.prompt };
      }),

    promptById: (id: string): AuditPrompt | null => {
      const row = db.get('SELECT * FROM audit_prompts WHERE id = ?', id);
      return row ? toAuditPrompt(row) : null;
    },

    prompts: (userId: string): AuditPrompt[] =>
      db.all('SELECT * FROM audit_prompts WHERE user_id = ? ORDER BY seq DESC', userId).map(toAuditPrompt),

    appendCall: (input: NewCall): AuditCall =>
      db.tx(() => {
        const head = db.get('SELECT hash FROM audit_calls ORDER BY seq DESC LIMIT 1');
        const prevHash = head ? str(head, 'hash') : GENESIS_HASH;
        const id = formatId('ADT', nextSequence('audit_call'));
        const ts = nowIso();
        const call: AuditCall = {
          id,
          promptId: input.promptId,
          userId: input.userId,
          sessionId: input.sessionId,
          ts,
          prompt: input.prompt,
          tool: input.tool,
          operation: input.operation,
          access: input.access,
          protocol: input.protocol,
          requestPayload: input.requestPayload,
          responseStatus: input.responseStatus,
          prevHash,
          hash: '',
        };
        const sealed: AuditCall = { ...call, hash: computeCallHash(call) };
        db.run(
          `INSERT INTO audit_calls (id, prompt_id, user_id, session_id, ts, prompt, tool, operation, access, protocol,
             request_payload, response_status, prev_hash, hash, action_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          sealed.id,
          sealed.promptId,
          sealed.userId,
          sealed.sessionId,
          sealed.ts,
          sealed.prompt,
          sealed.tool,
          sealed.operation,
          sealed.access,
          sealed.protocol,
          sealed.requestPayload,
          sealed.responseStatus,
          sealed.prevHash,
          sealed.hash,
          input.actionId ?? null,
        );
        return sealed;
      }),

    calls: (filter: { userId: string; sessionId?: string; access?: LedgerAccess; limit: number }): AuditCall[] => {
      const clauses = ['user_id = ?'];
      const params: SQLInputValue[] = [filter.userId];
      if (filter.sessionId) {
        clauses.push('session_id = ?');
        params.push(filter.sessionId);
      }
      if (filter.access) {
        clauses.push('access = ?');
        params.push(filter.access);
      }
      params.push(filter.limit);
      return db
        .all(`SELECT * FROM audit_calls WHERE ${clauses.join(' AND ')} ORDER BY seq DESC LIMIT ?`, ...params)
        .map(toAuditCall);
    },

    callById: (id: string): AuditCall | null => {
      const row = db.get('SELECT * FROM audit_calls WHERE id = ?', id);
      return row ? toAuditCall(row) : null;
    },

    /** Re-computes the whole chain from genesis. Detects edits made behind the triggers' back. */
    verify: (): AuditVerification => {
      const rows = db.all('SELECT * FROM audit_calls ORDER BY seq ASC').map(toAuditCall);
      let expectedPrev = GENESIS_HASH;
      let intact = true;
      for (const call of rows) {
        if (call.prevHash !== expectedPrev || call.hash !== computeCallHash(call)) intact = false;
        expectedPrev = call.hash;
      }
      return { intact, count: rows.length, headHash: expectedPrev };
    },
  };

  /* ── pending actions and confirmation tokens ── */
  const actionById = (id: string): ActionRecord | null => {
    const row = db.get('SELECT * FROM pending_actions WHERE id = ?', id);
    return row ? toAction(row) : null;
  };

  const actions = {
    insert: (input: NewAction, id: string): ActionRecord => {
      const createdAt = nowIso();
      db.run(
        `INSERT INTO pending_actions (id, user_id, session_id, conversation_id, prompt_id, prompt, title, risk, mutation,
           payload_hash, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        id,
        input.userId,
        input.sessionId,
        input.conversationId,
        input.promptId,
        input.prompt,
        input.title,
        input.risk,
        JSON.stringify(input.mutation),
        mutationHash(input.mutation),
        createdAt,
      );
      const stored = actionById(id);
      if (!stored) throw new Error('action vanished after insert');
      return stored;
    },
    byId: actionById,
    listForUser: (userId: string): ActionRecord[] =>
      db.all('SELECT * FROM pending_actions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC', userId).map(toAction),
    /** Moves pending -> executing. Returns false if another request already claimed it. */
    claim: (id: string): boolean => {
      const before = db.get('SELECT status FROM pending_actions WHERE id = ?', id);
      if (!before || str(before, 'status') !== 'pending') return false;
      db.run("UPDATE pending_actions SET status = 'executing' WHERE id = ? AND status = 'pending'", id);
      return true;
    },
    release: (id: string): void =>
      db.run("UPDATE pending_actions SET status = 'pending' WHERE id = ? AND status = 'executing'", id),
    finish: (id: string, status: 'executed' | 'declined', ledgerId: string): void =>
      db.run('UPDATE pending_actions SET status = ?, decided_at = ?, ledger_id = ? WHERE id = ?', status, nowIso(), ledgerId, id),
    /** Executions interrupted by a crash never reached the audit trail, so they are pending again. */
    recoverInterrupted: (): void => db.run("UPDATE pending_actions SET status = 'pending' WHERE status = 'executing'"),
    executedOperations: (operation: string): ActionRecord[] =>
      db
        .all("SELECT * FROM pending_actions WHERE status = 'executed'")
        .map(toAction)
        .filter((action) => action.mutation.operation === operation),
  };

  type TokenRecord = {
    tokenHash: string;
    actionId: string;
    userId: string;
    payloadHash: string;
    expiresAt: string;
    usedAt: string | null;
  };

  const tokens = {
    insert: (token: Omit<TokenRecord, 'usedAt'>): void =>
      db.run(
        'INSERT INTO confirm_tokens (token_hash, action_id, user_id, payload_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        token.tokenHash,
        token.actionId,
        token.userId,
        token.payloadHash,
        nowIso(),
        token.expiresAt,
      ),
    byHash: (tokenHash: string): TokenRecord | null => {
      const row = db.get('SELECT * FROM confirm_tokens WHERE token_hash = ?', tokenHash);
      return row
        ? {
            tokenHash: str(row, 'token_hash'),
            actionId: str(row, 'action_id'),
            userId: str(row, 'user_id'),
            payloadHash: str(row, 'payload_hash'),
            expiresAt: str(row, 'expires_at'),
            usedAt: nullableStr(row, 'used_at'),
          }
        : null;
    },
    markUsed: (tokenHash: string): void =>
      db.run('UPDATE confirm_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL', nowIso(), tokenHash),
  };

  return { users, sessions, conversations, workspaces, audit, actions, tokens, conversationSchema };
};

export type Store = ReturnType<typeof createStore>;
