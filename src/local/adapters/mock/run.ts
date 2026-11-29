/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { AgentRunRequest, RoutingMode, StreamEvent } from '@/contract';
import type { Block, BlockKind, FailureBlock, McpToolId, RunStep, ScenarioId } from '@/domain/types';

import { sourceLabel } from '../../catalog';
import type { AgentContext, EmitEvent } from '../AgentAdapter';
import { isApprovalBlock, isTableBlock, textBlock } from './blocks';
import { commands } from './commands';
import { describeGate, GATE_STEP_SUFFIX, planSteps } from './plan';
import type { PlannedStep } from './plan';
import { resolveRequest } from './resolveRequest';
import { getScenario } from './scenarios';
import type { Scenario, ScenarioInput, ScenarioOutcome, ScenarioParams } from './types';

/** Rows sent with the opening `block` event, and in each following `block.append`. */
export const TABLE_CHUNK_ROWS = 10;
const TABLE_CHUNK_DELAY_MS = 120;
const BLOCK_GAP_MS = 200;
const BLOCKED_STEP_DELAY_MS = 120;
const EXCLUDED_SUFFIX = ' (source excluded)';

type Routed = {
  mode: RoutingMode;
  scenarioId: ScenarioId;
  params: ScenarioParams;
  /** The tool a slash command pinned, or null. */
  pinnedToolId: McpToolId | null;
};

/** `invoke` pins a command's scenario and tool; `directive` pins a scenario; otherwise intent matching decides. */
const route = (request: AgentRunRequest): Routed => {
  if (request.invoke) {
    const { commandId, toolId } = request.invoke;
    const command = commands.find((candidate) => candidate.id === commandId);
    if (!command) throw new Error(`unknown command ${commandId}`);
    const sameScenario = request.directive?.scenarioId === command.scenarioId;
    return {
      mode: 'forced',
      scenarioId: command.scenarioId,
      params: sameScenario && request.directive ? request.directive.params : {},
      pinnedToolId: toolId,
    };
  }
  if (request.directive) {
    return { mode: 'forced', scenarioId: request.directive.scenarioId, params: request.directive.params, pinnedToolId: null };
  }
  const resolved = resolveRequest(request.prompt, { previousScenarioId: request.previousScenarioId });
  return { mode: 'intent', scenarioId: resolved.scenarioId, params: resolved.params, pinnedToolId: null };
};

const isFailureBlock = (block: Block): block is FailureBlock => block.kind === 'failure';

const exclusionOutcome = (excludedIds: readonly string[]): ScenarioOutcome => {
  const names = excludedIds.map((id) => `\`${sourceLabel(id)}\``).join(', ');
  return {
    blocks: [
      textBlock(
        `I could not answer that because ${names} ${excludedIds.length === 1 ? 'is' : 'are'} excluded from this run's sources. I did not query ${excludedIds.length === 1 ? 'it' : 'them'} and nothing was changed. Turn ${excludedIds.length === 1 ? 'it' : 'them'} back on under Sources and ask again.`,
      ),
    ],
    citations: [],
    followUps: [],
  };
};

/** The block kind to draw a skeleton for: the scenario's own guess, unless the actual answer is shaped differently. */
const deriveExpects = (scenario: Scenario, outcome: ScenarioOutcome, failing: boolean): BlockKind => {
  if (failing) return scenario.expects;
  if (outcome.blocks.some((block) => block.kind === scenario.expects)) return scenario.expects;
  return outcome.blocks.find((block) => block.kind !== 'text')?.kind ?? 'text';
};

const firstToolOf = (plan: readonly PlannedStep[]): McpToolId | null =>
  plan.find((planned) => planned.call)?.call?.tool ?? null;

