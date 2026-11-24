import { useMemo } from 'react';

import type { AuditCall, CommandEntry, SessionInfo, StreamEvent } from '@/contract/api';
import type { Session } from '@/domain/types';

import { sortSessions } from './selectors';
import { useSpireSelector } from './SpireProvider';
import type { ApprovalNotice, AuthStatus, ConversationLoad } from './types';

const NO_EVENTS: readonly StreamEvent[] = [];

export const useAuthStatus = (): AuthStatus => useSpireSelector((state) => state.auth.status);

/** The signed-in identity as the server described it (menu, mode, suggestions), or null when signed out. */
export const useSessionInfo = (): SessionInfo | null => useSpireSelector((state) => state.auth.session);

export const useSession = (sessionId: string | null): Session | undefined =>
  useSpireSelector((state) => (sessionId ? state.sessions[sessionId] : undefined));

export const useConversationLoad = (sessionId: string | null): ConversationLoad | undefined =>
  useSpireSelector((state) => (sessionId ? state.conversationLoad[sessionId] : undefined));

/** The signed-in persona's conversations, newest first. */
export const useSessions = (): readonly Session[] => {
  const sessions = useSpireSelector((state) => state.sessions);
  return useMemo(() => sortSessions(sessions), [sessions]);
};

/** Audit entries for the signed-in persona, newest first. */
export const useLedger = (): readonly AuditCall[] => {
  const ledger = useSpireSelector((state) => state.ledger);
  return useMemo(() => [...ledger].reverse(), [ledger]);
};

export const useCommands = (): readonly CommandEntry[] => useSpireSelector((state) => state.commands);

export const useApprovalNotice = (blockId: string): ApprovalNotice | null =>
  useSpireSelector((state) => state.approvalNotices[blockId] ?? null);

/** The raw stream events of one answer, for the raw-payload view. Empty after a reload. */
export const useRunLog = (messageId: string): readonly StreamEvent[] =>
  useSpireSelector((state) => state.runLogs[messageId] ?? NO_EVENTS);
