import type { AppContext } from './context';
import type { UserRecord } from './db';

/** Creates the adapter's demo conversations and workspaces once per account. Adapters without demo data skip it. */
export const ensureDemoData = (app: AppContext, user: UserRecord): void => {
  if (user.demoSeeded) return;
  const { store, adapter } = app;
  app.db.tx(() => {
    const fresh = store.users.byId(user.id);
    if (!fresh || fresh.demoSeeded) return;
    const seed = adapter.demoSeed?.(user.personaId, Date.now(), app.config.sourceBaseUrl);
    if (seed) {
      for (const conversation of seed.conversations) {
        store.conversations.upsert(user.id, conversation, JSON.stringify(conversation));
      }
      const base = Date.now();
      seed.workspaces.forEach((workspace, index) => {
        store.workspaces.insert(user.id, { ...workspace, createdAt: new Date(base + index).toISOString() });
      });
    }
    store.users.markSeeded(user.id);
  });
};
