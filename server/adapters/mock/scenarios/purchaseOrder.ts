/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { formatCurrency } from '@/domain/format';
import type { PurchaseOrderBlock } from '@/domain/types';

import { approvalBlock, citation, createId, textBlock } from '../blocks';
import { jsonWire, odooWire } from '../payloads';
import type { Scenario } from '../types';
import { LOW_STOCK_MODEL } from './macbookInventory';

const SUPPLIER = 'Apple Authorized Reseller';
const UNIT_PRICE = 3499;
const QUANTITY = 8;
const BUDGET_REMAINING = 64300;
const PO_NUMBER = 'PO-2051';

export const purchaseOrder: Scenario = {
  id: 'purchase-order',
  title: 'Purchase order',
  expects: 'approval',
  wrapSteps: true,

  steps: () => [
    {
      label: 'Querying Procurement MCP',
      durationMs: 700,
      source: 'supplier-api-v3',
      call: {
        tool: 'procurement',
        operation: 'supplier.get_quote',
        ...jsonWire('supplier.get_quote', { supplier: SUPPLIER, sku: 'MBP16-M4-24', quantity: QUANTITY }),
      },
    },
    { label: 'Checking IT Hardware budget', durationMs: 500, source: 'odoo-erp', call: null },
  ],

  respond: (input) => {
    const model = input.params.model ?? LOW_STOCK_MODEL;
    const total = UNIT_PRICE * QUANTITY;

    const draft: PurchaseOrderBlock = {
      id: createId('blk'),
      kind: 'purchase_order',
      poNumber: PO_NUMBER,
      vendor: SUPPLIER,
      currency: 'USD',
      lines: [{ description: model, quantity: QUANTITY, unitPrice: UNIT_PRICE }],
      total,
      status: 'draft',
    };

    return {
      blocks: [
        textBlock(`I drafted a purchase order for \`${QUANTITY}\` units. It fits inside the IT Hardware budget. Nothing is sent until you approve.`),
        draft,
        approvalBlock({
          title: `Create ${PO_NUMBER}`,
          summary: `${QUANTITY} × ${model} from ${SUPPLIER}`,
          risk: 'financial',
          facts: [
            { label: 'Supplier', value: SUPPLIER },
            { label: 'Quantity', value: String(QUANTITY) },
            { label: 'Unit price', value: formatCurrency(UNIT_PRICE) },
            { label: 'Total', value: formatCurrency(total) },
            { label: 'Budget after', value: `${formatCurrency(BUDGET_REMAINING - total)} remaining` },
          ],
          confirmLabel: 'Approve & order',
          call: {
            tool: 'odoo-finance',
            operation: 'purchase.order.create',
            ...odooWire('purchase.order', 'create', [
              {
                name: PO_NUMBER,
                partner_id: SUPPLIER,
                order_line: [{ product: model, product_qty: QUANTITY, price_unit: UNIT_PRICE }],
              },
            ]),
          },
        }),
      ],
      citations: [
        citation(input, {
          sourceId: 'supplier-api-v3',
          system: 'Global Procurement Portal',
          title: 'Supplier price list',
          reference: 'PRICE-APPLE-2026Q4',
          path: 'suppliers/apple/prices',
          claim: `${SUPPLIER} quotes ${formatCurrency(UNIT_PRICE)} per unit.`,
        }),
        citation(input, {
          sourceId: 'odoo-erp',
          title: 'IT Hardware CapEx budget',
          reference: 'BUD-IT-HW-2026',
          path: 'budgets/it-hardware',
          claim: `The IT Hardware budget has ${formatCurrency(BUDGET_REMAINING)} remaining.`,
        }),
      ],
      followUps: [],
    };
  },
};
