/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { AgentAdapter } from '../AgentAdapter';
import { commands } from './commands';
import { listCapex } from './data/finance';
import { listFleet } from './data/fleet';
import { runMock } from './run';
import { buildDemoSeed } from './seed';
import { sleepScaled } from '../../sleep';

/** The simulated agent. Every output it produces is hardcoded demo data keyed to demo prompts. */
export const createMockAdapter = (): AgentAdapter => ({
  name: 'mock',
  data: { listFleet, listCapex },
  commands: () => commands,
  run: runMock,
  commit: async (_mutation, ctx) => {
    // The simulated ERP accepts every write after a short delay. A real adapter calls the MCP tool here.
    await sleepScaled(900, ctx.delayScale);
  },
  demoSeed: buildDemoSeed,
});
