/**
 * Wire contract between the Spire client and the Spire server.
 * Pure types: no React Native imports, so the server (Node) and every client platform share it.
 * Behaviour is documented in docs/spire-agent-contract.md, which must match this file.
 */
import type {
  AgentRequest,
  Citation,
  LedgerAccess,
  McpToolId,
  Message,
  PersonaId,
  RunStatus,
  RunStep,
  ScenarioId,
  WireProtocol,
} from '@/domain/types';

/* ───────── Errors ───────── */

export type ApiErrorCode =
  | 'unauthenticated'
  | 'invalid_credentials'
  | 'forbidden_role'
  | 'not_found'
  | 'invalid_request'
  | 'read_only_mode'
  | 'confirmation_required'
  | 'confirmation_invalid'
  | 'confirmation_used'
  | 'already_decided'
  | 'audit_immutable'
  | 'internal_error';

/** Every non-2xx response has this shape. It never contains a stack trace or internal message. */
export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; correlationId: string };
};

/* ───────── Session, role and persona (injected at login) ───────── */

export type Mode = 'read-only' | 'executing';

export type AppRoute =
  | '/'
  | '/tasks'
  | '/workspaces'
  | '/decisions'
  | '/history'
  | '/news'
  | '/agent-studio'
  | '/fleet'
  | '/capex';

export type MenuItem = {
  id: string;
  label: string;
  /** A Feather icon name. Unknown names render a generic icon. */
  icon: string;
  route: AppRoute;
};

export type GroundingSource = {
  id: string;
  label: string;
  /** System of record behind the source, e.g. "Asset DB". */
  system: string;
  /** Where "open source" goes. Built from server configuration. */
  url: string;
  enabled: boolean;
};

export type SessionInfo = {
  userId: string;
  personaId: PersonaId;
  displayName: string;
  title: string;
  initials: string;
  role: 'executive' | 'finance' | 'it';
  /** Flat navigation for this role. The client renders exactly this list. */
  menu: readonly MenuItem[];
  /** Suggested prompts for an empty conversation, scoped to the role. */
  suggestionSeeds: readonly string[];
  defaultMode: Mode;
  mode: Mode;
  /** Grounding sources and whether each is currently allowed. */
  sources: readonly GroundingSource[];
};

export type LoginRequest = { personaId: PersonaId; password: string };
export type LoginResponse = { token: string; expiresAt: string; session: SessionInfo };
export type SwitchPersonaRequest = { personaId: PersonaId };
export type SetModeRequest = { mode: Mode };
export type SetSourcesRequest = { enabledSourceIds: readonly string[] };

/* ───────── Conversations (persisted per session) ───────── */

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: readonly Message[];
};

export type ConversationSummary = { id: string; title: string; createdAt: number; updatedAt: number };

/* ───────── Agent run ───────── */

export type RoutingMode = 'intent' | 'forced';

/** A slash-palette entry: an MCP tool or a template. Choosing one forces its tool. */
export type CommandEntry = {
  id: string;
  label: string;
  description: string;
  /** The tool that is invoked. Sent as invoke.toolId. */
  toolId: McpToolId;
  /** The template text placed in the composer. Editable before sending. */
  template: string;
  scenarioId: ScenarioId;
};

export type AgentRunRequest = {
  conversationId: string;
  /** Client-generated id of the assistant message this run will fill. */
  messageId: string;
  /** The exact text typed (or the label of the action pressed). Stored verbatim in the audit pair. */
  prompt: string;
  /** Set by inline actions, disambiguation, forms: skips intent matching and runs this capability with these params. */
  directive: Pick<AgentRequest, 'scenarioId' | 'params'> | null;
  /** Set by the slash palette: skips agent routing entirely and invokes this tool. */
  invoke: { commandId: string; toolId: McpToolId } | null;
  /** Grounding sources the agent may use for this run. Excluded sources are never queried or cited. */
  sources: readonly string[];
  /** Capability of the previous answer, so short follow-ups refine it. */
  previousScenarioId: ScenarioId | null;
  attachments: readonly { name: string; sizeBytes: number }[];
};

/* ───────── Stream events (NDJSON, one JSON object per line) ───────── */

