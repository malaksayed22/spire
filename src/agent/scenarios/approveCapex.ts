import { formatCurrency } from '@/domain/format';

import { approvalBlock, citation, textBlock } from '../blocks';
import { capexRequests, findCapexRequest } from '../data/finance';
import { jsonWire } from '../payloads';
import type { Scenario, ScenarioParams } from '../types';

const resolveRequest = (params: ScenarioParams) => findCapexRequest(params.request ?? '') ?? capexRequests[0];

export const approveCapex: Scenario = {
  id: 'approve-capex',
  title: 'CapEx decision',
  expects: 'approval',

  steps: (params) => {
    const request = resolveRequest(params);
    return [
      {
        label: 'Querying Procurement MCP',
        durationMs: 700,
        call: {
          tool: 'procurement',
          operation: 'capex.get_budget_impact',
          ...jsonWire('capex.get_budget_impact', { request: request?.id ?? null }),
        },
      },
      { label: 'Checking approval limits', durationMs: 500, call: null },
    ];
  },

  respond: (params) => {
    const request = resolveRequest(params);
    if (!request) return { blocks: [textBlock('I could not find that request.')], citations: [], followUps: [] };

    const remaining = request.budgetRemaining - request.amount;
    return {
      blocks: [
        textBlock(
          `\`${request.id}\` is within your approval limit. Approving it leaves \`${formatCurrency(remaining)}\` in ${request.budget}.`,
        ),
        approvalBlock({
          title: `Approve ${request.id}`,
          summary: request.description,
          risk: 'financial',
          facts: [
            { label: 'Requester', value: request.requester },
            { label: 'Amount', value: formatCurrency(request.amount) },
            { label: 'Budget', value: request.budget },
            { label: 'Remaining after', value: formatCurrency(remaining) },
          ],
          confirmLabel: 'Approve CapEx',
          call: {
            tool: 'procurement',
            operation: 'capex.approve',
            ...jsonWire('capex.approve', { request: request.id, decision: 'approved', amount_usd: request.amount }),
          },
        }),
      ],
      citations: [
        citation(`CapEx request ${request.id}`, request.id, 'Global Procurement Portal', `capex/${request.id}`),
        citation(`${request.budget} ledger`, request.budget.replace(/\s+/g, '-').toUpperCase(), 'Odoo ERP', 'budgets/current'),
      ],
      followUps: [],
    };
  },
};
