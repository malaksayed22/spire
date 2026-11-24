/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { SourceId } from '../../catalog';
import { SOURCE_DEFINITIONS } from '../../catalog';
import { randomId } from '../../ids';
import type {
  AgentRequest,
  ApprovalBlock,
  ApprovalFact,
  ApprovalRisk,
  Block,
  Citation,
  FailureBlock,
  Mutation,
  TableBlock,
  TextBlock,
} from '@/domain/types';

import type { ScenarioInput, ToolCall } from './types';

export const createId = (prefix: string): string => randomId(prefix);

export const textBlock = (text: string): TextBlock => ({ id: createId('blk'), kind: 'text', text });

type ApprovalInput = {
  title: string;
  summary: string;
  risk: ApprovalRisk;
  facts: readonly ApprovalFact[];
  confirmLabel: string;
  call: ToolCall;
};

/** `actionId` is empty here: the run registers the pending action and fills it in when the block is sent. */
export const approvalBlock = ({ call, ...input }: ApprovalInput): ApprovalBlock => {
  const mutation: Mutation = { ...call };
  return { id: createId('blk'), kind: 'approval', actionId: '', decision: { status: 'pending' }, mutation, ...input };
};

type FailureInput = {
  title: string;
  detail: string;
  step: string | null;
  advice: string;
  correlationId: string;
  retry: AgentRequest | null;
};

export const failureBlock = (input: FailureInput): FailureBlock => ({ id: createId('blk'), kind: 'failure', ...input });

type CitationInput = {
  sourceId: SourceId;
  title: string;
  /** Record identifier in the source system. */
  reference: string;
  /** Path under the source base URL. */
  path: string;
  claim: string;
  /** System name shown to the user. Defaults to the source's system. */
  system?: string;
};

export const citation = (input: ScenarioInput, spec: CitationInput): Citation => ({
  id: createId('cit'),
  title: spec.title,
  reference: spec.reference,
  system: spec.system ?? SOURCE_DEFINITIONS.find((source) => source.id === spec.sourceId)?.system ?? spec.sourceId,
  url: `${input.sourceBaseUrl}/${spec.path}`,
  claim: spec.claim,
  sourceId: spec.sourceId,
});

export const isApprovalBlock = (block: Block): block is ApprovalBlock => block.kind === 'approval';

export const isTableBlock = (block: Block): block is TableBlock => block.kind === 'table';
