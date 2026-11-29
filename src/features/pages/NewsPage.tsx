import { useRouter } from 'expo-router';

import { PageFrame } from './PageFrame';
import { EmptyState } from './PageStates';

/** Company and system news. There is no feed connected yet. */
export const NewsPage = () => {
  const router = useRouter();
  return (
    <PageFrame title="News" description="Updates from your systems and your company.">
      <EmptyState
        icon="file-text"
        title="Nothing new"
        body="No news feed is connected yet. Updates from your systems will appear here."
        action={{ label: 'Open the Playground', onPress: () => router.push('/') }}
      />
    </PageFrame>
  );
};
