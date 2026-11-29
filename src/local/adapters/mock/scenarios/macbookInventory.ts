/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { TableBlock, TableRow } from '@/domain/types';

import { citation, createId, textBlock } from '../blocks';
import { jsonWire } from '../payloads';
import type { Scenario } from '../types';

export const LOW_STOCK_MODEL = 'MacBook Pro 16" M4 · 24 GB';

type InventoryRow = {
  model: string;
  status: 'Ready' | 'Low stock' | 'In repair';
  location: string;
  quantity: number;
  team: string;
};

const inventory: readonly InventoryRow[] = [
  { model: 'MacBook Pro 14" M4 · 24 GB', status: 'Ready', location: 'Dubai', quantity: 3, team: 'Design' },
  { model: 'MacBook Pro 14" M4 · 32 GB', status: 'Ready', location: 'Dubai', quantity: 4, team: 'Engineering' },
  { model: 'MacBook Pro 16" M4 · 48 GB', status: 'Ready', location: 'London', quantity: 10, team: 'Engineering' },
  { model: 'MacBook Pro 14" M4 · 16 GB', status: 'In repair', location: 'Riyadh', quantity: 1, team: 'Sales' },
  { model: LOW_STOCK_MODEL, status: 'Low stock', location: 'London', quantity: 2, team: 'Finance' },
  { model: 'MacBook Pro 14" M4 · 48 GB', status: 'Ready', location: 'Riyadh', quantity: 3, team: 'Data' },
];

const statusTone = { Ready: 'success', 'Low stock': 'danger', 'In repair': 'running' } as const;

const toRow = (item: InventoryRow, index: number): TableRow => ({
  id: `inv-${index}`,
  cells: {
    model: item.model,
    status: { label: item.status, tone: statusTone[item.status] },
    location: item.location,
    quantity: item.quantity,
    team: item.team,
  },
});

export const macbookInventory: Scenario = {
  id: 'macbook-inventory',
  title: 'MacBook Pro inventory',
  expects: 'table',
  /** This scenario names its own steps; no generic wrappers. */
  wrapSteps: false,

  steps: () => [
    {
      label: 'Fetch Inventory Data',
      durationMs: 750,
      source: 'internal-it-db',
      call: {
        tool: 'asset-mgmt',
        operation: 'assets.list_inventory',
        ...jsonWire('assets.list_inventory', { category: 'laptop', family: 'MacBook Pro', include: ['status', 'location', 'team'] }),
      },
    },
    { label: 'Validate Specs', durationMs: 500, source: null, call: null },
    { label: 'Consolidate Formats', durationMs: 450, source: null, call: null },
    { label: 'Ready for Approvals', durationMs: 300, source: null, call: null },
  ],

  respond: (input) => {
    const table: TableBlock = {
      id: createId('blk'),
      kind: 'table',
      title: 'MacBook Pro Inventory Comparison',
      columns: [
        { key: 'model', label: 'Model', kind: 'text' },
        { key: 'status', label: 'Status', kind: 'status' },
        { key: 'location', label: 'Location', kind: 'text' },
        { key: 'quantity', label: 'Quantity', kind: 'number' },
        { key: 'team', label: 'Assigned Team', kind: 'text' },
      ],
      rows: inventory.map(toRow),
      actions: [
        {
          id: createId('act'),
          label: 'Generate PO',
          request: {
            scenarioId: 'purchase-order',
            params: { model: LOW_STOCK_MODEL },
            prompt: `Generate a purchase order for ${LOW_STOCK_MODEL}`,
          },
        },
      ],
    };

    const total = inventory.reduce((sum, item) => sum + item.quantity, 0);
    return {
      blocks: [
        textBlock(
          `You have \`${total}\` MacBook Pro units across \`3\` offices. \`${LOW_STOCK_MODEL}\` is running low in London, so it is the one worth reordering.`,
        ),
        table,
      ],
      citations: [
        citation(input, {
          sourceId: 'internal-it-db',
          title: 'MacBook Pro inventory snapshot',
          reference: 'ASSET-INV-LAPTOP',
          path: 'assets/inventory/laptops',
          claim: `${LOW_STOCK_MODEL} has 2 units left in London.`,
        }),
      ],
      followUps: ['Compare Specs', 'Draft PO', 'Check Stock'],
    };
  },
};
