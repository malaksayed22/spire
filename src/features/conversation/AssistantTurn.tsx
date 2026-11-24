import { StyleSheet, View } from 'react-native';

import type { AssistantMessage } from '@/domain/types';
import { BlockView } from '@/features/blocks/BlockView';
import { ResponseSkeleton } from '@/features/blocks/ResponseSkeleton';
import { colors, radius, spacing, visualClasses } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';

type AssistantTurnProps = {
  message: AssistantMessage;
  sessionId: string;
};

const AVATAR_SIZE = 32;
const WORKING_LABEL = 'Working';

/**
 * Machine generation: left-aligned, an "AI" badge, the live step of the run while it is pending, then each
 * structured block the agent returned. The step line is a polite live region that is always mounted, so
 * each new step is announced; it reads the same whether or not the control pane is open.
 */
export const AssistantTurn = ({ message, sessionId }: AssistantTurnProps) => {
  const running = message.status === 'running';
  const activeStep = message.steps.find((step) => step.status === 'running');
  const waiting = message.blocks.length === 0 && running;

  return (
    <View style={styles.row}>
      <View style={styles.avatar} accessible={false}>
        <AppText variant="label">AI</AppText>
      </View>
      <View style={styles.content}>
        <View role="status" aria-live="polite" style={running ? styles.status : undefined}>
          {running ? (
            <View style={styles.step}>
              <View style={styles.stepDot} />
              <AppText variant="monoSmall" tone="running">
                {`${activeStep?.label ?? WORKING_LABEL}…`}
              </AppText>
            </View>
          ) : null}
        </View>
        {waiting ? (
          <ResponseSkeleton expects={message.expects} />
        ) : (
          message.blocks.map((block) => (
            <BlockView key={block.id} block={block} sessionId={sessionId} messageId={message.id} />
          ))
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: visualClasses.machineGeneration.borderColor,
    backgroundColor: colors.raised,
  },
  content: { flex: 1, minWidth: 0, gap: spacing.lg },
  // The system-state class: terminal surface, mono type, amber while running.
  status: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: visualClasses.systemState.borderColor,
    backgroundColor: visualClasses.systemState.background,
  },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.running },
});
