import type { AssistantMessage, Session } from '@/domain/types';

export const hasPendingApproval = (session: Session | undefined): boolean =>
  session?.messages.some(
    (message) =>
      message.role === 'assistant' &&
      message.blocks.some(
        (block) => block.kind === 'approval' && 'decision' in block && isPendingDecision(block.decision),
      ),
  ) ?? false;

const isPendingDecision = (decision: unknown): boolean =>
  typeof decision === 'object' && decision !== null && 'status' in decision && decision.status === 'pending';

export const findLatestAssistant = (session: Session | undefined): AssistantMessage | undefined =>
  [...(session?.messages ?? [])]
    .reverse()
    .find((message): message is AssistantMessage => message.role === 'assistant');

/** True while a run is streaming into the session. */
export const isRunning = (session: Session | undefined): boolean =>
  session?.messages.some((message) => message.role === 'assistant' && message.status === 'running') ?? false;

/** Conversations newest first. */
export const sortSessions = (sessions: Readonly<Record<string, Session>>): readonly Session[] =>
  Object.values(sessions).sort((a, b) => b.updatedAt - a.updatedAt);
