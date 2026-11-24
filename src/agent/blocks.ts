import { createId } from '@/domain/format';
import type {
  AgentRequest,
  ApprovalBlock,
  ApprovalFact,
  ApprovalRisk,
  Citation,
  FailureBlock,
  Mutation,
  TextBlock,
} from '@/domain/types';

import type { ToolCall } from './types';

export const textBlock = (text: string): TextBlock => ({ id: createId('blk'), kind: 'text', text });

type ApprovalInput = {
  title: string;
  summary: string;
  risk: ApprovalRisk;
  facts: readonly ApprovalFact[];
  confirmLabel: string;
  call: ToolCall;
};

export const approvalBlock = ({ call, ...input }: ApprovalInput): ApprovalBlock => {
  const mutation: Mutation = { ...call };
  return { id: createId('blk'), kind: 'approval', decision: { status: 'pending' }, mutation, ...input };
};

export const failureBlock = (title: string, detail: string, retry: AgentRequest | null): FailureBlock => ({
  id: createId('blk'),
  kind: 'failure',
  title,
  detail,
  retry,
});

const SOURCE_BASE_URL = 'https://erp.veridian.example';

export const citation = (title: string, reference: string, system: string, path: string): Citation => ({
  id: createId('cit'),
  title,
  reference,
  system,
  url: `${SOURCE_BASE_URL}/${path}`,
});
