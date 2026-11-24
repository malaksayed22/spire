import type { Block, Citation, RunStatus, RunStep } from '@/domain/types';

import type { Scenario, ScenarioParams, ToolCall } from './types';

const PARSE_DURATION_MS = 450;
const SYNTHESIZE_DURATION_MS = 450;

export const GATE_STEP_SUFFIX = 'gate';
export const COMMIT_STEP_SUFFIX = 'commit';

export type PlannedStep = {
  step: RunStep;
  durationMs: number;
  call: ToolCall | null;
  fails: boolean;
};

/** Every run parses intent first, synthesizes last, and performs the scenario's tool calls in between. */
export const planRun = (messageId: string, scenario: Scenario, params: ScenarioParams): readonly PlannedStep[] => {
  const toolSteps = scenario.steps(params).map(
    (planned): Omit<PlannedStep, 'step'> & { label: string } => ({
      label: planned.label,
      durationMs: planned.durationMs,
      call: planned.call,
      fails: planned.fails ?? false,
    }),
  );

  const labelled = [
    { label: 'Parsing intent', durationMs: PARSE_DURATION_MS, call: null, fails: false },
    ...toolSteps,
    { label: 'Synthesizing data', durationMs: SYNTHESIZE_DURATION_MS, call: null, fails: false },
  ];

  return labelled.map(({ label, ...rest }, index) => ({
    ...rest,
    step: {
      id: `${messageId}-s${index}`,
      label,
      tool: rest.call?.tool ?? null,
      status: 'pending',
    },
  }));
};

export type RunConclusion = {
  status: RunStatus;
  blocks: readonly Block[];
  citations: readonly Citation[];
  followUps: readonly string[];
  /** A blocked step shown while the run waits for a human. Null when nothing is pending. */
  gate: RunStep | null;
};

const describeGate = (blocks: readonly Block[]): string | null => {
  if (blocks.some((block) => block.kind === 'approval' && block.decision.status === 'pending')) {
    return 'Awaiting human approval';
  }
  if (blocks.some((block) => block.kind === 'disambiguation' && block.resolution.status === 'open')) {
    return 'Awaiting clarification';
  }
  return null;
};

export const concludeRun = (
  messageId: string,
  scenario: Scenario,
  params: ScenarioParams,
  failed: boolean,
): RunConclusion => {
  const outcome = scenario.respond(params);
  const gateLabel = failed ? null : describeGate(outcome.blocks);
  const gate: RunStep | null = gateLabel
    ? { id: `${messageId}-${GATE_STEP_SUFFIX}`, label: gateLabel, tool: null, status: 'blocked' }
    : null;

  return {
    status: failed ? 'failed' : gate ? 'awaiting-input' : 'complete',
    blocks: outcome.blocks,
    citations: outcome.citations,
    followUps: outcome.followUps,
    gate,
  };
};
