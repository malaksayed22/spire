import type { AgentAdapter } from './adapters/AgentAdapter';
import type { FailureLimiter } from './auth';
import type { ServerConfig } from './config';
import type { Db, Store } from './db';

/** Everything a route handler may use. One per running server. */
export type AppContext = {
  config: ServerConfig;
  db: Db;
  store: Store;
  adapter: AgentAdapter;
  /** 5 failed destructive-confirmation passwords per minute per user. */
  passwordLimiter: FailureLimiter;
  /** Failed logins per minute per persona. */
  loginLimiter: FailureLimiter;
};
