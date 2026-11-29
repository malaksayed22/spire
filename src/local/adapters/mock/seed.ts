/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
/**
 * SEED DEMO DATA. Created once per demo account on its first login so the app is not empty.
 * None of these conversations contain an approval, and none writes to the audit tables:
 * the audit trail only ever holds calls that really happened on this server.
 */
import type { Conversation } from '@/contract';
import type { AgentRequest, AssistantMessage, PersonaId, RunStep, UserMessage } from '@/domain/types';

import type { DemoSeed } from '../AgentAdapter';
import { createId } from './blocks';
import { planSteps } from './plan';
import { getScenario } from './scenarios';
import type { ScenarioInput } from './types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TURN_GAP = 4_000;

type SeedConversation = { startedAgoMs: number; turns: readonly AgentRequest[] };

const ask = (scenarioId: AgentRequest['scenarioId'], prompt: string, params: AgentRequest['params'] = {}): AgentRequest => ({
  scenarioId,
  params,
  prompt,
});

const SEED_CONVERSATIONS: Readonly<Record<PersonaId, readonly SeedConversation[]>> = {
  ceo: [
    { startedAgoMs: 95 * MINUTE, turns: [ask('pending-approvals', 'What decisions are awaiting my approval?')] },
    { startedAgoMs: 1 * DAY + 7 * HOUR, turns: [ask('policy-question', 'What is our laptop refresh policy?')] },
  ],
  cfo: [
    {
      startedAgoMs: 130 * MINUTE,
      turns: [
        ask('invoice-reconciliation', 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies'),
        ask('invoice-reconciliation', 'Actually, just show me the ones in the Dubai office', { office: 'Dubai' }),
      ],
    },
    { startedAgoMs: 1 * DAY + 13 * HOUR, turns: [ask('policy-question', 'What is our laptop refresh policy?')] },
    { startedAgoMs: 2 * DAY + 8 * HOUR, turns: [ask('pending-approvals', 'Show CapEx requests awaiting approval')] },
  ],
  it: [
    { startedAgoMs: 50 * MINUTE, turns: [ask('fleet-status', 'Show server fleet status')] },
    { startedAgoMs: 1 * DAY + 9 * HOUR, turns: [ask('macbook-inventory', 'Show our MacBook Pro inventory')] },
  ],
};

const SEED_WORKSPACES: Readonly<Record<PersonaId, readonly { name: string; description: string; prompt: string }[]>> = {
  ceo: [
    { name: 'Board preparation', description: 'Decisions and approvals to clear before the next board meeting.', prompt: 'What decisions are awaiting my approval?' },
    { name: 'Leave planning', description: 'Time off around public holidays.', prompt: 'I want to book time off around the long weekend' },
  ],
  cfo: [
    { name: 'Q3 reconciliation', description: 'Vendor invoices against the physical asset count.', prompt: 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies' },
    { name: 'CapEx review', description: 'Requests waiting on a finance decision.', prompt: 'Show CapEx requests awaiting approval' },
  ],
  it: [
    { name: 'Fleet health', description: 'Server age, warranty and end-of-life hosts.', prompt: 'Show server fleet status' },
    { name: 'Offboarding', description: 'Directory clean-up for leavers.', prompt: 'Delete the user account for Jordan' },
  ],
};

const buildTurn = (request: AgentRequest, startedAt: number, sourceBaseUrl: string): readonly [UserMessage, AssistantMessage] => {
  const scenario = getScenario(request.scenarioId);
  const assistantId = createId('msg');
  const input: ScenarioInput = {
    params: request.params,
    prompt: request.prompt,
    sourceBaseUrl,
    correlationId: 'COR-00000000',
    failedStep: null,
  };
  const steps: readonly RunStep[] = planSteps(assistantId, scenario, input).map((planned) => ({ ...planned.step, status: 'done' }));
  const outcome = scenario.respond(input);

  const user: UserMessage = { id: createId('msg'), role: 'user', at: startedAt, text: request.prompt, attachments: [] };
  const assistant: AssistantMessage = {
    id: assistantId,
    role: 'assistant',
    at: startedAt + TURN_GAP,
    status: 'complete',
    scenarioId: scenario.id,
    expects: scenario.expects,
    steps,
    blocks: outcome.blocks,
    citations: outcome.citations,
    followUps: outcome.followUps,
  };
  return [user, assistant];
};

export const buildDemoSeed = (personaId: PersonaId, now: number, sourceBaseUrl: string): DemoSeed => {
  const conversations = SEED_CONVERSATIONS[personaId].map((seed): Conversation => {
    const createdAt = now - seed.startedAgoMs;
    const messages = seed.turns.flatMap((turn, index) => buildTurn(turn, createdAt + index * 2 * TURN_GAP, sourceBaseUrl));
    const last = messages[messages.length - 1];
    return {
      id: createId('conv'),
      title: getScenario(seed.turns[0]?.scenarioId ?? 'fallback').title,
      createdAt,
      updatedAt: last?.at ?? createdAt,
      messages,
    };
  });

  const workspaces = SEED_WORKSPACES[personaId].map((workspace) => ({ id: createId('ws'), ...workspace }));
  return { conversations, workspaces };
};
