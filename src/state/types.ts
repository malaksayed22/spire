import type { AuditCall, AuditVerification, CommandEntry, SessionInfo, StreamEvent } from '@/contract/api';
import type { AgentRequest, Block, Message, RunStatus, Session } from '@/domain/types';

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated';

export type AuthState = {
  status: AuthStatus;
  token: string | null;
  session: SessionInfo | null;
};

/** Where a conversation is in its life on this device. Summaries arrive first; messages are fetched on open. */
export type ConversationLoad = 'summary' | 'loading' | 'loaded' | 'missing' | 'error';

export type Prefs = {
  /** Session-tree groups the user collapsed. */
  collapsedGroups: readonly string[];
  /** Whether the user left the docked Run settings pane open. Unset means the layout default (open on wide screens). */
  rightPaneOpen?: boolean;
};

export const DEFAULT_PREFS: Prefs = { collapsedGroups: [] };

/** Why an approval did not go through. The block stays pending; the card renders the matching affordance. */
export type ApprovalNotice =
  | { kind: 'read_only' }
  | { kind: 'invalid_credentials'; message: string }
  | { kind: 'error'; message: string; correlationId: string };

export type SearchResults = { query: string; ids: readonly string[] };

export type SpireState = {
  auth: AuthState;
  /** The signed-in persona's conversations. Summaries have no messages until opened. */
  sessions: Readonly<Record<string, Session>>;
  conversationLoad: Readonly<Record<string, ConversationLoad>>;
  /** False until the first list of conversation summaries has come back. */
  sessionsLoaded: boolean;
  searchResults: SearchResults | null;
  /** Server audit store, oldest first, deduplicated by id. */
  ledger: readonly AuditCall[];
  verification: AuditVerification | null;
  /** Slash-palette entries for this role. */
  commands: readonly CommandEntry[];
  /** Raw stream events per assistant message, for the raw-payload view. In memory only. */
  runLogs: Readonly<Record<string, readonly StreamEvent[]>>;
  approvalNotices: Readonly<Record<string, ApprovalNotice>>;
  prefs: Prefs;
};

export type SpireAction =
  | { type: 'auth-loading' }
  | { type: 'auth-anonymous' }
  | { type: 'auth-authenticated'; token: string; session: SessionInfo }
  | { type: 'session-info-updated'; session: SessionInfo }
  | { type: 'state-reset' }
  /** Keeps the signed-in identity, drops everything cached for the previous one. */
  | { type: 'workspace-reset' }
  | { type: 'conversations-listed'; sessions: readonly Session[] }
  | { type: 'conversation-loading'; sessionId: string }
  | { type: 'conversation-loaded'; session: Session }
  | { type: 'conversation-load-failed'; sessionId: string; reason: 'missing' | 'error' }
  | { type: 'conversation-removed'; sessionId: string }
  | { type: 'search-results'; results: SearchResults | null }
  | { type: 'session-created'; session: Session }
  | { type: 'messages-appended'; sessionId: string; messages: readonly Message[] }
  | { type: 'stream-event'; sessionId: string; messageId: string; event: StreamEvent; raw: StreamEvent; retry: AgentRequest | null }
  | { type: 'block-replaced'; sessionId: string; messageId: string; block: Block }
  | { type: 'block-updated'; sessionId: string; messageId: string; blockId: string; update: (block: Block) => Block }
  | { type: 'disambiguations-dismissed'; sessionId: string }
  | { type: 'message-status-set'; sessionId: string; messageId: string; status: RunStatus }
  | { type: 'blocked-steps-settled'; sessionId: string; messageId: string; label: string }
  | { type: 'ledger-set'; entries: readonly AuditCall[] }
  | { type: 'ledger-appended'; entry: AuditCall }
  | { type: 'verification-set'; verification: AuditVerification | null }
  | { type: 'commands-set'; commands: readonly CommandEntry[] }
  | { type: 'approval-notice-set'; blockId: string; notice: ApprovalNotice | null }
  | { type: 'prefs-set'; prefs: Prefs };
