/** Runtime schemas for the built-in block kinds. A block that fails its schema is replaced by a failure block. */
import { z } from 'zod';

import { SCENARIO_IDS, TOOL_IDS } from '@/api/enums';
import type {
  ApprovalBlock,
  ChartBlock,
  DisambiguationBlock,
  FailureBlock,
  FormBlock,
  PurchaseOrderBlock,
  TableBlock,
  TableRow,
  TextBlock,
} from '@/domain/types';

const toolId = z.enum(TOOL_IDS);
const scenarioId = z.enum(SCENARIO_IDS);
const tone = z.enum(['neutral', 'running', 'success', 'danger']);
const protocol = z.enum(['xml-rpc', 'json-rpc']);

const agentRequest = z.object({
  scenarioId,
  params: z.record(z.string(), z.string()),
  prompt: z.string(),
});

export const textBlockSchema: z.ZodType<TextBlock> = z.object({
  id: z.string(),
  kind: z.literal('text'),
  text: z.string(),
});

const cellValue = z.union([z.string(), z.number(), z.object({ label: z.string(), tone })]);

export const tableRowSchema: z.ZodType<TableRow> = z.object({
  id: z.string(),
  cells: z.record(z.string(), cellValue),
});

export const tableBlockSchema: z.ZodType<TableBlock> = z.object({
  id: z.string(),
  kind: z.literal('table'),
  title: z.string(),
  columns: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      kind: z.enum(['text', 'id', 'number', 'currency', 'date', 'status']),
    }),
  ),
  rows: z.array(tableRowSchema),
  actions: z.array(z.object({ id: z.string(), label: z.string(), request: agentRequest })),
});

export const chartBlockSchema: z.ZodType<ChartBlock> = z.object({
  id: z.string(),
  kind: z.literal('chart'),
  title: z.string(),
  unit: z.string(),
  bars: z.array(z.object({ label: z.string(), value: z.number(), tone })),
});

export const disambiguationBlockSchema: z.ZodType<DisambiguationBlock> = z.object({
  id: z.string(),
  kind: z.literal('disambiguation'),
  question: z.string(),
  options: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string(), request: agentRequest })),
  freeText: z.object({ label: z.string(), placeholder: z.string(), request: agentRequest }).nullable(),
  resolution: z.union([
    z.object({ status: z.literal('open') }),
    z.object({ status: z.literal('resolved'), optionId: z.string() }),
    z.object({ status: z.literal('dismissed') }),
  ]),
});

export const approvalBlockSchema: z.ZodType<ApprovalBlock> = z.object({
  id: z.string(),
  kind: z.literal('approval'),
  actionId: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  risk: z.enum(['standard', 'financial', 'destructive']),
  facts: z.array(z.object({ label: z.string(), value: z.string() })),
  confirmLabel: z.string(),
  mutation: z.object({ tool: toolId, operation: z.string(), protocol, payload: z.string() }),
  decision: z.union([
    z.object({ status: z.literal('pending') }),
    z.object({ status: z.literal('executing') }),
    z.object({ status: z.literal('executed'), ledgerId: z.string() }),
    z.object({ status: z.literal('declined') }),
  ]),
});

export const failureBlockSchema: z.ZodType<FailureBlock> = z.object({
  id: z.string(),
  kind: z.literal('failure'),
  title: z.string(),
  detail: z.string(),
  step: z.string().nullable(),
  advice: z.string(),
  correlationId: z.string(),
  retry: agentRequest.nullable(),
});

export const purchaseOrderBlockSchema: z.ZodType<PurchaseOrderBlock> = z.object({
  id: z.string(),
  kind: z.literal('purchase_order'),
  poNumber: z.string(),
  vendor: z.string(),
  currency: z.string(),
  lines: z.array(z.object({ description: z.string(), quantity: z.number(), unitPrice: z.number() })),
  total: z.number(),
  status: z.enum(['draft', 'pending-approval', 'submitted']),
});

export const formBlockSchema: z.ZodType<FormBlock> = z.object({
  id: z.string(),
  kind: z.literal('form'),
  title: z.string(),
  description: z.string(),
  fields: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      type: z.enum(['select', 'text', 'number']),
      required: z.boolean(),
      options: z.array(z.object({ value: z.string(), label: z.string() })),
    }),
  ),
  submitLabel: z.string(),
  request: agentRequest,
  resolution: z.union([
    z.object({ status: z.literal('open') }),
    z.object({ status: z.literal('submitted'), values: z.record(z.string(), z.string()) }),
  ]),
});
