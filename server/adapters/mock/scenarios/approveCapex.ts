/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { formatCurrency } from '@/domain/format';

import { approvalBlock, citation, textBlock } from '../blocks';
import { capexRequests, findCapexRequest } from '../data/finance';
import { jsonWire } from '../payloads';
import type { Scenario, ScenarioParams } from '../types';

const resolveCapex = (params: ScenarioParams) => findCapexRequest(params.request ?? '') ?? capexRequests[0];

export const approveCapex: Scenario = {
  id: 'approve-capex',
  title: 'CapEx decision',
  expects: 'approval',
  wrapSteps: true,

  steps: ({ params }) => {
    const request = resolveCapex(params);
    return [
      {
        label: 'Querying Procurement MCP',
        durationMs: 700,
        source: 'global-procurement',
        call: {
          tool: 'procurement',
          operation: 'capex.get_budget_impact',
          ...jsonWire('capex.get_budget_impact', { request: request?.id ?? null }),
        },
      },
      { label: 'Checking approval limits', durationMs: 500, source: null, call: null },
    ];
  },

  respond: (input) => {
    const request = resolveCapex(input.params);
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
        citation(input, {
          sourceId: 'global-procurement',
          title: `CapEx request ${request.id}`,
          reference: request.id,
          path: `capex/${request.id}`,
          claim: `${request.id} requests ${formatCurrency(request.amount)} for ${request.description}.`,
        }),
        citation(input, {
          sourceId: 'odoo-erp',
          title: `${request.budget} ledger`,
          reference: request.budget.replace(/\s+/g, '-').toUpperCase(),
          path: 'budgets/current',
          claim: `${request.budget} has ${formatCurrency(request.budgetRemaining)} remaining before this request.`,
        }),
      ],
      followUps: [],
    };
  },
};
