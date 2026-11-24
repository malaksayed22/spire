import { streamAgentRun } from '@/api/stream';
import type { AgentRunRequest, StreamEvent } from '@/contract/api';
import { createId } from '@/domain/format';
import type {
  AgentRequest,
  AssistantMessage,
  Attachment,
  DisambiguationBlock,
  FormBlock,
  Message,
  ScenarioId,
  Session,
  UserMessage,
} from '@/domain/types';
import { parseBlock } from '@/features/blocks/registry';
import { disambiguationBlockSchema, formBlockSchema, tableRowSchema } from '@/features/blocks/schemas';

import { failureForInvalidBlock } from '../failure';
import { findLatestAssistant, hasPendingApproval } from '../selectors';
import type { ActionContext } from './context';

const TITLE_MAX_LENGTH = 42;

export type SubmitInput = {
  /** Null starts a new session. */
  sessionId: string | null;
  text: string;
  attachments: readonly Attachment[];
  /** Set when the slash palette forced a tool. */
  invoke: AgentRunRequest['invoke'];
};

type RunInput = {
  prompt: string;
  directive: AgentRunRequest['directive'];
  invoke: AgentRunRequest['invoke'];
  attachments: readonly Attachment[];
};

const truncate = (text: string): string =>
  text.length > TITLE_MAX_LENGTH ? `${text.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…` : text;

const toDirective = (request: AgentRequest): AgentRunRequest['directive'] => ({
  scenarioId: request.scenarioId,
  params: request.params,
});

/** What a failure block's Retry button re-sends when the original run request is no longer in memory. */
const toRetry = (input: RunInput, scenarioId: ScenarioId): AgentRequest => ({
  scenarioId: input.directive?.scenarioId ?? scenarioId,
  params: input.directive?.params ?? {},
  prompt: input.prompt,
});

const findAssistant = (session: Session | undefined, messageId: string): AssistantMessage | undefined =>
  session?.messages.find(
    (message): message is AssistantMessage => message.role === 'assistant' && message.id === messageId,
  );

