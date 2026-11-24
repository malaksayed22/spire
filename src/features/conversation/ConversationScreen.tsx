import { StyleSheet, View } from 'react-native';

import { titleWithApp, usePageTitle } from '@/features/shell/usePageTitle';
import { useSession } from '@/state/hooks';
import { colors } from '@/theme/tokens';
import { Composer } from './Composer';
import { ConversationHeader } from './ConversationHeader';
import { EmptyConversation } from './EmptyConversation';
import { MessageFeed } from './MessageFeed';

type ConversationScreenProps = {
  /** Null shows a fresh conversation that becomes a session on its first prompt. */
  sessionId: string | null;
};

/** The interaction plane: header, then either the Playground start or the conversation with its command bar. */
export const ConversationScreen = ({ sessionId }: ConversationScreenProps) => {
  const session = useSession(sessionId);
  const showingConversation = session !== undefined && session.messages.length > 0;
  usePageTitle(showingConversation ? session.title : titleWithApp('Playground'));

  if (!session || session.messages.length === 0) {
    return (
      <View style={styles.root}>
        <ConversationHeader title={null} />
        <EmptyConversation />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ConversationHeader title={session.title} />
      <MessageFeed key={session.id} session={session} />
      <Composer sessionId={session.id} session={session} />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
