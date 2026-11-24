import { citation, textBlock } from '../blocks';
import { jsonWire } from '../payloads';
import type { Scenario } from '../types';

export const policyQuestion: Scenario = {
  id: 'policy-question',
  title: 'Laptop refresh policy',
  expects: 'text',

  steps: () => [
    {
      label: 'Querying Policy Search MCP',
      durationMs: 800,
      call: {
        tool: 'policy-rag',
        operation: 'policy.search',
        ...jsonWire('policy.search', { query: 'laptop refresh cycle and exceptions', top_k: 3 }),
      },
    },
    { label: 'Grounding answer in sources', durationMs: 450, call: null },
  ],

  respond: () => ({
    blocks: [
      textBlock(
        'Company laptops are refreshed on a `36-month` cycle. A device can be replaced early if it fails a hardware diagnostic or can no longer run a supported OS version.',
      ),
      textBlock(
        'Any single device above `$3,500` needs CFO sign-off, whatever its age. Refresh orders are batched quarterly through the Global Procurement Portal.',
      ),
    ],
    citations: [
      citation('IT Asset Lifecycle Policy, section 4.2', 'POL-IT-014', 'Policy Library', 'policies/POL-IT-014'),
      citation('Procurement Authority Matrix, section 2.1', 'POL-FIN-007', 'Policy Library', 'policies/POL-FIN-007'),
      citation('Hardware Refresh Schedule FY26', 'DOC-8841', 'Policy Library', 'documents/DOC-8841'),
    ],
    followUps: ['Show our MacBook Pro inventory', 'Show CapEx requests awaiting approval'],
  }),
};
