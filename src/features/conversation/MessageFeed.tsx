import { useEffect, useRef } from 'react';
import type { ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { Session } from '@/domain/types';
import { layout, spacing } from '@/theme/tokens';
import { AssistantTurn } from './AssistantTurn';
import { UserBubble } from './UserBubble';

type MessageFeedProps = { session: Session };

/** The scrolling conversation. It follows new content, but leaves the scroll position alone while a table is explored. */
export const MessageFeed = ({ session }: MessageFeedProps) => {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const followNextResize = useRef(true);

  const lastMessage = session.messages[session.messages.length - 1];
  const progressKey = `${session.messages.length}:${lastMessage?.role === 'assistant' ? `${lastMessage.status}:${lastMessage.blocks.length}` : ''}`;

  useEffect(() => {
    followNextResize.current = true;
  }, [progressKey]);

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={styles.content}
      onContentSizeChange={() => {
        if (!followNextResize.current) return;
        followNextResize.current = false;
        scrollRef.current?.scrollToEnd({ animated: true });
      }}
    >
      <View style={styles.column}>
        {session.messages.map((message) =>
          message.role === 'user' ? (
            <UserBubble key={message.id} message={message} />
          ) : (
            <AssistantTurn key={message.id} message={message} sessionId={session.id} />
          ),
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: spacing.xl, paddingBottom: spacing.xxl },
  column: { width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', gap: spacing.xxl },
});
