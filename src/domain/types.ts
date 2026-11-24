import type { IconName } from '@/ui/Icon';

/* ───────── Identity ───────── */

export type PersonaId = 'ceo' | 'cfo' | 'it';

/** A navigation entry that opens a conversation. A null prompt starts a blank one. */
export type WorkspaceLink = {
  id: string;
  label: string;
  icon: IconName;
  prompt: string | null;
};

export type Persona = {
  id: PersonaId;
  name: string;
  title: string;
  initials: string;
  /** Suggested queries shown on an empty conversation, scoped to the role. */
  suggestions: readonly string[];
  navigation: readonly WorkspaceLink[];
};

/* ───────── MCP tools ───────── */

export type McpToolId =
  | 'odoo-finance'
  | 'odoo-hr'
  | 'asset-mgmt'
  | 'procurement'
  | 'policy-rag'
  | 'identity'
  | 'facility-mgmt';

export type McpTool = {
  id: McpToolId;
  /** Shown in the execution graph, e.g. "Odoo Finance MCP". */
  label: string;
  /** Human name of the system of record behind the tool. */
  system: string;
};

export type WireProtocol = 'xml-rpc' | 'json-rpc';

/* ───────── Agent requests ───────── */

export type ScenarioId =
  | 'invoice-reconciliation'
  | 'macbook-inventory'
  | 'fleet-status'
  | 'pending-approvals'
  | 'approve-capex'
  | 'purchase-order'
  | 'credit-note'
  | 'time-off'
  | 'policy-question'
  | 'replace-server'
  | 'delete-account'
  | 'payroll-lookup'
  | 'asset-lookup'
  | 'facility-booking'
  | 'fallback';

/** Everything the agent needs to run: which capability, with which parameters, for which user-visible prompt. */
export type AgentRequest = {
  scenarioId: ScenarioId;
  params: Readonly<Record<string, string>>;
  /** The exact text recorded as the user's message and in the audit ledger. */
  prompt: string;
};

/* ───────── Generative UI blocks ───────── */

export type StatusTone = 'neutral' | 'running' | 'success' | 'danger';

export type TableColumnKind = 'text' | 'id' | 'number' | 'currency' | 'date' | 'status';

export type TableColumn = {
  key: string;
  label: string;
  kind: TableColumnKind;
};

export type StatusCell = { label: string; tone: StatusTone };

export type CellValue = string | number | StatusCell;

export type TableRow = {
  id: string;
  cells: Readonly<Record<string, CellValue>>;
};

export type InlineAction = {
  id: string;
  label: string;
  request: AgentRequest;
};

export type TextBlock = {
  id: string;
  kind: 'text';
  text: string;
};

export type TableBlock = {
  id: string;
  kind: 'table';
  title: string;
  columns: readonly TableColumn[];
  rows: readonly TableRow[];
  actions: readonly InlineAction[];
};

export type ChartBar = { label: string; value: number; tone: StatusTone };

export type ChartBlock = {
  id: string;
  kind: 'chart';
  title: string;
  unit: string;
  bars: readonly ChartBar[];
};

export type DisambiguationOption = {
  id: string;
  label: string;
  detail: string;
  request: AgentRequest;
};

export type DisambiguationResolution =
  | { status: 'open' }
  | { status: 'resolved'; optionId: string }
  | { status: 'dismissed' };

export type DisambiguationBlock = {
  id: string;
  kind: 'disambiguation';
  question: string;
  options: readonly DisambiguationOption[];
  /** "None of these": the user types what they meant; the text is sent as params.answer on `request`. */
  freeText: { label: string; placeholder: string; request: AgentRequest } | null;
  resolution: DisambiguationResolution;
};

export type ApprovalRisk = 'standard' | 'financial' | 'destructive';

export type ApprovalFact = { label: string; value: string };

/** A state-changing call the agent wants to make. Nothing is sent until a human approves it. */
export type Mutation = {
  tool: McpToolId;
  operation: string;
  protocol: WireProtocol;
  payload: string;
};

export type ApprovalDecision =
  | { status: 'pending' }
  | { status: 'executing' }
  | { status: 'executed'; ledgerId: string }
  | { status: 'declined' };

export type ApprovalBlock = {
  id: string;
  kind: 'approval';
  /** The pending action registered on the server. Confirmation is bound to this id. */
  actionId: string;
  title: string;
  summary: string;
  risk: ApprovalRisk;
  facts: readonly ApprovalFact[];
  confirmLabel: string;
  mutation: Mutation;
  decision: ApprovalDecision;
};

