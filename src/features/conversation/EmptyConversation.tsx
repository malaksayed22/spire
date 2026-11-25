import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useSessionInfo } from '@/state/hooks';
import { spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Composer } from './Composer';

const greeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';
  return 'Evening';
};

const NARROW_WIDTH = 560;
const NARROW_DISPLAY = { fontSize: 28, lineHeight: 36 } as const;

/**
 * The Playground before the first prompt. The greeting sits in the open space, and the same persistent command bar
 * as in a conversation is pinned to the bottom of the plane, at the full width of the centre column, with the
 * persona's suggested prompts as chips just above it. The bar never moves when the first message is sent.
 */
export const EmptyConversation = () => {
  const persona = useSessionInfo();
  const { width } = useWindowDimensions();
  const firstName = persona?.displayName.split(' ')[0] ?? '';

  return (
    <>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View accessibilityRole="header">
          <AppText variant="display" style={[styles.greetingText, width < NARROW_WIDTH && NARROW_DISPLAY]}>
            {greeting()}, {firstName}
          </AppText>
        </View>
      </ScrollView>
      <Composer sessionId={null} session={undefined} />
    </>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  greetingText: { textAlign: 'center' },
});
