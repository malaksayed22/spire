import { Link, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { ConversationScreen } from '@/features/conversation/ConversationScreen';
import { titleWithApp, usePageTitle } from '@/features/shell/usePageTitle';
import { useAuthStatus, useConversationLoad, useSession } from '@/state/hooks';
import { useSpireActions, useSpireSelector } from '@/state/SpireProvider';
import { colors, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Skeleton } from '@/ui/Skeleton';

const ConversationNotFound = () => {
  usePageTitle(titleWithApp('Conversation not found'));
  return (
    <View style={styles.center}>
      <Icon name="search" size={28} />
      <AppText variant="title" accessibilityRole="header">
        Conversation not found
      </AppText>
      <AppText tone="muted" style={styles.text}>
        This conversation does not exist, or it belongs to another account. It may have been deleted. Start a new one from
        the Playground.
      </AppText>
      <Link href="/" accessibilityRole="link" style={styles.link}>
        <AppText variant="label">Back to the Playground</AppText>
      </Link>
    </View>
  );
};

type LoadFailureProps = { onRetry: () => void };

const ConversationLoadFailure = ({ onRetry }: LoadFailureProps) => {
  usePageTitle(titleWithApp('Conversation'));
  return (
    <View style={styles.center}>
      <AppText variant="title" accessibilityRole="header">
        This conversation could not be loaded
      </AppText>
      <AppText tone="muted" style={styles.text}>
        Check your connection and try again.
      </AppText>
      <Button label="Try again" onPress={onRetry} />
    </View>
  );
};

const ConversationLoading = () => {
  usePageTitle(titleWithApp('Conversation'));
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel="Loading conversation">
      <Skeleton width="60%" height={16} />
      <Skeleton width="40%" />
    </View>
  );
};

const SessionRoute = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const authenticated = useAuthStatus() === 'authenticated';
  const session = useSession(id);
  const load = useConversationLoad(id);
  const { openConversation, retryOpenConversation } = useSpireActions();
  const listed = useSpireSelector((state) => state.sessionsLoaded);

  // Summaries open lazily, and an id the list does not know is asked of the server once before it counts as missing.
  useEffect(() => {
    if (authenticated && id && listed) void openConversation(id);
  }, [authenticated, id, listed, openConversation]);

  if (!authenticated) return null;

  if (load === 'missing') return <ConversationNotFound />;
  if (load === 'error') return <ConversationLoadFailure onRetry={() => void retryOpenConversation(id)} />;
  if (!session || load !== 'loaded') return <ConversationLoading />;

  return <ConversationScreen key={session.id} sessionId={session.id} />;
};

export default SessionRoute;

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl, backgroundColor: colors.background },
  text: { textAlign: 'center', maxWidth: 420 },
  link: { minHeight: 44, justifyContent: 'center' },
});