export const createRunActions = (ctx: ActionContext) => {
  const { store, persistence, runs } = ctx;
  const { dispatch, getState } = store;

  /** Checks a block (or appended rows) against its schema; a malformed one is replaced by a failure block. */
  const prepareEvent = (sessionId: string, messageId: string, event: StreamEvent): StreamEvent => {
    if (event.type === 'block') {
      const parsed = parseBlock(event.block);
      return parsed.ok ? { ...event, block: parsed.block } : { ...event, block: failureForInvalidBlock(event.block.id, event.block.kind) };
    }
    if (event.type === 'block.append' && event.rows) {
      const target = findAssistant(getState().sessions[sessionId], messageId)?.blocks.find((block) => block.id === event.blockId);
      const valid = event.rows.every((row) => tableRowSchema.safeParse(row).success);
      if (target?.kind === 'table' && !valid) {
        return { type: 'block', block: failureForInvalidBlock(event.blockId, 'table'), ts: event.ts };
      }
    }
    return event;
  };

  const consume = async (sessionId: string, messageId: string, request: AgentRunRequest, retry: AgentRequest): Promise<void> => {
    const controller = new AbortController();
    runs.controllers.set(messageId, controller);
    runs.requests.set(messageId, request);
    try {
      for await (const raw of streamAgentRun(request, controller.signal)) {
        if (controller.signal.aborted) break;
        dispatch({
          type: 'stream-event',
          sessionId,
          messageId,
          event: prepareEvent(sessionId, messageId, raw),
          raw,
          retry,
        });
        if (raw.type === 'run.finished' || raw.type === 'error') void persistence.flush(sessionId);
      }
    } finally {
      runs.controllers.delete(messageId);
    }
  };

  /** Appends the turn to the conversation (creating it if needed), then streams the run. Returns the conversation id. */
  const startRun = (sessionId: string | null, input: RunInput): string | null => {
    const state = getState();
    const info = state.auth.session;
    if (!info) return null;

    const existing = sessionId ? state.sessions[sessionId] : undefined;
    // A pending approval halts the conversation until a human decides.
    if (hasPendingApproval(existing)) return null;

    const now = Date.now();
    const conversationId = existing?.id ?? createId('ses');
    if (!existing) {
      dispatch({
        type: 'session-created',
        session: {
          id: conversationId,
          ownerId: info.personaId,
          title: truncate(input.prompt),
          createdAt: now,
          updatedAt: now,
          messages: [],
        },
      });
    } else {
      dispatch({ type: 'disambiguations-dismissed', sessionId: conversationId });
    }

    const previousScenarioId = findLatestAssistant(existing)?.scenarioId ?? null;
    const userMessage: UserMessage = {
      id: createId('msg'),
      role: 'user',
      at: now,
      text: input.prompt,
      attachments: input.attachments,
    };
    const assistantMessage: AssistantMessage = {
      id: createId('msg'),
      role: 'assistant',
      at: now + 1,
      status: 'running',
      scenarioId: input.directive?.scenarioId ?? previousScenarioId ?? 'fallback',
      expects: 'text',
      steps: [],
      blocks: [],
      citations: [],
      followUps: [],
    };
    const appended: readonly Message[] = [userMessage, assistantMessage];
    dispatch({ type: 'messages-appended', sessionId: conversationId, messages: appended });

    const request: AgentRunRequest = {
      conversationId,
      messageId: assistantMessage.id,
      prompt: input.prompt,
      directive: input.directive,
      invoke: input.invoke,
      sources: info.sources.filter((source) => source.enabled).map((source) => source.id),
      previousScenarioId,
      attachments: input.attachments.map(({ name, sizeBytes }) => ({ name, sizeBytes })),
    };
    void consume(conversationId, assistantMessage.id, request, toRetry(input, assistantMessage.scenarioId));
    return conversationId;
  };

  const submitPrompt = ({ sessionId, text, attachments, invoke }: SubmitInput): string | null =>
    startRun(sessionId, { prompt: text.trim(), directive: null, invoke, attachments });

  /** Runs an already-resolved request, e.g. a table's inline action. */
  const sendRequest = (sessionId: string | null, request: AgentRequest): string | null =>
    startRun(sessionId, { prompt: request.prompt, directive: toDirective(request), invoke: null, attachments: [] });

  /** Re-sends a run. Uses the original request while it is in memory; after a reload only the prompt survives. */
  const retryRun = (sessionId: string, failedMessageId: string, retry: AgentRequest | null): string | null => {
    const original = runs.requests.get(failedMessageId);
    if (original) {
      return startRun(sessionId, {
        prompt: original.prompt,
        directive: original.directive,
        invoke: original.invoke,
        attachments: [],
      });
    }
    return retry ? startRun(sessionId, { prompt: retry.prompt, directive: null, invoke: null, attachments: [] }) : null;
  };

  const settleAnswered = (sessionId: string, messageId: string, label: string): void => {
    dispatch({ type: 'blocked-steps-settled', sessionId, messageId, label });
    dispatch({ type: 'message-status-set', sessionId, messageId, status: 'complete' });
  };

  const findBlock = <Block extends { id: string }>(
    sessionId: string,
    messageId: string,
    blockId: string,
    isKind: (block: unknown) => block is Block,
  ): Block | undefined => {
    const block = findAssistant(getState().sessions[sessionId], messageId)?.blocks.find((candidate) => candidate.id === blockId);
    return isKind(block) ? block : undefined;
  };

  const isDisambiguation = (block: unknown): block is DisambiguationBlock => disambiguationBlockSchema.safeParse(block).success;
  const isForm = (block: unknown): block is FormBlock => formBlockSchema.safeParse(block).success;

  const chooseOption = (sessionId: string, messageId: string, blockId: string, optionId: string): void => {
    const block = findBlock(sessionId, messageId, blockId, isDisambiguation);
    const option = block?.options.find((candidate) => candidate.id === optionId);
    if (!block || !option || block.resolution.status !== 'open') return;
    dispatch({
      type: 'block-updated',
      sessionId,
      messageId,
      blockId,
      update: (current) => (isDisambiguation(current) ? { ...current, resolution: { status: 'resolved', optionId } } : current),
    });
    settleAnswered(sessionId, messageId, 'Clarified by user');
    startRun(sessionId, {
      prompt: option.request.prompt.length > 0 ? option.request.prompt : option.label,
      directive: toDirective(option.request),
      invoke: null,
      attachments: [],
    });
  };

  const submitFreeText = (sessionId: string, messageId: string, blockId: string, text: string): void => {
    const block = findBlock(sessionId, messageId, blockId, isDisambiguation);
    const answer = text.trim();
    if (!block?.freeText || block.resolution.status !== 'open' || answer.length === 0) return;
    const { request } = block.freeText;
    dispatch({
      type: 'block-updated',
      sessionId,
      messageId,
      blockId,
      update: (current) =>
        isDisambiguation(current) ? { ...current, resolution: { status: 'resolved', optionId: 'free-text' } } : current,
    });
    settleAnswered(sessionId, messageId, 'Clarified by user');
    startRun(sessionId, {
      prompt: answer,
      directive: { scenarioId: request.scenarioId, params: { ...request.params, answer } },
      invoke: null,
      attachments: [],
    });
  };

  const submitForm = (sessionId: string, messageId: string, blockId: string, values: Readonly<Record<string, string>>): void => {
    const block = findBlock(sessionId, messageId, blockId, isForm);
    if (!block || block.resolution.status !== 'open') return;
    dispatch({
      type: 'block-updated',
      sessionId,
      messageId,
      blockId,
      update: (current) => (isForm(current) ? { ...current, resolution: { status: 'submitted', values } } : current),
    });
    settleAnswered(sessionId, messageId, 'Details provided');
    startRun(sessionId, {
      prompt: block.request.prompt.length > 0 ? block.request.prompt : block.title,
      directive: { scenarioId: block.request.scenarioId, params: { ...block.request.params, ...values } },
      invoke: null,
      attachments: [],
    });
  };

  return { submitPrompt, sendRequest, retryRun, chooseOption, submitFreeText, submitForm };
};
