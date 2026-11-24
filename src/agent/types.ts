import type {
  AgentRequest,
  Block,
  BlockKind,
  Citation,
  McpToolId,
  ScenarioId,
  WireProtocol,
} from '@/domain/types';

export type ToolCall = {
  tool: McpToolId;
  operation: string;
  protocol: WireProtocol;
  payload: string;
};

export type ScenarioStep = {
  label: string;
  durationMs: number;
  /** The MCP call this step performs, recorded in the audit ledger. Null for pure reasoning steps. */
  call: ToolCall | null;
  /** Simulates an upstream failure. The run stops here and the scenario answers with a failure block. */
  fails?: boolean;
};

export type ScenarioOutcome = {
  blocks: readonly Block[];
  citations: readonly Citation[];
  /** Suggested next prompts. When empty, the role's own suggestions are offered. */
  followUps: readonly string[];
};

export type ScenarioParams = AgentRequest['params'];

export type Scenario = {
  id: ScenarioId;
  /** Title for a session that starts with this scenario. */
  title: string;
  /** Block the answer will most likely contain, used to draw a matching skeleton. */
  expects: BlockKind;
  /** Tool-calling steps. "Parsing intent" and "Synthesizing data" are added around these for every run. */
  steps: (params: ScenarioParams) => readonly ScenarioStep[];
  respond: (params: ScenarioParams) => ScenarioOutcome;
};