export type FailureBlock = {
  id: string;
  kind: 'failure';
  /** What failed, in plain language. */
  title: string;
  detail: string;
  /** The step that failed, e.g. "Querying Odoo HR MCP". Null when the failure is not tied to a step. */
  step: string | null;
  /** What the user can do next, e.g. "Retry, or rephrase the request". */
  advice: string;
  /** Quote this to support. Shown in the monospaced font. */
  correlationId: string;
  retry: AgentRequest | null;
};

export type PurchaseOrderLine = { description: string; quantity: number; unitPrice: number };

/** A draft purchase order, rendered when the MCP returns procurement data. */
export type PurchaseOrderBlock = {
  id: string;
  kind: 'purchase_order';
  poNumber: string;
  vendor: string;
  currency: string;
  lines: readonly PurchaseOrderLine[];
  total: number;
  status: 'draft' | 'pending-approval' | 'submitted';
};

export type FormFieldType = 'select' | 'text' | 'number';

export type FormField = {
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options: readonly { value: string; label: string }[];
};

export type FormResolution = { status: 'open' } | { status: 'submitted'; values: Readonly<Record<string, string>> };

/** The agent's structured request for missing parameters. Nothing runs until it is complete. */
export type FormBlock = {
  id: string;
  kind: 'form';
  title: string;
  description: string;
  fields: readonly FormField[];
  submitLabel: string;
  /** Sent on submit with the field values merged into params. */
  request: AgentRequest;
  resolution: FormResolution;
};

/** A block whose kind this client has no component for. It is rendered by the generic fallback. */
export type UnknownBlock = { id: string; kind: string; [field: string]: unknown };

export type KnownBlock =
  | TextBlock
  | TableBlock
  | ChartBlock
  | DisambiguationBlock
  | ApprovalBlock
  | FailureBlock
  | PurchaseOrderBlock
  | FormBlock;

export type Block = KnownBlock | UnknownBlock;

/** Known kinds are listed in KnownBlock; any other string is rendered by the generic fallback. */
export type BlockKind = string;

/* ───────── Provenance ───────── */

export type Citation = {
  id: string;
  title: string;
  /** Record identifier in the source system. */
  reference: string;
  system: string;
  /** Absolute link into the source system, built by the server from its configured base URLs. */
  url: string;
  /** The statement in the answer that this record supports. */
  claim: string;
  /** Which grounding source (see GroundingSource) this record came from. */
  sourceId: string;
};

/* ───────── Execution ───────── */

export type StepStatus = 'pending' | 'running' | 'done' | 'failed' | 'blocked';

export type RunStep = {
  id: string;
  label: string;
  tool: McpToolId | null;
  status: StepStatus;
};

export type RunStatus = 'running' | 'complete' | 'failed' | 'awaiting-input';

/* ───────── Conversation ───────── */

export type Attachment = {
  id: string;
  name: string;
  sizeBytes: number;
};

export type UserMessage = {
  id: string;
  role: 'user';
  at: number;
  text: string;
  attachments: readonly Attachment[];
};

export type AssistantMessage = {
  id: string;
  role: 'assistant';
  at: number;
  status: RunStatus;
  /** Which capability produced this answer. Short follow-ups ("just Dubai") resolve against it. */
  scenarioId: ScenarioId;
  /** The block shape the agent is expected to return, used to draw a matching skeleton. */
  expects: BlockKind;
  steps: readonly RunStep[];
  blocks: readonly Block[];
  citations: readonly Citation[];
  followUps: readonly string[];
};

export type Message = UserMessage | AssistantMessage;

export type Session = {
  id: string;
  ownerId: PersonaId;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: readonly Message[];
};

/* ───────── Audit ledger ───────── */

export type LedgerAccess = 'read' | 'write';

export type LedgerOutcome = 'ok' | 'declined' | 'failed';

/** What a caller supplies. The ledger itself assigns id, timestamp-ordered hash and chain link. */
export type LedgerDraft = {
  at: number;
  ownerId: PersonaId;
  sessionId: string;
  /** The exact user prompt that led to this call. */
  prompt: string;
  tool: McpToolId;
  operation: string;
  access: LedgerAccess;
  protocol: WireProtocol;
  payload: string;
  outcome: LedgerOutcome;
};

export type LedgerEntry = LedgerDraft & {
  id: string;
  hash: string;
  previousHash: string;
};
