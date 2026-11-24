import type { McpTool, McpToolId, ScenarioId } from './types';

export const mcpTools = {
  'odoo-finance': { id: 'odoo-finance', label: 'Odoo Finance MCP', system: 'Odoo ERP' },
  'odoo-hr': { id: 'odoo-hr', label: 'Odoo HR MCP', system: 'Odoo ERP' },
  'asset-mgmt': { id: 'asset-mgmt', label: 'Asset Mgmt MCP', system: 'Asset DB' },
  procurement: { id: 'procurement', label: 'Procurement MCP', system: 'Global Procurement Portal' },
  'policy-rag': { id: 'policy-rag', label: 'Policy Search MCP', system: 'Policy Library' },
  identity: { id: 'identity', label: 'Identity MCP', system: 'Directory' },
  'facility-mgmt': { id: 'facility-mgmt', label: 'Facility Mgmt MCP', system: 'Facilities Booking' },
} as const satisfies Record<McpToolId, McpTool>;

export const getTool = (id: McpToolId): McpTool => mcpTools[id];

/** A slash command forces a capability, bypassing intent matching. */
export type SlashCommand = {
  command: string;
  label: string;
  description: string;
  scenarioId: ScenarioId;
  /** Prompt inserted into the command bar when the command is picked. */
  template: string;
};

export const slashCommands: readonly SlashCommand[] = [
  {
    command: '/invoices',
    label: 'Reconcile invoices',
    description: 'Odoo Finance MCP · compare vendor invoices with physical inventory',
    scenarioId: 'invoice-reconciliation',
    template: 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies',
  },
  {
    command: '/inventory',
    label: 'Check inventory',
    description: 'Asset Mgmt MCP · laptop stock by model and location',
    scenarioId: 'macbook-inventory',
    template: 'Show our MacBook Pro inventory',
  },
  {
    command: '/fleet',
    label: 'Server fleet',
    description: 'Asset Mgmt MCP · server specs, age and warranty',
    scenarioId: 'fleet-status',
    template: 'Show server fleet status',
  },
  {
    command: '/approvals',
    label: 'Pending approvals',
    description: 'Procurement MCP · CapEx requests awaiting a decision',
    scenarioId: 'pending-approvals',
    template: 'Show CapEx requests awaiting approval',
  },
  {
    command: '/leave',
    label: 'Book time off',
    description: 'Odoo HR MCP · leave balance and requests',
    scenarioId: 'time-off',
    template: 'I want to book time off around the long weekend',
  },
  {
    command: '/policy',
    label: 'Search policy',
    description: 'Policy Search MCP · answers grounded in company documents',
    scenarioId: 'policy-question',
    template: 'What is our laptop refresh policy?',
  },
];
