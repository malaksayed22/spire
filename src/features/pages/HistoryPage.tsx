import { SessionTree } from '@/features/navigation/SessionTree';
import { PageFrame } from './PageFrame';

/** Past conversations, grouped by day and searchable. Opening one returns to the Playground on it. */
export const HistoryPage = () => (
  <PageFrame title="History" description="Everything you have asked the agent, newest first.">
    <SessionTree />
  </PageFrame>
);
