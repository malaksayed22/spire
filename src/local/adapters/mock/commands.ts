/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { CommandEntry } from '@/contract';

/**
 * Slash-palette catalogue. `id` is the command word without the slash.
 * `toolId` is the tool the command forces; it is the first tool its scenario calls.
 */
export const commands: readonly CommandEntry[] = [
  {
    id: 'invoices',
    label: 'Reconcile invoices',
    description: 'Odoo Finance MCP · compare vendor invoices with physical inventory',
    toolId: 'odoo-finance',
    scenarioId: 'invoice-reconciliation',
    template: 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies',
  },
  {
    id: 'inventory',
    label: 'Check inventory',
    description: 'Asset Mgmt MCP · laptop stock by model and location',
    toolId: 'asset-mgmt',
    scenarioId: 'macbook-inventory',
    template: 'Show our MacBook Pro inventory',
  },
  {
    id: 'fleet',
    label: 'Server fleet',
    description: 'Asset Mgmt MCP · server specs, age and warranty',
    toolId: 'asset-mgmt',
    scenarioId: 'fleet-status',
    template: 'Show server fleet status',
  },
  {
    id: 'approvals',
    label: 'Pending approvals',
    description: 'Procurement MCP · CapEx requests awaiting a decision',
    toolId: 'procurement',
    scenarioId: 'pending-approvals',
    template: 'Show CapEx requests awaiting approval',
  },
  {
    id: 'leave',
    label: 'Book time off',
    description: 'Odoo HR MCP · leave balance and requests',
    toolId: 'odoo-hr',
    scenarioId: 'time-off',
    template: 'I want to book time off around the long weekend',
  },
  {
    id: 'policy',
    label: 'Search policy',
    description: 'Policy Search MCP · answers grounded in company documents',
    toolId: 'policy-rag',
    scenarioId: 'policy-question',
    template: 'What is our laptop refresh policy?',
  },
  {
    id: 'assets',
    label: 'Look up asset',
    description: 'Asset Mgmt MCP · find a device by asset id',
    toolId: 'asset-mgmt',
    scenarioId: 'asset-lookup',
    template: 'Look up asset AST-1042',
  },
  {
    id: 'book',
    label: 'Book a room',
    description: 'Facility Mgmt MCP · meeting rooms and desks',
    toolId: 'facility-mgmt',
    scenarioId: 'facility-booking',
    template: 'Book the Dubai meeting room',
  },
];
