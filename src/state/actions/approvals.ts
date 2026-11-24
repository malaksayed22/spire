import * as api from '@/api/endpoints';
import { isApiError, newClientCorrelationId } from '@/api/errors';
import type { ApprovalBlock, ApprovalDecision, AssistantMessage } from '@/domain/types';
import { approvalBlockSchema } from '@/features/blocks/schemas';

import type { ApprovalNotice } from '../types';
import type { ActionContext } from './context';

const isApproval = (block: unknown): block is ApprovalBlock => approvalBlockSchema.safeParse(block).success;

const noticeFor = (error: unknown): ApprovalNotice => {
  if (!isApiError(error)) {
    return {
      kind: 'error',
      message: 'The action could not be completed. Nothing was changed.',
      correlationId: newClientCorrelationId(),
    };
  }
  switch (error.code) {
    case 'read_only_mode':
      return { kind: 'read_only' };
    case 'invalid_credentials':
      return { kind: 'invalid_credentials', message: 'That password is not correct. Nothing was changed.' };
    case 'already_decided':
      return { kind: 'error', message: 'This action was already decided.', correlationId: error.correlationId };
    case 'network_error':
      return { kind: 'error', message: error.message, correlationId: error.correlationId };
    default:
      return {
        kind: 'error',
        message: 'The action could not be completed. Nothing was changed.',
        correlationId: error.correlationId,
      };
  }
};

export const createApprovalActions = ({ store, persistence, runs }: ActionContext) => {
  const { dispatch, getState } = store;

  const findApproval = (sessionId: string, messageId: string, blockId: string): ApprovalBlock | undefined => {
    const message = getState().sessions[sessionId]?.messages.find(
      (candidate): candidate is AssistantMessage => candidate.role === 'assistant' && candidate.id === messageId,
    );
    const block = message?.blocks.find((candidate) => candidate.id === blockId);
    return isApproval(block) ? block : undefined;
  };

  const setDecision = (sessionId: string, messageId: string, blockId: string, decision: ApprovalDecision): void => {
    dispatch({
      type: 'block-updated',
      sessionId,
      messageId,
      blockId,
      update: (block) => (isApproval(block) ? { ...block, decision } : block),
    });
  };

  const approve = async (block: ApprovalBlock, sessionId: string, messageId: string, password: string | undefined) => {
    setDecision(sessionId, messageId, block.id, { status: 'executing' });
    dispatch({ type: 'message-status-set', sessionId, messageId, status: 'running' });
    try {
      const challenge = await api.challengeAction(block.actionId, block.risk === 'destructive' ? password : undefined);
      const result = await api.executeAction(block.actionId, challenge.confirmToken);
      // Only a success from the server marks the action executed.
      setDecision(sessionId, messageId, block.id, { status: 'executed', ledgerId: result.ledgerId });
      dispatch({ type: 'ledger-appended', entry: result.entry });
      dispatch({ type: 'blocked-steps-settled', sessionId, messageId, label: 'Approved' });
      dispatch({ type: 'message-status-set', sessionId, messageId, status: 'complete' });
    } catch (error) {
      setDecision(sessionId, messageId, block.id, { status: 'pending' });
      dispatch({ type: 'message-status-set', sessionId, messageId, status: 'awaiting-input' });
      dispatch({ type: 'approval-notice-set', blockId: block.id, notice: noticeFor(error) });
    }
  };

  const decline = async (block: ApprovalBlock, sessionId: string, messageId: string) => {
    try {
      const result = await api.declineAction(block.actionId);
      setDecision(sessionId, messageId, block.id, { status: 'declined' });
      dispatch({ type: 'ledger-appended', entry: result.entry });
      dispatch({ type: 'blocked-steps-settled', sessionId, messageId, label: 'Declined' });
      dispatch({ type: 'message-status-set', sessionId, messageId, status: 'complete' });
    } catch (error) {
      dispatch({ type: 'approval-notice-set', blockId: block.id, notice: noticeFor(error) });
    }
  };

  /**
   * Approves or declines a held action. The server enforces the gate: destructive actions need the
   * user's password at /challenge, every approval needs the resulting token at /execute.
   * A second press while a request is in flight is ignored.
   */
  const decideApproval = async (
    sessionId: string,
    messageId: string,
    blockId: string,
    decision: 'approve' | 'decline',
    password?: string,
  ): Promise<void> => {
    const block = findApproval(sessionId, messageId, blockId);
    if (!block || block.decision.status !== 'pending' || runs.decisions.has(block.actionId)) return;
    runs.decisions.add(block.actionId);
    dispatch({ type: 'approval-notice-set', blockId, notice: null });
    try {
      if (decision === 'approve') await approve(block, sessionId, messageId, password);
      else await decline(block, sessionId, messageId);
    } finally {
      runs.decisions.delete(block.actionId);
      void persistence.flush(sessionId);
    }
  };

  return { decideApproval };
};
