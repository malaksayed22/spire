export type InvoiceLine = {
  invoice: string;
  vendor: string;
  model: string;
  office: string;
  invoiced: number;
  counted: number;
  unitPrice: number;
};

/** Q3 vendor invoice lines against the physical count in the asset database. */
export const invoiceLines: readonly InvoiceLine[] = [
  { invoice: 'INV-2026-0912', vendor: 'TechSource Gulf', model: 'MacBook Pro 14" M4', office: 'Dubai', invoiced: 40, counted: 38, unitPrice: 2999 },
  { invoice: 'INV-2026-0927', vendor: 'TechSource Gulf', model: 'MacBook Air 13" M3', office: 'Dubai', invoiced: 25, counted: 25, unitPrice: 1299 },
  { invoice: 'INV-2026-1004', vendor: 'Apple Authorized Reseller', model: 'MacBook Pro 16" M4', office: 'Riyadh', invoiced: 12, counted: 10, unitPrice: 3499 },
  { invoice: 'INV-2026-1018', vendor: 'Dubai Digital Supply', model: 'MacBook Air 15" M3', office: 'Dubai', invoiced: 18, counted: 19, unitPrice: 1499 },
  { invoice: 'INV-2026-1031', vendor: 'Northwind Distribution', model: 'MacBook Pro 14" M4', office: 'London', invoiced: 15, counted: 15, unitPrice: 2999 },
  { invoice: 'INV-2026-1047', vendor: 'Northwind Distribution', model: 'MacBook Air 13" M3', office: 'London', invoiced: 20, counted: 18, unitPrice: 1299 },
];

export const offices = ['Dubai', 'Riyadh', 'London'] as const;

export const getVariance = (line: InvoiceLine): number => line.counted - line.invoiced;

export const getExposure = (line: InvoiceLine): number => Math.abs(getVariance(line)) * line.unitPrice;

export const findInvoiceLine = (invoice: string): InvoiceLine | undefined =>
  invoiceLines.find((line) => line.invoice === invoice);

export type CapexRequest = {
  id: string;
  requester: string;
  description: string;
  amount: number;
  submitted: string;
  budget: string;
  budgetRemaining: number;
};

export const capexRequests: readonly CapexRequest[] = [
  {
    id: 'CAPEX-2041',
    requester: 'Facilities',
    description: 'Rack cooling retrofit, Dubai data centre',
    amount: 48200,
    submitted: '2026-11-19',
    budget: 'Facilities CapEx',
    budgetRemaining: 91500,
  },
  {
    id: 'CAPEX-2043',
    requester: 'IT Operations',
    description: '12 × MacBook Pro 14" refresh',
    amount: 35988,
    submitted: '2026-11-20',
    budget: 'IT Hardware CapEx',
    budgetRemaining: 64300,
  },
  {
    id: 'CAPEX-2047',
    requester: 'Finance',
    description: 'Audit tooling annual licence',
    amount: 9400,
    submitted: '2026-11-22',
    budget: 'Finance Opex',
    budgetRemaining: 21800,
  },
];

export const findCapexRequest = (id: string): CapexRequest | undefined =>
  capexRequests.find((request) => request.id === id);
