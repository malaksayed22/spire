import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Session } from '@/domain/types';
import { useSessionInfo } from '@/state/hooks';
import { findLatestAssistant, hasPendingApproval } from '@/state/selectors';
import { colors, spacing } from '@/theme/tokens';
import { useTouchTargets } from '@/theme/useLayoutMode';
import { Chip } from '@/ui/Chip';
import { CommandBar } from './CommandBar';
import { useSubmitPrompt } from './useSubmitPrompt';

type ComposerProps = {
  sessionId: string | null;
  session: Session | undefined;
};

export const COMPOSER_PLACEHOLDER = 'Ask me anything...';
const BLOCKED_PLACEHOLDER = 'Decide above to continue';
const BLOCKED_REASON = 'Decide on the approval above first';
const SEED_LIMIT = 3;
const NARROW_CHIP_WIDTH = 280;

type SuggestionRowProps = { narrow: boolean; children: ReactNode };

/** The chips wrap onto as many lines as they need; on a phone they sit in one swipeable line to spare height. */
const SuggestionRow = ({ narrow, children }: SuggestionRowProps) =>
  narrow ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.chipsScroll}
      contentContainerStyle={styles.chipsRow}
      role="group"
      aria-label="Suggested prompts"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={styles.chipsWrap} role="group" aria-label="Suggested prompts">
      {children}
    </View>
  );

/**
 * Pinned to the bottom of the interaction plane, across the full width of the centre column:
 * suggested next prompts above the persistent command bar. The message feed above it keeps a readable width;
 * the bar does not.
 */
export const Composer = ({ sessionId, session }: ComposerProps) => {
  const insets = useSafeAreaInsets();
  const info = useSessionInfo();
  const submit = useSubmitPrompt(sessionId);

  const blocked = hasPendingApproval(session);
  const latest = findLatestAssistant(session);
  const running = latest?.status === 'running';
  // After an answer: its follow-ups. Before one (or when it has none): the persona's own suggestions.
  const suggestions =
    latest !== undefined && latest.followUps.length > 0 ? latest.followUps : (info?.suggestionSeeds ?? []).slice(0, SEED_LIMIT);
  const narrow = useTouchTargets();
  const gutter = narrow ? spacing.lg : spacing.xl;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View
        style={[
          styles.root,
          { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, spacing.lg) },
        ]}
      >
        {suggestions.length > 0 ? (
          <SuggestionRow narrow={narrow}>
            {suggestions.map((suggestion) => (
              <Chip
                key={suggestion}
                label={suggestion}
                maxLines={narrow ? 1 : 2}
                maxWidth={narrow ? NARROW_CHIP_WIDTH : undefined}
                disabled={blocked || running}
                onPress={() => submit(suggestion)}
              />
            ))}
          </SuggestionRow>
        ) : null}
        <CommandBar
          variant="docked"
          disabled={blocked}
          disabledReason={BLOCKED_REASON}
          placeholder={blocked ? BLOCKED_PLACEHOLDER : COMPOSER_PLACEHOLDER}
          onSubmit={({ text, attachments, invoke }) => submit(text, { attachments, invoke })}
        />
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    width: '100%',
    gap: spacing.md,
    paddingTop: spacing.md,
    backgroundColor: colors.background,
  },
  chipsScroll: { flexGrow: 0 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chipsRow: { flexDirection: 'row', gap: spacing.sm, paddingRight: spacing.lg },
});
