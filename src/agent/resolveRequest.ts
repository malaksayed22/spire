import { offices } from './data/finance';
import type { AgentRequest, ScenarioId } from '@/domain/types';

type IntentRule = { scenarioId: ScenarioId; pattern: RegExp };

/** Order matters: the first rule that matches wins, so specific intents come before broad ones. */
const intentRules: readonly IntentRule[] = [
  { scenarioId: 'replace-server', pattern: /replace.*server|server.*replac/i },
  { scenarioId: 'delete-account', pattern: /(delete|remove|deactivate|offboard).*(account|user)/i },
  { scenarioId: 'payroll-lookup', pattern: /payroll|salar(y|ies)/i },
  { scenarioId: 'time-off', pattern: /time off|leave|vacation|holiday|long weekend/i },
  { scenarioId: 'policy-question', pattern: /polic(y|ies)|entitle/i },
  { scenarioId: 'purchase-order', pattern: /\b(po|purchase order)\b/i },
  { scenarioId: 'pending-approvals', pattern: /approv|capex|decision/i },
  { scenarioId: 'invoice-reconciliation', pattern: /invoice|reconcil|discrepanc/i },
  { scenarioId: 'fleet-status', pattern: /fleet|servers?\b|rack/i },
  { scenarioId: 'macbook-inventory', pattern: /macbook|inventory|stock|laptop|device/i },
];

const OFFICE_PATTERN = new RegExp(`\\b(${offices.join('|')})\\b`, 'i');
const ACCOUNT_HANDLE_PATTERN = /\b([a-z]\.[a-z]+)\b/i;

export type ResolveContext = {
  /** A slash command pins the capability and skips intent matching. */
  pinnedScenarioId: ScenarioId | null;
  /** The previous answer in this session, used so short follow-ups ("just Dubai") keep their context. */
  previousScenarioId: ScenarioId | null;
};

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

export const resolveRequest = (prompt: string, context: ResolveContext): AgentRequest => {
  if (context.pinnedScenarioId) {
    return { scenarioId: context.pinnedScenarioId, params: {}, prompt };
  }

  const office = OFFICE_PATTERN.exec(prompt)?.[1];
  if (context.previousScenarioId === 'invoice-reconciliation' && office) {
    return { scenarioId: 'invoice-reconciliation', params: { office: capitalize(office) }, prompt };
  }

  const rule = intentRules.find((candidate) => candidate.pattern.test(prompt));
  if (!rule) return { scenarioId: 'fallback', params: {}, prompt };

  if (rule.scenarioId === 'delete-account') {
    const handle = ACCOUNT_HANDLE_PATTERN.exec(prompt)?.[1];
    return { scenarioId: rule.scenarioId, params: handle ? { user: handle.toLowerCase() } : {}, prompt };
  }

  return { scenarioId: rule.scenarioId, params: {}, prompt };
};
