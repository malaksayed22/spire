/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { formatCurrency } from '@/domain/format';
import type { FormBlock, FormField } from '@/domain/types';

import { approvalBlock, citation, createId, textBlock } from '../blocks';
import { findServer, getReplacementCandidates } from '../data/fleet';
import { jsonWire } from '../payloads';
import type { Scenario, ScenarioInput } from '../types';

const CANDIDATE_COUNT = 3;
const REPLACEMENT_MODEL = 'Dell PowerEdge R770';
const REPLACEMENT_PRICE = 18450;
const REPLACEMENT_QUOTE = 'Q-8831';

type Budget = { id: string; label: string; remaining: number };

const budgets: readonly Budget[] = [
  { id: 'it-infra', label: 'IT Infrastructure CapEx', remaining: 120000 },
  { id: 'dxb-ops', label: 'Dubai DC Operations', remaining: 34500 },
  { id: 'dr-reserve', label: 'Disaster Recovery Reserve', remaining: 56000 },
];

const serverField = (): FormField => ({
  key: 'server',
  label: 'Which server should I replace?',
  type: 'select',
  required: true,
  options: getReplacementCandidates(CANDIDATE_COUNT).map((server) => ({
    value: server.host,
    label: `${server.host} · ${server.model} · ${server.ageYears} yrs · ${server.site}`,
  })),
});

const budgetField = (): FormField => ({
  key: 'budget',
  label: 'Which budget should fund it?',
  type: 'select',
  required: true,
  options: budgets.map((budget) => ({
    value: budget.id,
    label: `${budget.label} · ${formatCurrency(budget.remaining)} remaining`,
  })),
});

/** Asks for whatever is still missing. Nothing runs and nothing is registered until the form is submitted. */
const askForMissing = (input: ScenarioInput): FormBlock => {
  const fields = [...(input.params.server ? [] : [serverField()]), ...(input.params.budget ? [] : [budgetField()])];
  return {
    id: createId('blk'),
    kind: 'form',
    title: 'Replace a server',
    description: `${CANDIDATE_COUNT} servers are past end of life. Choose which one to replace and which budget funds it.`,
    fields,
    submitLabel: 'Prepare replacement',
    request: { scenarioId: 'replace-server', params: { ...input.params }, prompt: 'Replace the server' },
    resolution: { status: 'open' },
  };
};

export const replaceServer: Scenario = {
  id: 'replace-server',
  title: 'Server replacement',
  expects: 'form',
  wrapSteps: true,

  /** The first answer is a form and makes no tool call. Calls start once the form is submitted. */
  steps: ({ params }) => {
    if (!params.server || !params.budget) return [];
    return [
      {
        label: 'Querying Procurement MCP',
        durationMs: 650,
        source: 'supplier-api-v3',
        call: {
          tool: 'procurement',
          operation: 'supplier.get_quote',
          ...jsonWire('supplier.get_quote', { sku: REPLACEMENT_MODEL, quantity: 1 }),
        },
      },
      { label: 'Checking budget', durationMs: 450, source: 'odoo-erp', call: null },
    ];
  },

  respond: (input) => {
    const host = input.params.server;
    const budget = budgets.find((candidate) => candidate.id === input.params.budget);

    if (!host || !budget) {
      return {
        blocks: [textBlock('"The server" matches more than one host, and I will not guess which one to replace.'), askForMissing(input)],
        citations: [],
        followUps: [],
      };
    }

    const server = findServer(host);
    return {
      blocks: [
        textBlock(`Replacing \`${host}\` with a \`${REPLACEMENT_MODEL}\` fits inside ${budget.label}.`),
        approvalBlock({
          title: `Replace ${host}`,
          summary: `Order ${REPLACEMENT_MODEL} and schedule the swap for ${host}.`,
          risk: 'financial',
          facts: [
            { label: 'Retiring', value: server ? `${host} · ${server.model}` : host },
            { label: 'Replacement', value: REPLACEMENT_MODEL },
            { label: 'Quote', value: `${REPLACEMENT_QUOTE} · ${formatCurrency(REPLACEMENT_PRICE)}` },
            { label: 'Budget', value: `${budget.label} · ${formatCurrency(budget.remaining - REPLACEMENT_PRICE)} after` },
            { label: 'Maintenance window', value: 'Sat 02:00 to 04:00 GST' },
          ],
          confirmLabel: 'Approve & order',
          call: {
            tool: 'procurement',
            operation: 'purchase_request.create',
            ...jsonWire('purchase_request.create', {
              retire_host: host,
              sku: REPLACEMENT_MODEL,
              quote: REPLACEMENT_QUOTE,
              budget: budget.id,
              amount_usd: REPLACEMENT_PRICE,
            }),
          },
        }),
      ],
      citations: [
        citation(input, {
          sourceId: 'supplier-api-v3',
          system: 'Global Procurement Portal',
          title: `Supplier quote ${REPLACEMENT_QUOTE}`,
          reference: REPLACEMENT_QUOTE,
          path: `quotes/${REPLACEMENT_QUOTE}`,
          claim: `${REPLACEMENT_MODEL} is quoted at ${formatCurrency(REPLACEMENT_PRICE)}.`,
        }),
        citation(input, {
          sourceId: 'odoo-erp',
          title: `${budget.label} budget`,
          reference: budget.id.toUpperCase(),
          path: `budgets/${budget.id}`,
          claim: `${budget.label} has ${formatCurrency(budget.remaining)} remaining.`,
        }),
      ],
      followUps: [],
    };
  },
};