export type StreamEvent =
  | {
      type: 'run.started';
      runId: string;
      messageId: string;
      routing: { mode: RoutingMode; scenarioId: ScenarioId; toolId: McpToolId | null };
      /** Block kind most likely to arrive, used to draw a matching skeleton. */
      expects: string;
      ts: string;
    }
  | { type: 'steps.planned'; steps: readonly RunStep[]; ts: string }
  | { type: 'step'; stepId: string; state: RunStep['status']; label?: string; ts: string }
  | { type: 'ledger'; entry: AuditCall; ts: string }
  /** A complete block, or the opening of a block that will grow through block.append. */
  | { type: 'block'; block: Record<string, unknown> & { id: string; kind: string }; ts: string }
  | { type: 'block.append'; blockId: string; rows?: readonly unknown[]; text?: string; ts: string }
  | { type: 'citations'; citations: readonly Citation[]; ts: string }
  | { type: 'followups'; items: readonly string[]; ts: string }
  | { type: 'run.finished'; status: RunStatus; ts: string }
  | {
      type: 'error';
      code: string;
      message: string;
      /** Name of the step that failed, if known. */
      step: string | null;
      advice: string;
      correlationId: string;
      retryable: boolean;
      ts: string;
    };

/* ───────── Confirmation gate (server-enforced) ───────── */

export type ChallengeRequest = { password?: string };
export type ChallengeResponse = { confirmToken: string; expiresAt: string };
export type ExecuteRequest = { confirmToken?: string };
export type ExecuteResponse = { ledgerId: string; entry: AuditCall };
export type DeclineResponse = { ledgerId: string; entry: AuditCall };

export type PendingActionStatus = 'pending' | 'executed' | 'declined';

export type PendingAction = {
  id: string;
  conversationId: string;
  title: string;
  risk: 'standard' | 'financial' | 'destructive';
  status: PendingActionStatus;
  createdAt: string;
  decidedAt: string | null;
};

/* ───────── Audit: immutable pairs ───────── */

export type ResponseStatus = 'ok' | 'declined' | 'failed' | 'blocked';

/** One user prompt. Append-only. Stored even when it caused no tool call. */
export type AuditPrompt = {
  id: string;
  userId: string;
  sessionId: string;
  /** ISO-8601 UTC. */
  ts: string;
  /** Exactly as submitted. */
  prompt: string;
};

/** One tool call caused by a prompt. Append-only, hash-chained. */
export type AuditCall = {
  id: string;
  promptId: string;
  userId: string;
  sessionId: string;
  ts: string;
  /** Denormalised copy of the prompt for display. The source of truth is AuditPrompt. */
  prompt: string;
  tool: McpToolId;
  operation: string;
  access: LedgerAccess;
  protocol: WireProtocol;
  /** The exact JSON or XML-RPC body that was (or, for declined calls, would have been) sent. */
  requestPayload: string;
  responseStatus: ResponseStatus;
  prevHash: string;
  hash: string;
};

export type AppendAuditRequest = {
  sessionId: string;
  prompt: string;
  tool: McpToolId;
  operation: string;
  access: LedgerAccess;
  protocol: WireProtocol;
  requestPayload: string;
  responseStatus: ResponseStatus;
};

export type AuditVerification = { intact: boolean; count: number; headHash: string };

/* ───────── Page data ───────── */

export type Workspace = { id: string; name: string; description: string; prompt: string; createdAt: string };
export type CreateWorkspaceRequest = { name: string; description: string; prompt: string };

export type DecisionItem = PendingAction & { conversationTitle: string };

export type ToolDescriptor = {
  id: McpToolId;
  label: string;
  system: string;
  access: readonly LedgerAccess[];
  /** Block kinds this tool's results are rendered with. */
  renders: readonly string[];
  commandId: string | null;
};

export type FleetServer = {
  host: string;
  site: string;
  model: string;
  ageYears: number;
  warrantyEnds: string;
  status: string;
  mac: string;
};

export type CapexRequest = {
  id: string;
  title: string;
  requester: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'declined';
  submittedAt: string;
};

export type HealthResponse = { status: 'ok'; adapter: 'mock' | 'bedrock'; version: string };
