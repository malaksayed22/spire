/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { approvalBlock, citation, textBlock } from '../blocks';
import { odooWire } from '../payloads';
import type { Scenario } from '../types';

const EMPLOYEE_ID = 41;
const BALANCE_DAYS = 14.5;
const REQUEST_DATE = '2026-12-04';

export const timeOff: Scenario = {
  id: 'time-off',
  title: 'Time off: long weekend',
  expects: 'approval',
  wrapSteps: true,

  steps: () => [
    {
      label: 'Querying Odoo HR MCP',
      durationMs: 700,
      source: 'odoo-erp',
      call: {
        tool: 'odoo-hr',
        operation: 'hr.leave.allocation.search_read',
        ...odooWire('hr.leave.allocation', 'search_read', [[['employee_id', '=', EMPLOYEE_ID]]], {
          fields: ['holiday_status_id', 'number_of_days', 'leaves_taken'],
        }),
      },
    },
    { label: 'Checking public holiday calendar', durationMs: 450, source: null, call: null },
  ],

  respond: (input) => ({
    blocks: [
      textBlock(
        `You have \`${BALANCE_DAYS} days\` of annual leave left. Public holidays fall on Wed 2 and Thu 3 December, so taking Fri 4 December gives you five days off in a row (Wed to Sun). This is the request I would submit:`,
      ),
      approvalBlock({
        title: 'Submit leave request',
        summary: 'Annual leave for Friday 4 December.',
        risk: 'standard',
        facts: [
          { label: 'Leave type', value: 'Annual leave' },
          { label: 'Date', value: `${REQUEST_DATE} (Fri)` },
          { label: 'Duration', value: '1 day' },
          { label: 'Balance after', value: `${BALANCE_DAYS - 1} days` },
        ],
        confirmLabel: 'Submit request',
        call: {
          tool: 'odoo-hr',
          operation: 'hr.leave.create',
          ...odooWire('hr.leave', 'create', [
            {
              employee_id: EMPLOYEE_ID,
              holiday_status_id: 1,
              request_date_from: REQUEST_DATE,
              request_date_to: REQUEST_DATE,
              name: 'Annual leave',
            },
          ]),
        },
      }),
    ],
    citations: [
      citation(input, {
        sourceId: 'odoo-erp',
        title: 'Leave allocation, annual',
        reference: `HR-ALLOC-${EMPLOYEE_ID}`,
        path: `hr/allocations/${EMPLOYEE_ID}`,
        claim: `The annual leave balance is ${BALANCE_DAYS} days.`,
      }),
      citation(input, {
        sourceId: 'odoo-erp',
        title: 'Public holiday calendar 2026',
        reference: 'HR-CAL-2026',
        path: 'hr/calendar/2026',
        claim: 'Public holidays fall on Wed 2 and Thu 3 December.',
      }),
    ],
    followUps: ['What is our laptop refresh policy?'],
  }),
};
