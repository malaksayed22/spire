import { StyleSheet, View } from 'react-native';

import { useRunLog } from '@/state/hooks';
import { spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { CodeBlock } from '@/ui/CodeBlock';

type RawEventsViewProps = {
  /** The answer whose stream is shown. Undefined before the first prompt. */
  messageId: string | undefined;
};

/** The events exactly as the server streamed them for one run, one JSON object per line. */
export const RawEventsView = ({ messageId }: RawEventsViewProps) => {
  const events = useRunLog(messageId ?? '');
  const code = events.map((event) => JSON.stringify(event)).join('\n');

  return (
    <View style={styles.root}>
      <AppText variant="heading" accessibilityRole="header">
        Raw stream events
      </AppText>
      {events.length === 0 ? (
        <AppText variant="caption" tone="muted">
          {messageId === undefined
            ? 'No run yet. Send a prompt and its raw stream events will appear here.'
            : 'No stream events are kept for this answer. Events are held in memory while the app is open, so an answer restored from history or after a reload has none.'}
        </AppText>
      ) : (
        <>
          <AppText variant="monoSmall" tone="muted" aria-live="polite">
            {events.length} {events.length === 1 ? 'event' : 'events'}
          </AppText>
          <CodeBlock code={code} language="json" label="Raw stream events of the current run" />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.md },
});
