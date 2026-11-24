import { useMemo } from 'react';

import type { AuditCall } from '@/contract/api';
import type { AssistantMessage, Message, Session } from '@/domain/types';
import { useActiveSessionId } from '@/features/navigation/useActiveSessionId';
import { useShell } from '@/features/shell/ShellProvider';
import type { EvidenceRequest } from '@/features/shell/ShellProvider';
import { useSpireSelector } from '@/state/SpireProvider';
import { findLatestAssistant } from '@/state/selectors';

/** Allowance for the gap between the browser's clock and the server's when matching ledger lines to a message. */
const CLOCK_SKEW_MS = 5000;

export type AuditSubject = {
  /** The answer the pane describes: the one the user asked evidence for, otherwise the latest in the open conversation. */
  message: AssistantMessage | undefined;
  /** Set only when `message` is there because of an evidence request. */
  evidence: EvidenceRequest | null;
  /** The conversation `message` belongs to. */
  sessionId: string | null;
  /** True for ledger lines the answer caused. */
  ownsLedgerEntry: (entry: AuditCall) => boolean;
};

const findMessage = (
  sessions: Readonly<Record<string, Session>>,
  messageId: string,
): { session: Session; message: AssistantMessage } | null => {
  for (const session of Object.values(sessions)) {
    const message = session.messages.find(
      (candidate): candidate is AssistantMessage => candidate.role === 'assistant' && candidate.id === messageId,
    );
    if (message) return { session, message };
  }
  return null;
};

/** Ledger lines caused by an answer: calls of its conversation made between its prompt and the next one. */
const ledgerWindow = (session: Session, message: AssistantMessage): { from: number; to: number } => {
  const index = session.messages.findIndex((candidate: Message) => candidate.id === message.id);
  const before = session.messages.slice(0, Math.max(index, 0));
  const prompt = [...before].reverse().find((candidate) => candidate.role === 'user');
  const next = session.messages.slice(index + 1).find((candidate) => candidate.role === 'user');
  return { from: (prompt?.at ?? message.at) - CLOCK_SKEW_MS, to: next ? next.at - CLOCK_SKEW_MS : Number.POSITIVE_INFINITY };
};

/** Which answer the right pane is about, and which ledger lines belong to it. */
export const useAuditSubject = (): AuditSubject => {
  const activeSessionId = useActiveSessionId();
  const sessions = useSpireSelector((state) => state.sessions);
  const { evidence } = useShell();

  return useMemo<AuditSubject>(() => {
    const requested = evidence ? findMessage(sessions, evidence.messageId) : null;
    const session = requested?.session ?? (activeSessionId ? sessions[activeSessionId] : undefined);
    const message = requested?.message ?? findLatestAssistant(session);
    const window = session && message ? ledgerWindow(session, message) : null;
    return {
      message,
      evidence: requested ? evidence : null,
      sessionId: session?.id ?? null,
      ownsLedgerEntry: (entry) => {
        if (!window || !session || entry.sessionId !== session.id) return false;
        const at = Date.parse(entry.ts);
        return at >= window.from && at < window.to;
      },
    };
  }, [activeSessionId, sessions, evidence]);
};