export const runMock = async (request: AgentRunRequest, ctx: AgentContext, emit: EmitEvent): Promise<void> => {
  const at = (): string => new Date().toISOString();
  const routed = route(request);
  const scenario = getScenario(routed.scenarioId);

  const planningInput: ScenarioInput = {
    params: routed.params,
    prompt: request.prompt,
    sourceBaseUrl: ctx.sourceBaseUrl,
    correlationId: ctx.newCorrelationId(),
    failedStep: null,
  };
  const plan = planSteps(request.messageId, scenario, planningInput);

  const isExcluded = (planned: PlannedStep): boolean => planned.source !== null && !ctx.enabledSources.has(planned.source);
  const excludedSources = [
    ...new Set(plan.filter(isExcluded).flatMap((planned) => (planned.source ? [planned.source] : []))),
  ];
  const failing = plan.find((planned) => planned.fails && !isExcluded(planned)) ?? null;

  const input: ScenarioInput = { ...planningInput, failedStep: failing?.step.label ?? null };
  const outcome: ScenarioOutcome =
    !failing && excludedSources.length > 0 ? exclusionOutcome(excludedSources) : scenario.respond(input);

  const gateLabel = failing ? null : describeGate(outcome.blocks);
  const gateStep: RunStep | null = gateLabel
    ? { id: `${request.messageId}-${GATE_STEP_SUFFIX}`, label: gateLabel, tool: null, status: 'pending' }
    : null;

  await emit({
    type: 'run.started',
    runId: ctx.runId,
    messageId: request.messageId,
    routing: { mode: routed.mode, scenarioId: scenario.id, toolId: routed.pinnedToolId ?? firstToolOf(plan) },
    expects: deriveExpects(scenario, outcome, failing !== null),
    ts: at(),
  });

  await emit({
    type: 'steps.planned',
    steps: [...plan.map((planned) => planned.step), ...(gateStep ? [gateStep] : [])],
    ts: at(),
  });

  /* ── steps ── */
  for (const planned of plan) {
    await emit({ type: 'step', stepId: planned.step.id, state: 'running', ts: at() });

    if (isExcluded(planned)) {
      await ctx.sleep(BLOCKED_STEP_DELAY_MS);
      await emit({
        type: 'step',
        stepId: planned.step.id,
        state: 'blocked',
        label: `${planned.step.label}${EXCLUDED_SUFFIX}`,
        ts: at(),
      });
      continue;
    }

    await ctx.sleep(planned.durationMs);

    if (planned.call) {
      const entry = ctx.recordToolCall({
        tool: planned.call.tool,
        operation: planned.call.operation,
        access: 'read',
        protocol: planned.call.protocol,
        requestPayload: planned.call.payload,
        responseStatus: planned.fails ? 'failed' : 'ok',
      });
      await emit({ type: 'ledger', entry, ts: at() });
    }

    if (planned.fails) {
      await emit({ type: 'step', stepId: planned.step.id, state: 'failed', ts: at() });
      await emitBlocks(outcome.blocks, ctx, emit);
      const failure = outcome.blocks.find(isFailureBlock);
      await emit({
        type: 'error',
        code: 'tool_timeout',
        message: failure?.title ?? 'A tool call failed.',
        step: planned.step.label,
        advice: failure?.advice ?? 'Retry the request.',
        correlationId: failure?.correlationId ?? input.correlationId,
        retryable: true,
        ts: at(),
      });
      return;
    }

    await emit({ type: 'step', stepId: planned.step.id, state: 'done', ts: at() });
  }

  /* ── answer ── */
  if (gateStep) {
    await emit({ type: 'step', stepId: gateStep.id, state: 'blocked', ts: at() });
  }

  await emitBlocks(outcome.blocks, ctx, emit);

  const citations = outcome.citations.filter((entry) => ctx.enabledSources.has(entry.sourceId));
  await emit({ type: 'citations', citations, ts: at() });
  await emit({ type: 'followups', items: outcome.followUps, ts: at() });
  await emit({ type: 'run.finished', status: gateStep ? 'awaiting-input' : 'complete', ts: at() });
};

/** Sends blocks in order. Approval blocks are registered with the confirmation gate first. Long tables stream. */
const emitBlocks = async (blocks: readonly Block[], ctx: AgentContext, emit: EmitEvent): Promise<void> => {
  const at = (): string => new Date().toISOString();

  for (const [index, original] of blocks.entries()) {
    if (index > 0) await ctx.sleep(BLOCK_GAP_MS);

    const block: Block = isApprovalBlock(original)
      ? {
          ...original,
          actionId: ctx.registerPendingAction({ title: original.title, risk: original.risk, mutation: original.mutation }),
        }
      : original;

    if (isTableBlock(block) && block.rows.length > TABLE_CHUNK_ROWS) {
      const opening: StreamEvent = { type: 'block', block: { ...block, rows: block.rows.slice(0, TABLE_CHUNK_ROWS) }, ts: at() };
      await emit(opening);
      for (let offset = TABLE_CHUNK_ROWS; offset < block.rows.length; offset += TABLE_CHUNK_ROWS) {
        await ctx.sleep(TABLE_CHUNK_DELAY_MS);
        await emit({ type: 'block.append', blockId: block.id, rows: block.rows.slice(offset, offset + TABLE_CHUNK_ROWS), ts: at() });
      }
      continue;
    }

    await emit({ type: 'block', block, ts: at() });
  }
};
