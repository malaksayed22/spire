/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { failureBlock } from '../blocks';
import { odooWire } from '../payloads';
import type { Scenario } from '../types';

/**
 * Demonstrates graceful failure: the upstream tool times out, the step ends `failed`, the stream ends
 * with an `error` event, and the answer carries a failure block with the same step, advice and reference.
 */
export const payrollLookup: Scenario = {
  id: 'payroll-lookup',
  title: 'Payroll lookup',
  expects: 'table',
  wrapSteps: true,

  steps: () => [
    {
      label: 'Querying Odoo HR MCP',
      durationMs: 1400,
      fails: true,
      source: 'odoo-erp',
      call: {
        tool: 'odoo-hr',
        operation: 'hr.payslip.search_read',
        ...odooWire('hr.payslip', 'search_read', [[['state', '=', 'done'], ['date_from', '>=', '2026-10-01']]], {
          fields: ['employee_id', 'net_wage'],
          limit: 100,
        }),
      },
    },
  ],

  respond: (input) => ({
    blocks: [
      failureBlock({
        title: 'Odoo HR did not respond in time',
        detail:
          'The payroll query timed out after 30 seconds. Nothing was changed and no data was shown. Retrying usually works once the HR service recovers.',
        step: input.failedStep,
        advice: 'Retry in a minute, or ask for a narrower date range.',
        correlationId: input.correlationId,
        retry: { scenarioId: 'payroll-lookup', params: {}, prompt: 'Retry the payroll lookup' },
      }),
    ],
    citations: [],
    followUps: [],
  }),
};
