import { COMMIT_STEP_SUFFIX, concludeRun, planRun } from '@/agent/planRun';
import { toReadDraft } from '@/agent/runScenario';
import type { RunContext } from '@/agent/runScenario';
import { getScenario } from '@/agent/scenarios';
import { createId } from '@/domain/format';
import { nextLedgerId } from '@/domain/ledger';
import { DEFAULT_PERSONA_ID, getPersona } from '@/domain/personas';
import { getTool } from '@/domain/tools';
import type {
  AgentRequest,
  AssistantMessage,
  Block,
  PersonaId,
  RunStep,
  UserMessage,
} from '@/domain/types';

import { createSpireStore } from './store';
import type { SpireStore } from './store';
import type { SpireState } from './types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const STEP_GAP = 600;

type SeedTurn = { request: AgentRequest; approved?: boolean };

type SeedSession = {
  ownerId: PersonaId;
  startedAt: number;
  turns: readonly SeedTurn[];
};

const startOfDay = (now: number): number => {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

const request = (scenarioId: AgentRequest['scenarioId'], prompt: string, params: AgentRequest['params'] = {}): AgentRequest => ({
  scenarioId,
  params,
  prompt,
});

const buildSessions = (now: number): readonly SeedSession[] => {
  const today = startOfDay(now);
  const daysAgoAt = (days: number, hour: number) => today - days * DAY + hour * HOUR;
  const minutesAgo = (minutes: number) => now - minutes * MINUTE;

  return [
    {
      ownerId: 'ceo',
      startedAt: daysAgoAt(3, 9),
      turns: [{ request: request('time-off', 'I want to book a day off before the weekend'), approved: true }],
    },
    {
      ownerId: 'cfo',
      startedAt: daysAgoAt(3, 14),
      turns: [
        {
          request: request('credit-note', 'Request a credit note for INV-2026-1004', { invoice: 'INV-2026-1004' }),
          approved: true,
        },
      ],
    },
    {
      ownerId: 'it',
      startedAt: daysAgoAt(2, 10),
      turns: [{ request: request('purchase-order', 'Generate a purchase order for the low-stock MacBook'), approved: true }],
    },
    {
      ownerId: 'cfo',
      startedAt: daysAgoAt(2, 16),
      turns: [{ request: request('pending-approvals', 'Show CapEx requests awaiting approval') }],
    },
    {
      ownerId: 'ceo',
      startedAt: daysAgoAt(1, 17),
      turns: [{ request: request('policy-question', 'What is our laptop refresh policy?') }],
    },
    {
      ownerId: 'cfo',
      startedAt: daysAgoAt(1, 11),
      turns: [{ request: request('policy-question', 'What is our laptop refresh policy?') }],
    },
    {
      ownerId: 'it',
      startedAt: daysAgoAt(1, 15),
      turns: [{ request: request('macbook-inventory', 'Show our MacBook Pro inventory') }],
    },
    {
      ownerId: 'ceo',
      startedAt: minutesAgo(95),
      turns: [{ request: request('pending-approvals', 'What decisions are awaiting my approval?') }],
    },
    {
      ownerId: 'cfo',
      startedAt: minutesAgo(130),
      turns: [
        {
          request: request(
            'invoice-reconciliation',
            'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies',
          ),
        },
        {
          request: request(
            'invoice-reconciliation',
            'Actually, just show me the ones in the Dubai office',
            { office: 'Dubai' },
          ),
        },
      ],
    },
    {
      ownerId: 'it',
      startedAt: minutesAgo(50),
      turns: [{ request: request('fleet-status', 'Show server fleet status') }],
    },
  ];
};

const approveBlocks = (
  blocks: readonly Block[],
  appendWrite: (block: Extract<Block, { kind: 'approval' }>) => string,
): readonly Block[] =>
  blocks.map((block) =>
    block.kind === 'approval' && block.decision.status === 'pending'
      ? { ...block, decision: { status: 'executed' as const, ledgerId: appendWrite(block) } }
      : block,
  );

/** Replays a turn instantly: every step done, every read logged, approvals (if any) executed and logged. */
const replayTurn = (
  store: SpireStore,
  session: SeedSession,
  sessionId: string,
  turn: SeedTurn,
  startedAt: number,
): number => {
  const scenario = getScenario(turn.request.scenarioId);
  const assistantId = createId('msg');
  const plan = planRun(assistantId, scenario, turn.request.params);
  const context: RunContext = {
    ownerId: session.ownerId,
    sessionId,
    messageId: assistantId,
    prompt: turn.request.prompt,
  };

  plan.forEach((planned, index) => {
    const draft = toReadDraft(planned, context, startedAt + (index + 1) * STEP_GAP);
    if (draft) store.dispatch({ type: 'ledger-appended', id: nextLedgerId(), draft });
  });

  const finishedAt = startedAt + (plan.length + 1) * STEP_GAP;
  const conclusion = concludeRun(assistantId, scenario, turn.request.params, false);
  const doneSteps: RunStep[] = plan.map((planned) => ({ ...planned.step, status: 'done' }));
  const extraSteps: RunStep[] = [];

  const blocks = turn.approved
    ? approveBlocks(conclusion.blocks, (block) => {
        const id = nextLedgerId();
        store.dispatch({
          type: 'ledger-appended',
          id,
          draft: {
            at: finishedAt + STEP_GAP,
            ownerId: session.ownerId,
            sessionId,
            prompt: turn.request.prompt,
            tool: block.mutation.tool,
            operation: block.mutation.operation,
            access: 'write',
            protocol: block.mutation.protocol,
            payload: block.mutation.payload,
            outcome: 'ok',
          },
        });
        extraSteps.push(
          { id: `${assistantId}-gate`, label: `Approved by ${getPersona(session.ownerId).name}`, tool: null, status: 'done' },
          {
            id: `${assistantId}-${COMMIT_STEP_SUFFIX}-send`,
            label: `Executing POST via ${getTool(block.mutation.tool).label}`,
            tool: block.mutation.tool,
            status: 'done',
          },
          { id: `${assistantId}-${COMMIT_STEP_SUFFIX}-verify`, label: 'Ledger commit verified', tool: null, status: 'done' },
        );
        return id;
      })
    : conclusion.blocks;

  const userMessage: UserMessage = {
    id: createId('msg'),
    role: 'user',
    at: startedAt,
    text: turn.request.prompt,
    attachments: [],
  };
  const assistantMessage: AssistantMessage = {
    id: assistantId,
    role: 'assistant',
    at: finishedAt,
    status: 'complete',
    scenarioId: scenario.id,
    expects: scenario.expects,
    steps: [...doneSteps, ...extraSteps],
    blocks,
    citations: conclusion.citations,
    followUps: conclusion.followUps,
  };
  store.dispatch({ type: 'messages-appended', sessionId, messages: [userMessage, assistantMessage] });
  return finishedAt + STEP_GAP * 2;
};

/** Builds the starting state: a few finished conversations per role, with their ledger entries, oldest first. */
export const createSeededState = (now: number): SpireState => {
  const store = createSpireStore({ personaId: DEFAULT_PERSONA_ID, sessions: {}, ledger: [] });

  [...buildSessions(now)]
    .sort((a, b) => a.startedAt - b.startedAt)
    .forEach((seed) => {
      const firstScenario = getScenario(seed.turns[0]?.request.scenarioId ?? 'fallback');
      const sessionId = createId('ses');
      store.dispatch({
        type: 'session-created',
        session: {
          id: sessionId,
          ownerId: seed.ownerId,
          title: firstScenario.title,
          createdAt: seed.startedAt,
          updatedAt: seed.startedAt,
          messages: [],
        },
      });
      let cursor = seed.startedAt;
      seed.turns.forEach((turn) => {
        cursor = replayTurn(store, seed, sessionId, turn, cursor);
      });
    });

  return store.getState();
};
