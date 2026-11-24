import { getTool } from '@/domain/tools';
import type { LedgerDraft, Mutation, PersonaId, RunStep, StepStatus } from '@/domain/types';

import { COMMIT_STEP_SUFFIX, concludeRun } from './planRun';
import type { PlannedStep, RunConclusion } from './planRun';
import type { Scenario, ScenarioParams } from './types';

const COMMIT_DURATION_MS = 900;
const VERIFY_DURATION_MS = 400;

const wait = (durationMs: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });

/** What a run reports back. The UI layer implements it; the agent layer never imports UI state. */
export type RunSink = {
  stepChanged: (stepId: string, status: StepStatus) => void;
  /** Appends to the audit ledger and returns the sealed entry's id. */
  ledgerAppended: (draft: LedgerDraft) => string;
  finished: (conclusion: RunConclusion) => void;
};

export type RunContext = {
  ownerId: PersonaId;
  sessionId: string;
  messageId: string;
  /** The exact user prompt, stored beside every tool call it caused. */
  prompt: string;
};

export const toReadDraft = (planned: PlannedStep, context: RunContext, at: number): LedgerDraft | null => {
  if (!planned.call) return null;
  return {
    at,
    ownerId: context.ownerId,
    sessionId: context.sessionId,
    prompt: context.prompt,
    tool: planned.call.tool,
    operation: planned.call.operation,
    access: 'read',
    protocol: planned.call.protocol,
    payload: planned.call.payload,
    outcome: planned.fails ? 'failed' : 'ok',
  };
};

export const runScenario = async (
  scenario: Scenario,
  params: ScenarioParams,
  context: RunContext,
  plan: readonly PlannedStep[],
  sink: RunSink,
): Promise<void> => {
  let failed = false;

  for (const planned of plan) {
    sink.stepChanged(planned.step.id, 'running');
    await wait(planned.durationMs);

    const draft = toReadDraft(planned, context, Date.now());
    if (draft) sink.ledgerAppended(draft);

    if (planned.fails) {
      sink.stepChanged(planned.step.id, 'failed');
      failed = true;
      break;
    }
    sink.stepChanged(planned.step.id, 'done');
  }

  sink.finished(concludeRun(context.messageId, scenario, params, failed));
};

export type CommitSink = {
  stepsAppended: (steps: readonly RunStep[]) => void;
  stepChanged: (stepId: string, status: StepStatus) => void;
  ledgerAppended: (draft: LedgerDraft) => string;
};

/**
 * Executes an approved mutation. This is the only code path that issues a write,
 * and it is only reachable from an explicit human decision.
 */
export const commitMutation = async (mutation: Mutation, context: RunContext, sink: CommitSink): Promise<string> => {
  const sendId = `${context.messageId}-${COMMIT_STEP_SUFFIX}-send`;
  const verifyId = `${context.messageId}-${COMMIT_STEP_SUFFIX}-verify`;

  sink.stepsAppended([
    { id: sendId, label: `Executing POST via ${getTool(mutation.tool).label}`, tool: mutation.tool, status: 'running' },
    { id: verifyId, label: 'Ledger commit verified', tool: null, status: 'pending' },
  ]);
  await wait(COMMIT_DURATION_MS);

  const ledgerId = sink.ledgerAppended({
    at: Date.now(),
    ownerId: context.ownerId,
    sessionId: context.sessionId,
    prompt: context.prompt,
    tool: mutation.tool,
    operation: mutation.operation,
    access: 'write',
    protocol: mutation.protocol,
    payload: mutation.payload,
    outcome: 'ok',
  });
  sink.stepChanged(sendId, 'done');

  sink.stepChanged(verifyId, 'running');
  await wait(VERIFY_DURATION_MS);
  sink.stepChanged(verifyId, 'done');

  return ledgerId;
};
