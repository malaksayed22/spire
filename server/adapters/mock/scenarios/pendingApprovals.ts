/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { InlineAction, TableBlock, TableRow } from '@/domain/types';

import { citation, createId, textBlock } from '../blocks';
import { capexRequests } from '../data/finance';
import type { CapexScenarioRequest } from '../data/finance';
import { jsonWire } from '../payloads';
import type { Scenario } from '../types';

const toRow = (request: CapexScenarioRequest): TableRow => ({
  id: request.id,
  cells: {
    id: request.id,
    requester: request.requester,
    description: request.description,
    amount: request.amount,
    budget: request.budget,
    submitted: request.submitted,
    status: { label: 'Awaiting decision', tone: 'running' },
  },
});

const toReviewAction = (request: CapexScenarioRequest): InlineAction => ({
  id: createId('act'),
  label: `Review ${request.id}`,
  request: { scenarioId: 'approve-capex', params: { request: request.id }, prompt: `Review ${request.id}` },
});

export const pendingApprovals: Scenario = {
  id: 'pending-approvals',
  title: 'CapEx decisions',
  expects: 'table',
  wrapSteps: true,

  steps: () => [
    {
      label: 'Querying Procurement MCP',
      durationMs: 700,
      source: 'global-procurement',
      call: {
        tool: 'procurement',
        operation: 'capex.list_pending',
        ...jsonWire('capex.list_pending', { approver: 'current_user', status: 'awaiting_decision' }),
      },
    },
  ],

  respond: (input) => {
    const table: TableBlock = {
      id: createId('blk'),
      kind: 'table',
      title: 'Awaiting your decision',
      columns: [
        { key: 'id', label: 'Request', kind: 'id' },
        { key: 'requester', label: 'Requester', kind: 'text' },
        { key: 'description', label: 'Description', kind: 'text' },
        { key: 'amount', label: 'Amount', kind: 'currency' },
        { key: 'budget', label: 'Budget', kind: 'text' },
        { key: 'submitted', label: 'Submitted', kind: 'date' },
        { key: 'status', label: 'Status', kind: 'status' },
      ],
      rows: capexRequests.map(toRow),
      actions: capexRequests.map(toReviewAction),
    };

    return {
      blocks: [
        textBlock(`\`${capexRequests.length}\` requests are waiting on you. Open one to see the budget impact before deciding.`),
        table,
      ],
      citations: capexRequests.map((request) =>
        citation(input, {
          sourceId: 'global-procurement',
          title: `CapEx request ${request.id}`,
          reference: request.id,
          path: `capex/${request.id}`,
          claim: `${request.id} is awaiting a decision (${request.description}).`,
        }),
      ),
      followUps: ['What is our laptop refresh policy?'],
    };
  },
};
