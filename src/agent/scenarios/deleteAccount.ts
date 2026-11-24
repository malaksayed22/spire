import { createId } from '@/domain/format';
import type { DisambiguationBlock } from '@/domain/types';

import { approvalBlock, citation, textBlock } from '../blocks';
import { jsonWire } from '../payloads';
import type { Scenario } from '../types';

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
});

export const deleteAccount: Scenario = {
  id: 'delete-account',
  title: 'Account offboarding',
  expects: 'disambiguation',

  steps: () => [
    {
      label: 'Querying Identity MCP',
      durationMs: 650,
      call: {
        tool: 'identity',
        operation: 'directory.users.search',
        ...jsonWire('directory.users.search', { query: 'jordan', fields: ['handle', 'department', 'last_sign_in'] }),
      },
    },
  ],

  respond: (params) => {
    const account = accounts.find((candidate) => candidate.handle === params.user);

    if (!account) {
      return {
        blocks: [textBlock('I found more than one match, and deleting the wrong account cannot be undone.'), askWhichAccount()],
        citations: [citation('Directory search', 'DIR-SEARCH-JORDAN', 'Directory', 'directory/search?q=jordan')],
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
      citations: [citation(`Directory record ${account.handle}`, account.handle, 'Directory', `directory/users/${account.handle}`)],
      followUps: [],
    };
  },
};
