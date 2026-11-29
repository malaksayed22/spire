/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { SourceId } from '../../catalog';
import type { AgentRequest, Block, BlockKind, Citation, McpToolId, ScenarioId, WireProtocol } from '@/domain/types';

export type ToolCall = {
  tool: McpToolId;
  operation: string;
  protocol: WireProtocol;
  payload: string;
};

export type ScenarioParams = AgentRequest['params'];

/** Everything a scenario may read. Built per run by the adapter. */
export type ScenarioInput = {
  params: ScenarioParams;
  /** The exact prompt of this run. */
  prompt: string;
  sourceBaseUrl: string;
  /** Pre-generated so a failing scenario can put the same reference in its block and in the error event. */
  correlationId: string;
  /** Label of the step that will fail, or null. */
  failedStep: string | null;
};

export type ScenarioStep = {
  label: string;
  durationMs: number;
  /** The MCP call this step performs, recorded in audit_calls. Null for pure reasoning steps. */
  call: ToolCall | null;
  /** The grounding source this step reads. If the run excludes it, the step ends blocked and makes no call. */
  source: SourceId | null;
  /** Simulates an upstream failure. The run stops here. */
  fails?: boolean;
};

export type ScenarioOutcome = {
  blocks: readonly Block[];
  citations: readonly Citation[];
  followUps: readonly string[];
};

export type Scenario = {
  id: ScenarioId;
  /** Title for a conversation that starts with this scenario. */
  title: string;
  /** Block the answer will most likely contain, used to draw a matching skeleton. */
  expects: BlockKind;
  /** Add "Parsing intent" and "Synthesizing data" around the tool steps. */
  wrapSteps: boolean;
  steps: (input: ScenarioInput) => readonly ScenarioStep[];
  /** Pure: builds the answer. Approval blocks carry an empty actionId; the run registers them. */
  respond: (input: ScenarioInput) => ScenarioOutcome;
};
