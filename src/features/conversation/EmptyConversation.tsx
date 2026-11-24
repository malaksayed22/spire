import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useSessionInfo } from '@/state/hooks';
import { layout, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { COMPOSER_PLACEHOLDER } from './Composer';
import { CommandBar } from './CommandBar';
import { SuggestionCard } from './SuggestionCard';
import { useSubmitPrompt } from './useSubmitPrompt';

const greeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';
  return 'Evening';
};

const NARROW_WIDTH = 560;
const NARROW_DISPLAY = { fontSize: 34, lineHeight: 42 } as const;

/**
 * The Playground. A calm, centred start: the greeting, one generous command card, and the persona's suggested
 * prompts as a row of cards beneath it. The suggestions come from the signed-in role, so the box is never blank.
 */
export const EmptyConversation = () => {
  const persona = useSessionInfo();
  const { width } = useWindowDimensions();
  const submit = useSubmitPrompt(null);
  const firstName = persona?.displayName.split(' ')[0] ?? '';
  const seeds = persona?.suggestionSeeds ?? [];

  return (
    <ScrollView contentContainerStyle={[styles.content, width < NARROW_WIDTH && styles.contentNarrow]} keyboardShouldPersistTaps="handled">
      <View style={styles.column}>
        <View style={styles.greeting} accessibilityRole="header">
          <AppText variant="display" style={[styles.greetingText, width < NARROW_WIDTH && NARROW_DISPLAY]}>
            {greeting()}, {firstName}
          </AppText>
        </View>

        <View style={styles.body}>
          <CommandBar
            variant="hero"
            disabled={false}
            placeholder={COMPOSER_PLACEHOLDER}
            onSubmit={({ text, attachments, invoke }) => submit(text, { attachments, invoke })}
          />

          {seeds.length > 0 ? (
            <View style={styles.suggestions}>
              <AppText variant="label" tone="muted">
                Try asking
              </AppText>
              <View style={styles.cards} role="group" aria-label="Suggested prompts">
                {seeds.map((prompt) => (
                  <SuggestionCard key={prompt} prompt={prompt} onPress={submit} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxl * 3,
  },
  contentNarrow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  column: { width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', gap: spacing.xxl + spacing.xl },
  greeting: { alignItems: 'center', justifyContent: 'center' },
  greetingText: { textAlign: 'center' },
  body: { gap: spacing.xl },
  suggestions: { gap: spacing.sm },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
