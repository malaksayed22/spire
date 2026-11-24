import { createId } from '@/domain/format';
import type { InlineAction, TableBlock, TableRow } from '@/domain/types';

import { citation, textBlock } from '../blocks';
import { capexRequests } from '../data/finance';
import type { CapexRequest } from '../data/finance';
import { jsonWire } from '../payloads';
import type { Scenario } from '../types';

const toRow = (request: CapexRequest): TableRow => ({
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

const toReviewAction = (request: CapexRequest): InlineAction => ({
  id: createId('act'),
  label: `Review ${request.id}`,
  request: { scenarioId: 'approve-capex', params: { request: request.id }, prompt: `Review ${request.id}` },
});

export const pendingApprovals: Scenario = {
  id: 'pending-approvals',
  title: 'CapEx decisions',
  expects: 'table',

  steps: () => [
    {
      label: 'Querying Procurement MCP',
      durationMs: 700,
      call: {
        tool: 'procurement',
        operation: 'capex.list_pending',
        ...jsonWire('capex.list_pending', { approver: 'current_user', status: 'awaiting_decision' }),
      },
    },
  ],

  respond: () => {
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
        citation(`CapEx request ${request.id}`, request.id, 'Global Procurement Portal', `capex/${request.id}`),
      ),
      followUps: ['What is our laptop refresh policy?'],
    };
  },
};
