import { createId, formatCurrency } from '@/domain/format';
import type { AgentRequest, DisambiguationBlock, DisambiguationOption } from '@/domain/types';

import { approvalBlock, citation, textBlock } from '../blocks';
import { findServer, getReplacementCandidates } from '../data/fleet';
import { jsonWire } from '../payloads';
import type { Scenario, ScenarioParams } from '../types';

const CANDIDATE_COUNT = 3;
const REPLACEMENT_MODEL = 'Dell PowerEdge R770';
const REPLACEMENT_PRICE = 18450;
const REPLACEMENT_QUOTE = 'Q-8831';

type Budget = { id: string; label: string; remaining: number };

const budgets: readonly Budget[] = [
  { id: 'it-infra', label: 'IT Infrastructure CapEx', remaining: 120000 },
  { id: 'dxb-ops', label: 'Dubai DC Operations', remaining: 34500 },
];

const withParams = (params: ScenarioParams, prompt: string): AgentRequest => ({
  scenarioId: 'replace-server',
  params,
  prompt,
});

const askWhichServer = (): DisambiguationBlock => ({
  id: createId('blk'),
  kind: 'disambiguation',
  question: `${CANDIDATE_COUNT} servers are past end of life. Which one should I replace?`,
  resolution: { status: 'open' },
  options: getReplacementCandidates(CANDIDATE_COUNT).map(
    (server): DisambiguationOption => ({
      id: server.host,
      label: server.host,
      detail: `${server.model} · ${server.ageYears} yrs · ${server.site}`,
      request: withParams({ server: server.host }, `Replace ${server.host}`),
    }),
  ),
});

const askWhichBudget = (host: string): DisambiguationBlock => ({
  id: createId('blk'),
  kind: 'disambiguation',
  question: `Which budget should fund the replacement for ${host}?`,
  resolution: { status: 'open' },
  options: budgets.map(
    (budget): DisambiguationOption => ({
      id: budget.id,
      label: budget.label,
      detail: `${formatCurrency(budget.remaining)} remaining`,
      request: withParams({ server: host, budget: budget.id }, `Use ${budget.label}`),
    }),
  ),
});

export const replaceServer: Scenario = {
  id: 'replace-server',
  title: 'Server replacement',
  expects: 'disambiguation',

  steps: (params) => {
    const resolving = !params.server || !params.budget;
    return [
      {
        label: resolving ? 'Resolving which server' : 'Querying Procurement MCP',
        durationMs: 650,
        call: resolving
          ? {
              tool: 'asset-mgmt',
              operation: 'assets.find_replacement_candidates',
              ...jsonWire('assets.find_replacement_candidates', { category: 'server', status: 'end_of_life' }),
            }
          : {
              tool: 'procurement',
              operation: 'supplier.get_quote',
              ...jsonWire('supplier.get_quote', { sku: REPLACEMENT_MODEL, quantity: 1 }),
            },
      },
    ];
  },

  respond: (params) => {
    const host = params.server;
    const budget = budgets.find((candidate) => candidate.id === params.budget);

    if (!host) {
      return {
        blocks: [textBlock('"The server" matches more than one host, and I will not guess which one to replace.'), askWhichServer()],
        citations: [citation('Server inventory export', 'ASSET-SRV-ALL', 'Asset DB', 'assets/inventory/servers')],
        followUps: [],
      };
    }

    if (!budget) {
      return { blocks: [askWhichBudget(host)], citations: [], followUps: [] };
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
        citation(`Supplier quote ${REPLACEMENT_QUOTE}`, REPLACEMENT_QUOTE, 'Global Procurement Portal', `quotes/${REPLACEMENT_QUOTE}`),
        citation(`${budget.label} budget`, budget.id.toUpperCase(), 'Odoo ERP', `budgets/${budget.id}`),
      ],
      followUps: [],
    };
  },
};
