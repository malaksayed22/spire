/**
 * The ONE interface between the Spire server and an agent implementation.
 * Today the only implementation is the MOCK ADAPTER (server/adapters/mock). A Bedrock-backed
 * adapter replaces it by implementing this type; nothing else in the server changes.
 * Contract: docs/spire-agent-contract.md ("What the real (Bedrock) adapter must implement").
 */
import type {
  AgentRunRequest,
  AuditCall,
  CapexRequest,
  CommandEntry,
  FleetServer,
  Mode,
  PendingAction,
  StreamEvent,
  Workspace,
} from '@/contract';
import type { Conversation } from '@/contract';
import type { LedgerAccess, McpToolId, Mutation, PersonaId, WireProtocol } from '@/domain/types';

export type AdapterName = 'mock' | 'bedrock';

export type AgentUser = {
  id: string;
  personaId: PersonaId;
  role: 'executive' | 'finance' | 'it';
  displayName: string;
};

/** A tool call the adapter made (or, for a blocked step, did not make). The server stamps user, time and hash. */
export type ToolCallRecord = {
  tool: McpToolId;
  operation: string;
  access: LedgerAccess;
  protocol: WireProtocol;
  /** The exact JSON or XML-RPC body sent to the tool. */
  requestPayload: string;
  responseStatus: AuditCall['responseStatus'];
};

export type ActionProposal = {
  title: string;
  risk: PendingAction['risk'];
  mutation: Mutation;
};

export type AgentContext = {
  runId: string;
  user: AgentUser;
  conversationId: string;
  /** Id of the audit prompt row already stored for this run. */
  promptId: string;
  mode: Mode;
  /** Grounding sources this run may query or cite (request.sources intersected with the session's enabled sources). */
  enabledSources: ReadonlySet<string>;
  sourceBaseUrl: string;
  /** Multiplier for simulated latency; adapters that call real services ignore it. */
  delayScale: number;
  /** Aborted when the client disconnects. The adapter must stop work and return. */
  signal: AbortSignal;
  /** Waits, scaled by delayScale; rejects when the signal aborts. */
  sleep: (ms: number) => Promise<void>;
  /** Appends an audit_calls row for a tool call this run made, and returns the stored row. */
  recordToolCall: (call: ToolCallRecord) => AuditCall;
  /** Registers a state-changing call with the confirmation gate and returns the actionId for the approval block. */
  registerPendingAction: (proposal: ActionProposal) => string;
  newCorrelationId: () => string;
};

export type CommitContext = {
  actionId: string;
  user: AgentUser;
  delayScale: number;
};

export type DemoSeed = {
  conversations: readonly Conversation[];
  workspaces: readonly Omit<Workspace, 'createdAt'>[];
};

export type EmitEvent = (event: StreamEvent) => Promise<void>;

/** Read-only lists behind the Fleet and CapEx pages. A real adapter fetches them through its MCP tools. */
export type PageData = {
  listFleet: () => readonly FleetServer[];
  listCapex: () => readonly CapexRequest[];
};

export type AgentAdapter = {
  readonly name: AdapterName;
  readonly data: PageData;
  /** The slash-palette catalogue. `invoke.commandId` must be one of these ids. */
  commands: () => readonly CommandEntry[];
  /**
   * Runs one request and streams events through `emit` in contract order.
   * Resolves after the terminal event (`run.finished` or `error`) has been emitted.
   */
  run: (request: AgentRunRequest, ctx: AgentContext, emit: EmitEvent) => Promise<void>;
  /** Performs the approved write. Called by the server only after the confirmation gate has passed. Throws on failure. */
  commit: (mutation: Mutation, ctx: CommitContext) => Promise<void>;
  /** Optional demo data created on a persona's first login. A production adapter omits it. */
  demoSeed?: (personaId: PersonaId, now: number, sourceBaseUrl: string) => DemoSeed;
};
