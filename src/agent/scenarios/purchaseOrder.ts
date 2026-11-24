import { formatCurrency } from '@/domain/format';

import { approvalBlock, citation, textBlock } from '../blocks';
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

  steps: () => [
    {
      label: 'Querying Procurement MCP',
      durationMs: 700,
      call: {
        tool: 'procurement',
        operation: 'supplier.get_quote',
        ...jsonWire('supplier.get_quote', { supplier: SUPPLIER, sku: 'MBP16-M4-24', quantity: QUANTITY }),
      },
    },
    { label: 'Checking IT Hardware budget', durationMs: 500, call: null },
  ],

  respond: (params) => {
    const model = params.model ?? LOW_STOCK_MODEL;
    const total = UNIT_PRICE * QUANTITY;
    return {
      blocks: [
        textBlock(`I drafted a purchase order for \`${QUANTITY}\` units. It fits inside the IT Hardware budget. Nothing is sent until you approve.`),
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
                partner_id: 'Apple Authorized Reseller',
                order_line: [{ product: model, product_qty: QUANTITY, price_unit: UNIT_PRICE }],
              },
            ]),
          },
        }),
      ],
      citations: [
        citation('Supplier price list', 'PRICE-APPLE-2026Q4', 'Global Procurement Portal', 'suppliers/apple/prices'),
        citation('IT Hardware CapEx budget', 'BUD-IT-HW-2026', 'Odoo ERP', 'budgets/it-hardware'),
      ],
      followUps: [],
    };
  },
};
