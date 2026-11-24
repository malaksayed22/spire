import { createId, formatCurrency } from '@/domain/format';
import type { ChartBlock, StatusCell, TableBlock, TableRow } from '@/domain/types';

import { citation, textBlock } from '../blocks';
import { getExposure, getVariance, invoiceLines } from '../data/finance';
import type { InvoiceLine } from '../data/finance';
import { jsonWire, odooWire } from '../payloads';
import type { Scenario } from '../types';

const toStatus = (variance: number): StatusCell => {
  if (variance === 0) return { label: 'Matched', tone: 'success' };
  if (variance < 0) return { label: `Short ${Math.abs(variance)}`, tone: 'danger' };
  return { label: `Surplus ${variance}`, tone: 'running' };
};

const toRow = (line: InvoiceLine): TableRow => ({
  id: line.invoice,
  cells: {
    invoice: line.invoice,
    vendor: line.vendor,
    model: line.model,
    office: line.office,
    invoiced: line.invoiced,
    counted: line.counted,
    variance: getVariance(line),
    exposure: getExposure(line),
    status: toStatus(getVariance(line)),
  },
});

const exposureByVendor = (lines: readonly InvoiceLine[]): ChartBlock['bars'] => {
  const totals = new Map<string, number>();
  for (const line of lines) {
    totals.set(line.vendor, (totals.get(line.vendor) ?? 0) + getExposure(line));
  }
  return [...totals.entries()]
    .filter(([, total]) => total > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([label, value]) => ({ label, value, tone: 'danger' as const }));
};

const summarize = (lines: readonly InvoiceLine[], office: string | undefined): string => {
  const scope = office ? ` for the ${office} office` : '';
  const mismatches = lines.filter((line) => getVariance(line) !== 0);
  if (mismatches.length === 0) {
    return `Compared ${lines.length} Q3 invoice lines${scope} against the physical asset count. Everything matches.`;
  }
  const exposure = mismatches.reduce((sum, line) => sum + getExposure(line), 0);
  return `Compared ${lines.length} Q3 invoice lines${scope} against the physical asset count. \`${mismatches.length}\` don't match, with \`${formatCurrency(exposure)}\` of exposure.`;
};

export const invoiceReconciliation: Scenario = {
  id: 'invoice-reconciliation',
  title: 'Q3 Odoo Reconciliation',
  expects: 'table',

  steps: () => [
    {
      label: 'Querying Odoo Finance MCP',
      durationMs: 700,
      call: {
        tool: 'odoo-finance',
        operation: 'account.move.search_read',
        ...odooWire(
          'account.move',
          'search_read',
          [[['move_type', '=', 'in_invoice'], ['invoice_date', '>=', '2026-07-01'], ['invoice_date', '<=', '2026-09-30']]],
          { fields: ['name', 'partner_id', 'invoice_line_ids', 'amount_total'] },
        ),
      },
    },
    {
      label: 'Querying Asset Mgmt MCP',
      durationMs: 650,
      call: {
        tool: 'asset-mgmt',
        operation: 'assets.count_by_model',
        ...jsonWire('assets.count_by_model', { category: 'laptop', manufacturer: 'Apple' }),
      },
    },
    { label: 'Cross-referencing invoices with inventory', durationMs: 600, call: null },
  ],

  respond: (params) => {
    const office = params.office;
    const lines = office ? invoiceLines.filter((line) => line.office === office) : invoiceLines;
    const shortLines = lines.filter((line) => getVariance(line) < 0).sort((a, b) => getExposure(b) - getExposure(a));
    const worst = shortLines[0];

    const table: TableBlock = {
      id: createId('blk'),
      kind: 'table',
      title: office ? `Q3 invoices vs inventory · ${office}` : 'Q3 invoices vs inventory',
      columns: [
        { key: 'invoice', label: 'Invoice', kind: 'id' },
        { key: 'vendor', label: 'Vendor', kind: 'text' },
        { key: 'model', label: 'Model', kind: 'text' },
        { key: 'office', label: 'Office', kind: 'text' },
        { key: 'invoiced', label: 'Invoiced', kind: 'number' },
        { key: 'counted', label: 'Counted', kind: 'number' },
        { key: 'variance', label: 'Variance', kind: 'number' },
        { key: 'exposure', label: 'Exposure', kind: 'currency' },
        { key: 'status', label: 'Status', kind: 'status' },
      ],
      rows: lines.map(toRow),
      actions: worst
        ? [
            {
              id: createId('act'),
              label: `Request credit note for ${worst.invoice}`,
              request: {
                scenarioId: 'credit-note',
                params: { invoice: worst.invoice },
                prompt: `Request a credit note for ${worst.invoice}`,
              },
            },
          ]
        : [],
    };

    const bars = exposureByVendor(lines);
    const chart: ChartBlock = { id: createId('blk'), kind: 'chart', title: 'Exposure by vendor', unit: 'USD', bars };

    const discrepancies = lines.filter((line) => getVariance(line) !== 0);
    return {
      blocks: [textBlock(summarize(lines, office)), table, ...(bars.length > 0 ? [chart] : [])],
      citations: [
        ...discrepancies.map((line) =>
          citation(`Vendor bill ${line.invoice}`, line.invoice, 'Odoo ERP', `invoices/${line.invoice}`),
        ),
        citation('Q3 physical count, laptops', 'ASSET-COUNT-2026Q3', 'Asset DB', 'assets/counts/2026Q3'),
      ],
      followUps: office
        ? ['Show CapEx requests awaiting approval']
        : ['Actually, just show me the ones in the Dubai office', 'What is our laptop refresh policy?'],
    };
  },
};
