import { messageSchema } from '@/api/schemas';
import type { RawConversation } from '@/api/schemas';
import type { AssistantMessage, Block, Message, PersonaId, Session, UnknownBlock } from '@/domain/types';
import { parseBlock } from '@/features/blocks/registry';

import { failureBlockId, failureForInterruptedRun, failureForInvalidBlock } from './failure';

const isExecuting = (block: UnknownBlock): boolean => {
  const decision = block.decision;
  return typeof decision === 'object' && decision !== null && 'status' in decision && decision.status === 'executing';
};

const sanitizeBlock = (block: Block): Block => {
  const parsed = parseBlock(block);
  if (!parsed.ok) return failureForInvalidBlock(block.id, block.kind);
  // An approval stored mid-request cannot be resumed; the server rejects a repeat if it already went through.
  if (parsed.block.kind === 'approval' && isExecuting(parsed.block)) {
    return { ...parsed.block, decision: { status: 'pending' } };
  }
  return parsed.block;
};

/** A message stored as "running" has no live stream after a reload: it ended when the app did. */
const settleInterrupted = (message: AssistantMessage): AssistantMessage => {
  if (message.status !== 'running') return message;
  const failureId = failureBlockId(message.id);
  const hasFailure = message.blocks.some((block) => block.kind === 'failure');
  return {
    ...message,
    status: 'failed',
    steps: message.steps.map((step) => (step.status === 'running' ? { ...step, status: 'failed' as const } : step)),
    blocks: hasFailure ? message.blocks : [...message.blocks, { ...failureForInterruptedRun(message.id), id: failureId }],
  };
};

const sanitizeMessage = (message: Message): Message =>
  message.role === 'assistant'
    ? settleInterrupted({ ...message, blocks: message.blocks.map(sanitizeBlock) })
    : message;

/**
 * Turns a stored conversation into a Session: drops messages that do not match the contract,
 * re-validates every block against its registered schema, and settles runs the reload interrupted.
 */
export const sanitizeConversation = (raw: RawConversation, ownerId: PersonaId): Session => ({
  id: raw.id,
  ownerId,
  title: raw.title,
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
  messages: raw.messages.flatMap((candidate) => {
    const parsed = messageSchema.safeParse(candidate);
    return parsed.success ? [sanitizeMessage(parsed.data)] : [];
  }),
});
