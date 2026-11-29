/** Static catalogue shared by the routes: grounding sources, menu, tools. Not agent behaviour. */
import type { GroundingSource, MenuItem, SessionInfo, ToolDescriptor } from '@/contract';
import { mcpTools } from '@/domain/tools';
import type { McpToolId, ScenarioId } from '@/domain/types';

export const SOURCE_DEFINITIONS = [
  { id: 'internal-it-db', label: 'Internal IT Database', system: 'Asset DB', defaultEnabled: true },
  { id: 'odoo-erp', label: 'Odoo ERP', system: 'Odoo ERP', defaultEnabled: true },
  { id: 'global-procurement', label: 'Global Procurement Portal', system: 'Global Procurement Portal', defaultEnabled: true },
  { id: 'supplier-api-v3', label: 'Supplier API v3', system: 'Supplier API', defaultEnabled: true },
  { id: 'policy-library', label: 'Policy Library', system: 'Policy Library', defaultEnabled: true },
  { id: 'legacy-asset-register', label: 'Legacy Asset Register', system: 'Legacy Asset Register', defaultEnabled: false },
] as const;

export type SourceId = (typeof SOURCE_DEFINITIONS)[number]['id'];

export const SOURCE_IDS: readonly string[] = SOURCE_DEFINITIONS.map((source) => source.id);

export const DEFAULT_ENABLED_SOURCES: readonly string[] = SOURCE_DEFINITIONS.filter((s) => s.defaultEnabled).map((s) => s.id);

export const isKnownSource = (id: string): boolean => SOURCE_IDS.includes(id);

export const sourceLabel = (id: string): string => SOURCE_DEFINITIONS.find((source) => source.id === id)?.label ?? id;

export const toGroundingSources = (enabled: ReadonlySet<string>, baseUrl: string): readonly GroundingSource[] =>
  SOURCE_DEFINITIONS.map((source) => ({
    id: source.id,
    label: source.label,
    system: source.system,
    url: `${baseUrl}/sources/${source.id}`,
    enabled: enabled.has(source.id),
  }));

export const SCENARIO_IDS = [
  'invoice-reconciliation',
  'macbook-inventory',
  'fleet-status',
  'pending-approvals',
  'approve-capex',
  'purchase-order',
  'credit-note',
  'time-off',
  'policy-question',
  'replace-server',
  'delete-account',
  'payroll-lookup',
  'asset-lookup',
  'facility-booking',
  'fallback',
] as const satisfies readonly ScenarioId[];

export const TOOL_IDS = [
  'odoo-finance',
  'odoo-hr',
  'asset-mgmt',
  'procurement',
  'policy-rag',
  'identity',
  'facility-mgmt',
] as const satisfies readonly McpToolId[];

type Role = SessionInfo['role'];

const BASE_MENU: readonly MenuItem[] = [
  { id: 'playground', label: 'Playground', icon: 'message-square', route: '/' },
  { id: 'tasks', label: 'Tasks', icon: 'clipboard', route: '/tasks' },
  { id: 'decisions', label: 'Decisions', icon: 'check-square', route: '/decisions' },
  { id: 'history', label: 'History', icon: 'clock', route: '/history' },
  { id: 'news', label: 'News', icon: 'file-text', route: '/news' },
  { id: 'agent-studio', label: 'Agent studio', icon: 'cpu', route: '/agent-studio' },
  { id: 'workspaces', label: 'Workspaces', icon: 'layers', route: '/workspaces' },
];

const ROLE_MENU: Readonly<Record<Role, readonly MenuItem[]>> = {
  executive: [],
  finance: [{ id: 'capex', label: 'CapEx Approvals', icon: 'dollar-sign', route: '/capex' }],
  it: [{ id: 'fleet', label: 'Fleet Management', icon: 'server', route: '/fleet' }],
};

export const buildMenu = (role: Role): readonly MenuItem[] => [...BASE_MENU, ...ROLE_MENU[role]];

type ToolFacts = { access: ToolDescriptor['access']; renders: ToolDescriptor['renders'] };

const TOOL_FACTS: Readonly<Record<McpToolId, ToolFacts>> = {
  'odoo-finance': { access: ['read', 'write'], renders: ['table', 'chart', 'approval', 'purchase_order'] },
  'odoo-hr': { access: ['read', 'write'], renders: ['text', 'approval', 'failure'] },
  'asset-mgmt': { access: ['read'], renders: ['table', 'chart', 'form', 'disambiguation'] },
  procurement: { access: ['read', 'write'], renders: ['table', 'approval', 'purchase_order', 'form'] },
  'policy-rag': { access: ['read'], renders: ['text'] },
  identity: { access: ['read', 'write'], renders: ['disambiguation', 'approval'] },
  'facility-mgmt': { access: ['read', 'write'], renders: ['facility_booking', 'approval'] },
};

export const buildToolDescriptors = (
  commands: readonly { id: string; toolId: McpToolId }[],
): readonly ToolDescriptor[] =>
  TOOL_IDS.map((id) => ({
    id,
    label: mcpTools[id].label,
    system: mcpTools[id].system,
    access: TOOL_FACTS[id].access,
    renders: TOOL_FACTS[id].renders,
    commandId: commands.find((command) => command.toolId === id)?.id ?? null,
  }));
