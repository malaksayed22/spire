import type { StreamEvent } from '@/contract/api';
import type {
  AgentRequest,
  AssistantMessage,
  Block,
  Citation,
  Message,
  RunStep,
  Session,
  UnknownBlock,
} from '@/domain/types';

import { failureBlockId, failureFromError } from './failure';
import type { ConversationLoad, SpireAction, SpireState } from './types';
import { DEFAULT_PREFS } from './types';

export const createInitialState = (): SpireState => ({
  auth: { status: 'loading', token: null, session: null },
  sessions: {},
  conversationLoad: {},
  sessionsLoaded: false,
  searchResults: null,
  ledger: [],
  verification: null,
  commands: [],
  runLogs: {},
  approvalNotices: {},
  prefs: DEFAULT_PREFS,
});

const withSession = (state: SpireState, sessionId: string, update: (session: Session) => Session): SpireState => {
  const session = state.sessions[sessionId];
  if (!session) return state;
  return { ...state, sessions: { ...state.sessions, [sessionId]: update(session) } };
};

const updateAssistant = (
  state: SpireState,
  sessionId: string,
  messageId: string,
  update: (message: AssistantMessage) => AssistantMessage,
): SpireState =>
  withSession(state, sessionId, (session) => ({
    ...session,
    messages: session.messages.map((message: Message) =>
      message.role === 'assistant' && message.id === messageId ? update(message) : message,
    ),
  }));

const upsertBlock = (blocks: readonly Block[], block: Block): readonly Block[] =>
  blocks.some((existing) => existing.id === block.id)
    ? blocks.map((existing) => (existing.id === block.id ? block : existing))
    : [...blocks, block];

const mergeCitations = (current: readonly Citation[], incoming: readonly Citation[]): readonly Citation[] => {
  const ids = new Set(current.map((citation) => citation.id));
  return [...current, ...incoming.filter((citation) => !ids.has(citation.id))];
};

const appendToBlock = (block: Block, rows: readonly unknown[] | undefined, text: string | undefined): Block => {
  const fields: UnknownBlock = block;
  const existingRows = fields.rows;
  const existingText = fields.text;
  if (rows && Array.isArray(existingRows)) return { ...fields, rows: [...existingRows, ...rows] };
  if (text !== undefined && typeof existingText === 'string') return { ...fields, text: existingText + text };
  return block;
};

const failRunningSteps = (steps: readonly RunStep[], failedStep: string | null): readonly RunStep[] => {
  const anyRunning = steps.some((step) => step.status === 'running');
  return steps.map((step) => {
    if (anyRunning ? step.status === 'running' : failedStep !== null && step.label === failedStep) {
      return { ...step, status: 'failed' as const };
    }
    return step;
  });
};

const applyEvent = (message: AssistantMessage, event: StreamEvent, retry: AgentRequest | null): AssistantMessage => {
  switch (event.type) {
    case 'run.started':
      return { ...message, scenarioId: event.routing.scenarioId, expects: event.expects };
    case 'steps.planned':
      return { ...message, steps: event.steps };
    case 'step': {
      const known = message.steps.some((step) => step.id === event.stepId);
      const steps = known
        ? message.steps.map((step) =>
            step.id === event.stepId ? { ...step, status: event.state, label: event.label ?? step.label } : step,
          )
        : [...message.steps, { id: event.stepId, label: event.label ?? event.stepId, tool: null, status: event.state }];
      return { ...message, steps };
    }
    case 'block':
      return { ...message, blocks: upsertBlock(message.blocks, event.block) };
    case 'block.append':
      return {
        ...message,
        blocks: message.blocks.map((block) =>
          block.id === event.blockId ? appendToBlock(block, event.rows, event.text) : block,
        ),
      };
    case 'citations':
      return { ...message, citations: mergeCitations(message.citations, event.citations) };
    case 'followups':
      return { ...message, followUps: event.items };
    case 'run.finished':
      return { ...message, status: event.status };
    case 'error': {
      const failure = failureFromError(message.id, event, retry);
      return {
        ...message,
        status: 'failed',
        steps: failRunningSteps(message.steps, event.step),
        // Exactly one failure block per run: a second error replaces the first.
        blocks: upsertBlock(
          message.blocks.filter((block) => block.kind !== 'failure' || block.id === failureBlockId(message.id)),
          failure,
        ),
      };
    }
    case 'ledger':
      return message;
  }
};

const appendLog = (state: SpireState, messageId: string, raw: StreamEvent): SpireState['runLogs'] => ({
  ...state.runLogs,
  [messageId]: [...(state.runLogs[messageId] ?? []), raw],
});

const setLoad = (state: SpireState, sessionId: string, load: ConversationLoad): SpireState['conversationLoad'] => ({
  ...state.conversationLoad,
  [sessionId]: load,
});

const omitKey = <Value>(record: Readonly<Record<string, Value>>, key: string): Readonly<Record<string, Value>> =>
  Object.fromEntries(Object.entries(record).filter(([existing]) => existing !== key));

