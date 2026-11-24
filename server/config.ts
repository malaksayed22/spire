/** Server configuration, read once from the environment. Tests pass their own env object. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export type ServerConfig = {
  port: number;
  /** SQLite file path, or ':memory:'. */
  dbPath: string;
  /** When set, this folder is served as a SPA at `/`. */
  staticDir: string | null;
  /** Multiplier for simulated latency. 0 disables waiting. */
  stepDelayScale: number;
  sourceBaseUrl: string;
  enableDebugRoutes: boolean;
  /** Persona switching is allowed while this is true (SPIRE_DEMO != "0"). */
  demo: boolean;
  version: string;
};

const parseScale = (raw: string | undefined): number => {
  if (raw === undefined || raw === '') return 1;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : 1;
};

const readVersion = (): string => {
  try {
    const raw = readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && 'version' in parsed && typeof parsed.version === 'string') {
      return parsed.version;
    }
  } catch {
    // fall through to the default
  }
  return '0.0.0';
};

export type EnvVars = Readonly<Record<string, string | undefined>>;

export const loadConfig = (env: EnvVars = process.env): ServerConfig => ({
  port: env.PORT === undefined || env.PORT === '' ? 8787 : Number(env.PORT),
  dbPath: env.SPIRE_DB ?? path.resolve(__dirname, 'data', 'spire.db'),
  staticDir: env.SPIRE_STATIC_DIR ? path.resolve(env.SPIRE_STATIC_DIR) : null,
  stepDelayScale: parseScale(env.SPIRE_STEP_DELAY_SCALE),
  sourceBaseUrl: (env.SPIRE_SOURCE_BASE_URL ?? 'https://erp.veridian.example').replace(/\/+$/, ''),
  enableDebugRoutes: env.SPIRE_ENABLE_DEBUG_ROUTES === '1',
  demo: env.SPIRE_DEMO !== '0',
  version: readVersion(),
});
