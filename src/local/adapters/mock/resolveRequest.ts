/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { AgentRequest, ScenarioId } from '@/domain/types';

import { offices } from './data/finance';

type IntentRule = { scenarioId: ScenarioId; pattern: RegExp };

export const ASSET_ID_PATTERN = /\bAST-\d{3,6}\b/i;

/** Order matters: the first rule that matches wins, so specific intents come before broad ones. */
const intentRules: readonly IntentRule[] = [
  { scenarioId: 'asset-lookup', pattern: ASSET_ID_PATTERN },
  { scenarioId: 'replace-server', pattern: /replace.*server|server.*replac/i },
  { scenarioId: 'delete-account', pattern: /(delete|remove|deactivate|offboard).*(account|user)/i },
  { scenarioId: 'payroll-lookup', pattern: /payroll|salar(y|ies)/i },
  {
    scenarioId: 'facility-booking',
    pattern: /\b(book|reserve)\b.*\b(room|boardroom|meeting|facility)\b|\b(meeting|conference) room\b/i,
  },
  { scenarioId: 'time-off', pattern: /time off|leave|vacation|holiday|long weekend/i },
  { scenarioId: 'policy-question', pattern: /polic(y|ies)|entitle/i },
  { scenarioId: 'purchase-order', pattern: /\b(po|purchase order)\b/i },
  { scenarioId: 'pending-approvals', pattern: /approv|capex|decision/i },
  { scenarioId: 'invoice-reconciliation', pattern: /invoice|reconcil|discrepanc/i },
  { scenarioId: 'fleet-status', pattern: /fleet|servers?\b|rack/i },
  { scenarioId: 'macbook-inventory', pattern: /macbook|inventory|stock|laptop|device|\bspecs?\b/i },
];

const OFFICE_PATTERN = new RegExp(`\\b(${offices.join('|')})\\b`, 'i');
/** "just Berlin", "only the Paris office", "for the Cairo office". Used to refine a previous reconciliation. */
const OFFICE_REFINEMENT_PATTERNS: readonly RegExp[] = [
  /\b(?:in|for|at)\s+(?:the\s+)?([A-Za-z]+)\s+office\b/i,
  /\b([A-Za-z]+)\s+office\b/i,
  /\b(?:just|only)\s+(?:the\s+)?(?:ones?\s+(?:in|for|at)\s+)?(?:the\s+)?([A-Z][a-z]+)\b/,
];
const IGNORED_OFFICE_WORDS = new Set(['the', 'this', 'that', 'our', 'an', 'a', 'one', 'ones', 'main', 'head', 'home']);
const ACCOUNT_HANDLE_PATTERN = /\b([a-z]\.[a-z]+)\b/i;

export type ResolveContext = {
  /** The previous answer in this conversation, so short follow-ups ("just Dubai") keep their context. */
  previousScenarioId: ScenarioId | null;
};

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** Any office named in the prompt: a known one anywhere, or an unknown one in an explicit office phrase. */
export const findOfficeInPrompt = (prompt: string): string | null => {
  const known = OFFICE_PATTERN.exec(prompt)?.[1];
  if (known) return capitalize(known);
  for (const pattern of OFFICE_REFINEMENT_PATTERNS) {
    const word = pattern.exec(prompt)?.[1];
    if (word && !IGNORED_OFFICE_WORDS.has(word.toLowerCase())) return capitalize(word);
  }
  return null;
};

/** Intent routing. Used only when the request is neither a slash invocation nor an inline directive. */
export const resolveRequest = (prompt: string, context: ResolveContext): AgentRequest => {
  if (context.previousScenarioId === 'invoice-reconciliation') {
    const office = findOfficeInPrompt(prompt);
    if (office) return { scenarioId: 'invoice-reconciliation', params: { office }, prompt };
  }

  const rule = intentRules.find((candidate) => candidate.pattern.test(prompt));
  if (!rule) return { scenarioId: 'fallback', params: {}, prompt };

  if (rule.scenarioId === 'delete-account') {
    const handle = ACCOUNT_HANDLE_PATTERN.exec(prompt)?.[1];
    return { scenarioId: rule.scenarioId, params: handle ? { user: handle.toLowerCase() } : {}, prompt };
  }

  if (rule.scenarioId === 'invoice-reconciliation') {
    const office = OFFICE_PATTERN.exec(prompt)?.[1];
    return { scenarioId: rule.scenarioId, params: office ? { office: capitalize(office) } : {}, prompt };
  }

  if (rule.scenarioId === 'asset-lookup') {
    const assetId = ASSET_ID_PATTERN.exec(prompt)?.[0];
    return { scenarioId: rule.scenarioId, params: assetId ? { assetId: assetId.toUpperCase() } : {}, prompt };
  }

  return { scenarioId: rule.scenarioId, params: {}, prompt };
};