export const spireReducer = (state: SpireState, action: SpireAction): SpireState => {
  switch (action.type) {
    case 'auth-loading':
      return { ...state, auth: { ...state.auth, status: 'loading' } };

    case 'auth-anonymous':
      return { ...createInitialState(), auth: { status: 'anonymous', token: null, session: null } };

    case 'auth-authenticated':
      return { ...state, auth: { status: 'authenticated', token: action.token, session: action.session } };

    case 'session-info-updated':
      return { ...state, auth: { ...state.auth, session: action.session } };

    case 'workspace-reset':
      return { ...createInitialState(), auth: state.auth };

    case 'state-reset':
      return { ...createInitialState(), auth: { status: 'anonymous', token: null, session: null } };

    case 'conversations-listed': {
      const sessions: Record<string, Session> = {};
      const load: Record<string, ConversationLoad> = {};
      action.sessions.forEach((summary) => {
        const existing = state.sessions[summary.id];
        const alreadyLoaded = state.conversationLoad[summary.id] === 'loaded' && existing !== undefined;
        sessions[summary.id] = alreadyLoaded ? (existing.title === summary.title ? existing : { ...existing, title: summary.title }) : summary;
        load[summary.id] = alreadyLoaded ? 'loaded' : 'summary';
      });
      // A conversation created here but not yet saved must survive a refresh of the list.
      Object.values(state.sessions).forEach((local) => {
        if (sessions[local.id] === undefined && state.conversationLoad[local.id] === 'loaded') {
          sessions[local.id] = local;
          load[local.id] = 'loaded';
        }
      });
      return { ...state, sessions, conversationLoad: load, sessionsLoaded: true };
    }

    case 'conversation-loading':
      return { ...state, conversationLoad: setLoad(state, action.sessionId, 'loading') };

    case 'conversation-loaded':
      return {
        ...state,
        sessions: { ...state.sessions, [action.session.id]: action.session },
        conversationLoad: setLoad(state, action.session.id, 'loaded'),
      };

    case 'conversation-load-failed':
      return { ...state, conversationLoad: setLoad(state, action.sessionId, action.reason) };

    case 'conversation-removed':
      return {
        ...state,
        sessions: omitKey(state.sessions, action.sessionId),
        conversationLoad: omitKey(state.conversationLoad, action.sessionId),
      };

    case 'search-results':
      return { ...state, searchResults: action.results };

    case 'session-created':
      return {
        ...state,
        sessions: { ...state.sessions, [action.session.id]: action.session },
        conversationLoad: setLoad(state, action.session.id, 'loaded'),
      };

    case 'messages-appended':
      return withSession(state, action.sessionId, (session) => ({
        ...session,
        updatedAt: Math.max(session.updatedAt, ...action.messages.map((message) => message.at)),
        messages: [...session.messages, ...action.messages],
      }));

    case 'stream-event': {
      const next = updateAssistant(state, action.sessionId, action.messageId, (message) =>
        applyEvent(message, action.event, action.retry),
      );
      const withLog = { ...next, runLogs: appendLog(next, action.messageId, action.raw) };
      if (action.event.type !== 'ledger') return withLog;
      const entry = action.event.entry;
      return withLog.ledger.some((existing) => existing.id === entry.id)
        ? withLog
        : { ...withLog, ledger: [...withLog.ledger, entry] };
    }

    case 'block-replaced':
      return updateAssistant(state, action.sessionId, action.messageId, (message) => ({
        ...message,
        blocks: upsertBlock(message.blocks, action.block),
      }));

    case 'block-updated':
      return updateAssistant(state, action.sessionId, action.messageId, (message) => ({
        ...message,
        blocks: message.blocks.map((block) => (block.id === action.blockId ? action.update(block) : block)),
      }));

    case 'disambiguations-dismissed':
      return withSession(state, action.sessionId, (session) => ({
        ...session,
        messages: session.messages.map((message) =>
          message.role === 'assistant'
            ? {
                ...message,
                blocks: message.blocks.map((block) =>
                  block.kind === 'disambiguation' && isOpen(block) ? { ...block, resolution: { status: 'dismissed' } } : block,
                ),
              }
            : message,
        ),
      }));

    case 'message-status-set':
      return updateAssistant(state, action.sessionId, action.messageId, (message) => ({
        ...message,
        status: action.status,
      }));

    case 'blocked-steps-settled':
      return updateAssistant(state, action.sessionId, action.messageId, (message) => ({
        ...message,
        steps: message.steps.map((step) =>
          step.status === 'blocked' ? { ...step, status: 'done' as const, label: action.label } : step,
        ),
      }));

    case 'ledger-set':
      return { ...state, ledger: action.entries };

    case 'ledger-appended':
      return state.ledger.some((existing) => existing.id === action.entry.id)
        ? state
        : { ...state, ledger: [...state.ledger, action.entry] };

    case 'verification-set':
      return { ...state, verification: action.verification };

    case 'commands-set':
      return { ...state, commands: action.commands };

    case 'approval-notice-set': {
      if (action.notice === null) return { ...state, approvalNotices: omitKey(state.approvalNotices, action.blockId) };
      return { ...state, approvalNotices: { ...state.approvalNotices, [action.blockId]: action.notice } };
    }

    case 'prefs-set':
      return { ...state, prefs: action.prefs };
  }
};

const isOpen = (block: UnknownBlock): boolean => {
  const resolution = block.resolution;
  return typeof resolution === 'object' && resolution !== null && 'status' in resolution && resolution.status === 'open';
};
