/** Demo accounts, scrypt password check, token sessions and the SessionInfo injected at login. */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

import type { GroundingSource, MenuItem, Mode, SessionInfo } from '@/contract';
import { personas } from '@/domain/personas';
import type { PersonaId } from '@/domain/types';

import { buildMenu, DEFAULT_ENABLED_SOURCES, toGroundingSources } from './catalog';
import type { AuthSessionRecord, Store, UserRecord } from './db';
import { ApiError } from './errors';
import { nowIso, randomId, randomToken, sha256Hex } from './ids';

export const DEMO_PASSWORD = 'spire-demo';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const SCRYPT_KEY_LENGTH = 32;

export const hashPassword = (password: string): string => {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, SCRYPT_KEY_LENGTH);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
};

export const verifyPassword = (password: string, stored: string): boolean => {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

type DemoAccount = { personaId: PersonaId; role: UserRecord['role']; defaultMode: Mode };

const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { personaId: 'ceo', role: 'executive', defaultMode: 'read-only' },
  { personaId: 'cfo', role: 'finance', defaultMode: 'executing' },
  { personaId: 'it', role: 'it', defaultMode: 'executing' },
];

/** Creates the three demo accounts if they are missing. Only a scrypt hash of the password is stored. */
export const seedAccounts = (store: Store): void => {
  for (const account of DEMO_ACCOUNTS) {
    if (store.users.byPersona(account.personaId)) continue;
    const persona = personas[account.personaId];
    store.users.insertIfMissing({
      id: `usr_${account.personaId}`,
      personaId: account.personaId,
      displayName: persona.name,
      title: persona.title,
      initials: persona.initials,
      role: account.role,
      defaultMode: account.defaultMode,
      passwordHash: hashPassword(DEMO_PASSWORD),
    });
  }
};

/* ───────── Failure throttling ───────── */

/** Sliding window counter, e.g. 5 failures per minute per key. In memory: a restart clears it. */
export const createFailureLimiter = (maxFailures: number, windowMs: number) => {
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

export type FailureLimiter = ReturnType<typeof createFailureLimiter>;

/* ───────── Sessions ───────── */

export type AuthContext = {
  user: UserRecord;
  session: AuthSessionRecord;
  /** Sources the user has enabled for this login session. */
  enabledSources: ReadonlySet<string>;
};

export const buildSessionInfo = (auth: AuthContext, sourceBaseUrl: string): SessionInfo => {
  const persona = personas[auth.user.personaId];
  const menu: readonly MenuItem[] = buildMenu(auth.user.role);
  const sources: readonly GroundingSource[] = toGroundingSources(auth.enabledSources, sourceBaseUrl);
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

export const toAuthContext = (user: UserRecord, session: AuthSessionRecord): AuthContext => ({
  user,
  session,
  enabledSources: new Set(session.enabledSources),
});

/** Opens a new login session and returns the plaintext token exactly once. */
export const openSession = (store: Store, user: UserRecord): { token: string; auth: AuthContext } => {
  const token = randomToken();
  const now = Date.now();
  const session: AuthSessionRecord = {
    tokenHash: sha256Hex(token),
    sessionId: randomId('ses', 6),
    userId: user.id,
    mode: user.defaultMode,
    enabledSources: DEFAULT_ENABLED_SOURCES,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
  store.sessions.insert(session);
  return { token, auth: toAuthContext(user, session) };
};

const bearerToken = (header: string | undefined): string | null => {
  if (!header) return null;
  const match = /^Bearer\s+([A-Za-z0-9]+)$/.exec(header.trim());
  return match?.[1] ?? null;
};

/** Resolves an Authorization header to an authenticated context, or throws 401. */
export const authenticate = (store: Store, header: string | undefined): AuthContext => {
  const unauthenticated = new ApiError(401, 'unauthenticated', 'Sign in to continue.');
  const token = bearerToken(header);
  if (!token) throw unauthenticated;
  const session = store.sessions.byTokenHash(sha256Hex(token));
  if (!session) throw unauthenticated;
  if (session.expiresAt <= nowIso()) {
    store.sessions.delete(session.tokenHash);
    throw unauthenticated;
  }
  const user = store.users.byId(session.userId);
  if (!user) throw unauthenticated;
  return toAuthContext(user, session);
};
