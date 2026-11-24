/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { Block, RunStep } from '@/domain/types';

import type { SourceId } from '../../catalog';
import type { Scenario, ScenarioInput, ToolCall } from './types';

const PARSE_DURATION_MS = 450;
const SYNTHESIZE_DURATION_MS = 450;

export const GATE_STEP_SUFFIX = 'gate';

export type PlannedStep = {
  step: RunStep;
  durationMs: number;
  call: ToolCall | null;
  fails: boolean;
  source: SourceId | null;
};

/** Tool steps from the scenario, wrapped by "Parsing intent" and "Synthesizing data" unless the scenario opts out. */
export const planSteps = (messageId: string, scenario: Scenario, input: ScenarioInput): readonly PlannedStep[] => {
  const toolSteps = scenario.steps(input).map((planned) => ({
    label: planned.label,
    durationMs: planned.durationMs,
    call: planned.call,
    fails: planned.fails ?? false,
    source: planned.source,
  }));

  const labelled = scenario.wrapSteps
    ? [
        { label: 'Parsing intent', durationMs: PARSE_DURATION_MS, call: null, fails: false, source: null },
        ...toolSteps,
        { label: 'Synthesizing data', durationMs: SYNTHESIZE_DURATION_MS, call: null, fails: false, source: null },
      ]
    : toolSteps;

  return labelled.map(({ label, ...rest }, index) => ({
    ...rest,
    step: { id: `${messageId}-s${index}`, label, tool: rest.call?.tool ?? null, status: 'pending' },
  }));
};

/** The label of the step that waits for a human, or null when the answer needs nobody. */
export const describeGate = (blocks: readonly Block[]): string | null => {
  if (blocks.some((block) => block.kind === 'approval')) return 'Awaiting human approval';
  if (blocks.some((block) => block.kind === 'disambiguation')) return 'Awaiting clarification';
  if (blocks.some((block) => block.kind === 'form')) return 'Awaiting your input';
  return null;
};
