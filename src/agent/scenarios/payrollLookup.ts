import { failureBlock } from '../blocks';
import { odooWire } from '../payloads';
import type { Scenario } from '../types';

/**
 * Demonstrates graceful failure: the upstream tool times out, and the user sees
 * what happened and what to do next, never a stack trace.
 */
export const payrollLookup: Scenario = {
  id: 'payroll-lookup',
  title: 'Payroll lookup',
  expects: 'table',

  steps: () => [
    {
      label: 'Querying Odoo HR MCP',
      durationMs: 1400,
      fails: true,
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

  respond: () => ({
    blocks: [
      failureBlock(
        'Odoo HR did not respond in time',
        'The payroll query timed out after 30 seconds. Nothing was changed and no data was shown. Retrying usually works once the HR service recovers.',
        { scenarioId: 'payroll-lookup', params: {}, prompt: 'Retry the payroll lookup' },
      ),
    ],
    citations: [],
    followUps: [],
  }),
};
