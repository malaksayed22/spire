/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { citation, textBlock } from '../blocks';
import { jsonWire } from '../payloads';
import type { Scenario } from '../types';

export const policyQuestion: Scenario = {
  id: 'policy-question',
  title: 'Laptop refresh policy',
  expects: 'text',
  wrapSteps: true,

  steps: () => [
    {
      label: 'Querying Policy Search MCP',
      durationMs: 800,
      source: 'policy-library',
      call: {
        tool: 'policy-rag',
        operation: 'policy.search',
        ...jsonWire('policy.search', { query: 'laptop refresh cycle and exceptions', top_k: 3 }),
      },
    },
    { label: 'Grounding answer in sources', durationMs: 450, source: null, call: null },
  ],

  respond: (input) => ({
    blocks: [
      textBlock(
        'Company laptops are refreshed on a `36-month` cycle. A device can be replaced early if it fails a hardware diagnostic or can no longer run a supported OS version.',
      ),
      textBlock(
        'Any single device above `$3,500` needs CFO sign-off, whatever its age. Refresh orders are batched quarterly through the Global Procurement Portal.',
      ),
    ],
    citations: [
      citation(input, {
        sourceId: 'policy-library',
        title: 'IT Asset Lifecycle Policy, section 4.2',
        reference: 'POL-IT-014',
        path: 'policies/POL-IT-014',
        claim: 'Company laptops are refreshed every 36 months; early replacement needs a failed diagnostic or unsupported OS.',
      }),
      citation(input, {
        sourceId: 'policy-library',
        title: 'Procurement Authority Matrix, section 2.1',
        reference: 'POL-FIN-007',
        path: 'policies/POL-FIN-007',
        claim: 'Any single device above $3,500 needs CFO sign-off.',
      }),
      citation(input, {
        sourceId: 'policy-library',
        title: 'Hardware Refresh Schedule FY26',
        reference: 'DOC-8841',
        path: 'documents/DOC-8841',
        claim: 'Refresh orders are batched quarterly.',
      }),
    ],
    followUps: ['Show our MacBook Pro inventory', 'Show CapEx requests awaiting approval'],
  }),
};
