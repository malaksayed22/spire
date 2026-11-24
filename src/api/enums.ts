import type { McpToolId, ScenarioId } from '@/domain/types';

/**
 * Zod needs the literal lists at runtime. These constants are checked against the contract's unions in
 * both directions, so adding a tool or scenario to src/domain/types.ts fails the typecheck here until it is listed.
 */
export const TOOL_IDS = [
  'odoo-finance',
  'odoo-hr',
  'asset-mgmt',
  'procurement',
  'policy-rag',
  'identity',
  'facility-mgmt',
] as const satisfies readonly McpToolId[];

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

type Assert<Condition extends true> = Condition;
export type ToolIdsComplete = Assert<[Exclude<McpToolId, (typeof TOOL_IDS)[number]>] extends [never] ? true : false>;
export type ScenarioIdsComplete = Assert<
  [Exclude<ScenarioId, (typeof SCENARIO_IDS)[number]>] extends [never] ? true : false
>;
