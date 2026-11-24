import type { AgentRunRequest } from '@/contract/api';
import type { Persistence } from '../persistence';
import type { SpireStore } from '../store';

/** Live agent runs: their abort handles, and the request each was started with (for retry). In memory only. */
export type RunRegistry = {
  controllers: Map<string, AbortController>;
  requests: Map<string, AgentRunRequest>;
  /** Action ids with an approval request in flight. A second click on the same card is ignored. */
  decisions: Set<string>;
};

export type ActionContext = {
  store: SpireStore;
  persistence: Persistence;
  runs: RunRegistry;
};

export const createRunRegistry = (): RunRegistry => ({
  controllers: new Map(),
  requests: new Map(),
  decisions: new Set(),
});

export const abortAllRuns = ({ runs }: ActionContext): void => {
  runs.controllers.forEach((controller) => controller.abort());
  runs.controllers.clear();
  runs.requests.clear();
  runs.decisions.clear();
};
