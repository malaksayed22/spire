import { useRouter } from 'expo-router';

import { PageFrame } from './PageFrame';
import { EmptyState } from './PageStates';

/** Tasks the agent is working on for you. None exist yet: tasks arrive when the agent can run work in the background. */
export const TasksPage = () => {
  const router = useRouter();
  return (
    <PageFrame title="Tasks" description="Work the agent is doing for you in the background.">
      <EmptyState
        icon="clipboard"
        title="No tasks yet"
        body="Ask the agent for something in the Playground. Longer jobs will show up here while they run."
        action={{ label: 'Open the Playground', onPress: () => router.push('/') }}
      />
    </PageFrame>
  );
};
