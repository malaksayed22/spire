/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { textBlock } from '../blocks';
import type { Scenario } from '../types';

export const fallback: Scenario = {
  id: 'fallback',
  title: 'New conversation',
  expects: 'text',
  wrapSteps: true,
  steps: () => [],
  respond: () => ({
    blocks: [
      textBlock(
        'I could not match that to a tool yet. I can search finance, HR, asset and policy systems, and I always ask before changing anything.',
      ),
      textBlock('Try one of the suggestions below, or type `/` to browse everything I can run.'),
    ],
    citations: [],
    followUps: [],
  }),
};
