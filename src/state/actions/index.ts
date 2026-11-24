import { createPersistence } from '../persistence';
import type { SpireStore } from '../store';
import { createApprovalActions } from './approvals';
import { createAuthActions } from './auth';
import { createRunRegistry } from './context';
import type { ActionContext } from './context';
import { createConversationActions } from './conversations';
import { createRunActions } from './run';

export type { LoginResult } from './auth';
export type { SubmitInput } from './run';

/** Every operation the UI can ask of the app. Async actions talk to the API and update the store as results arrive. */
export const createSpireActions = (store: SpireStore) => {
  const ctx: ActionContext = { store, persistence: createPersistence(store), runs: createRunRegistry() };
  return {
    ...createAuthActions(ctx),
    ...createConversationActions(ctx),
    ...createRunActions(ctx),
    ...createApprovalActions(ctx),
  };
};

export type SpireActions = ReturnType<typeof createSpireActions>;
