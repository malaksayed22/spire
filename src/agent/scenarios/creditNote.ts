import { formatCurrency } from '@/domain/format';

import { approvalBlock, citation, textBlock } from '../blocks';
import { findInvoiceLine, getExposure, getVariance, invoiceLines } from '../data/finance';
import { odooWire } from '../payloads';
import type { Scenario, ScenarioParams } from '../types';

const resolveLine = (params: ScenarioParams) =>
  findInvoiceLine(params.invoice ?? '') ?? invoiceLines.find((line) => getVariance(line) < 0);

export const creditNote: Scenario = {
  id: 'credit-note',
  title: 'Vendor credit note',
  expects: 'approval',

  steps: (params) => {
    const line = resolveLine(params);
    return [
      {
        label: 'Querying Odoo Finance MCP',
        durationMs: 700,
        call: {
          tool: 'odoo-finance',
          operation: 'account.move.read',
          ...odooWire('account.move', 'search_read', [[['name', '=', line?.invoice ?? '']]], {
            fields: ['name', 'partner_id', 'amount_total', 'invoice_line_ids'],
          }),
        },
      },
    ];
  },

  respond: (params) => {
    const line = resolveLine(params);
    if (!line) return { blocks: [textBlock('There are no short-shipped invoices to dispute.')], citations: [], followUps: [] };

    const shortfall = Math.abs(getVariance(line));
    const credit = getExposure(line);
    return {
      blocks: [
        textBlock(`\`${line.invoice}\` was billed for \`${line.invoiced}\` units but only \`${line.counted}\` are in the asset database.`),
        approvalBlock({
          title: `Request credit note for ${line.invoice}`,
          summary: `${line.vendor} billed ${shortfall} ${line.model} units that were never received.`,
          risk: 'financial',
          facts: [
            { label: 'Vendor', value: line.vendor },
            { label: 'Shortfall', value: `${shortfall} units` },
            { label: 'Unit price', value: formatCurrency(line.unitPrice) },
            { label: 'Credit requested', value: formatCurrency(credit) },
          ],
          confirmLabel: 'Send request',
          call: {
            tool: 'odoo-finance',
            operation: 'account.move.create',
            ...odooWire('account.move', 'create', [
              {
                move_type: 'in_refund',
                reversed_entry_id: line.invoice,
                amount_total: credit,
                narration: `Short shipment: ${shortfall} units not received`,
              },
            ]),
          },
        }),
      ],
      citations: [citation(`Vendor bill ${line.invoice}`, line.invoice, 'Odoo ERP', `invoices/${line.invoice}`)],
      followUps: [],
    };
  },
};
