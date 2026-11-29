/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { DisambiguationBlock } from '@/domain/types';

import { approvalBlock, citation, createId, textBlock } from '../blocks';
import { jsonWire } from '../payloads';
import type { Scenario, ScenarioInput } from '../types';

type Account = { handle: string; name: string; department: string; activity: string; sessions: number };

const accounts: readonly Account[] = [
  { handle: 'j.alvarez', name: 'Jordan Alvarez', department: 'Finance', activity: 'Last sign-in 2 days ago', sessions: 2 },
  { handle: 'j.alves', name: 'Jordan Alves', department: 'Marketing', activity: 'Last sign-in today', sessions: 1 },
];

const askWhichAccount = (): DisambiguationBlock => ({
  id: createId('blk'),
  kind: 'disambiguation',
  question: 'Two accounts match "Jordan". Which one should I delete?',
  resolution: { status: 'open' },
  options: accounts.map((account) => ({
    id: account.handle,
    label: `${account.name} (${account.handle})`,
    detail: `${account.department} · ${account.activity}`,
    request: {
      scenarioId: 'delete-account',
      params: { user: account.handle },
      prompt: `Delete the user account ${account.handle}`,
    },
  })),
  freeText: {
    label: 'None of these',
    placeholder: 'Type the account handle or full name',
    request: { scenarioId: 'delete-account', params: {}, prompt: 'Delete the user account (not listed)' },
  },
});

const findAccount = (input: ScenarioInput): Account | undefined => {
  const wanted = (input.params.user ?? input.params.answer ?? '').trim().toLowerCase();
  if (!wanted) return undefined;
  return accounts.find((account) => account.handle === wanted || account.name.toLowerCase() === wanted);
};

export const deleteAccount: Scenario = {
  id: 'delete-account',
  title: 'Account offboarding',
  expects: 'disambiguation',
  wrapSteps: true,

  steps: () => [
    {
      label: 'Querying Identity MCP',
      durationMs: 650,
      source: 'internal-it-db',
      call: {
        tool: 'identity',
        operation: 'directory.users.search',
        ...jsonWire('directory.users.search', { query: 'jordan', fields: ['handle', 'department', 'last_sign_in'] }),
      },
    },
  ],

  respond: (input) => {
    const account = findAccount(input);

    if (!account && input.params.answer) {
      return {
        blocks: [
          textBlock(
            `I could not find an account matching \`${input.params.answer}\`. Nothing was deleted. Check the handle in the directory and ask again.`,
          ),
        ],
        citations: [],
        followUps: [],
      };
    }

    if (!account) {
      return {
        blocks: [textBlock('I found more than one match, and deleting the wrong account cannot be undone.'), askWhichAccount()],
        citations: [
          citation(input, {
            sourceId: 'internal-it-db',
            system: 'Directory',
            title: 'Directory search',
            reference: 'DIR-SEARCH-JORDAN',
            path: 'directory/search?q=jordan',
            claim: 'Two directory accounts match "Jordan".',
          }),
        ],
        followUps: [],
      };
    }

    return {
      blocks: [
        textBlock(`\`${account.handle}\` has \`${account.sessions}\` active sessions. Deleting the account signs them out immediately.`),
        approvalBlock({
          title: `Delete account ${account.handle}`,
          summary: 'This permanently removes the directory account and revokes all access. It cannot be undone.',
          risk: 'destructive',
          facts: [
            { label: 'Account', value: `${account.name} (${account.handle})` },
            { label: 'Department', value: account.department },
            { label: 'Active sessions', value: String(account.sessions) },
            { label: 'Mailbox', value: 'Archived for 90 days' },
          ],
          confirmLabel: 'Delete account',
          call: {
            tool: 'identity',
            operation: 'directory.users.delete',
            ...jsonWire('directory.users.delete', { handle: account.handle, revoke_sessions: true, archive_mailbox_days: 90 }),
          },
        }),
      ],
      citations: [
        citation(input, {
          sourceId: 'internal-it-db',
          system: 'Directory',
          title: `Directory record ${account.handle}`,
          reference: account.handle,
          path: `directory/users/${account.handle}`,
          claim: `${account.handle} has ${account.sessions} active sessions.`,
        }),
      ],
      followUps: [],
    };
  },
};
