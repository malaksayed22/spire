import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import * as api from '@/api/endpoints';
import type { DecisionItem } from '@/contract/api';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Badge } from '@/ui/Badge';
import type { BadgeTone } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { PageFrame } from './PageFrame';
import { EmptyState, ErrorState, PageSkeleton } from './PageStates';
import { SubHeading } from './SubHeading';
import { TimeLabel } from './TimeLabel';
import { useApiResource } from './useApiResource';

const RISK_TONE = {
  standard: 'neutral',
  financial: 'running',
  destructive: 'danger',
} as const satisfies Record<DecisionItem['risk'], BadgeTone>;

const STATUS_BADGE = {
  pending: { label: 'Pending', tone: 'running' },
  executed: { label: 'Approved and executed', tone: 'success' },
  declined: { label: 'Declined', tone: 'neutral' },
} as const satisfies Record<DecisionItem['status'], { label: string; tone: BadgeTone }>;

type DecisionRowProps = { decision: DecisionItem; onOpen: (decision: DecisionItem) => void };

const DecisionRow = ({ decision, onOpen }: DecisionRowProps) => (
  <View style={styles.row} accessibilityLabel={`Decision: ${decision.title}`}>
    <View style={styles.rowMain}>
      <AppText variant="heading" numberOfLines={2}>
        {decision.title}
      </AppText>
      <AppText variant="caption" tone="muted" numberOfLines={1}>
        {`In conversation: ${decision.conversationTitle}`}
      </AppText>
      <View style={styles.times}>
        <TimeLabel iso={decision.createdAt} prefix="Requested" />
        {decision.decidedAt ? <TimeLabel iso={decision.decidedAt} prefix="Decided" /> : null}
      </View>
    </View>
    <View style={styles.badges}>
      <Badge label={`Risk: ${decision.risk}`} tone={RISK_TONE[decision.risk]} />
      <Badge label={STATUS_BADGE[decision.status].label} tone={STATUS_BADGE[decision.status].tone} />
    </View>
    <Button label="Open conversation" icon="message-square" onPress={() => onOpen(decision)} />
  </View>
);

type SectionProps = {
  title: string;
  empty: string;
  decisions: readonly DecisionItem[];
  onOpen: (decision: DecisionItem) => void;
};

const DecisionSection = ({ title, empty, decisions, onOpen }: SectionProps) => (
  <View style={styles.section}>
    <View style={styles.sectionHead}>
      <SubHeading>{title}</SubHeading>
      <AppText variant="monoSmall" tone="muted">
        {decisions.length}
      </AppText>
    </View>
    {decisions.length === 0 ? (
      <AppText tone="muted" style={styles.sectionEmpty}>
        {empty}
      </AppText>
    ) : (
      <View style={styles.list}>
        {decisions.map((decision) => (
          <DecisionRow key={decision.id} decision={decision} onOpen={onOpen} />
        ))}
      </View>
    )}
  </View>
);

export const DecisionsPage = () => {
  const router = useRouter();
  const { state, retry } = useApiResource(api.listDecisions);
  const open = (decision: DecisionItem) => router.push(`/session/${decision.conversationId}`);

  return (
    <PageFrame
      title="Decisions"
      description="Every action the agent asked a human to approve. Decisions are made in the conversation, where the confirmation gate shows exactly what will change. Open the conversation to approve or decline."
    >
      {state.status === 'loading' ? <PageSkeleton shape="rows" label="Loading decisions" /> : null}
      {state.status === 'error' ? <ErrorState error={state.error} what="Decisions" onRetry={retry} /> : null}
      {state.status === 'ready' && state.data.length === 0 ? (
        <EmptyState
          icon="check-square"
          title="No decisions yet"
          body="When the agent proposes a change that needs a human, such as approving a CapEx request or replacing a server, it appears here. Start a conversation to try it."
          action={{ label: 'Go to the Playground', onPress: () => router.push('/') }}
        />
      ) : null}
      {state.status === 'ready' && state.data.length > 0 ? (
        <>
          <DecisionSection
            title="Pending"
            empty="Nothing is waiting for you."
            decisions={state.data.filter((decision) => decision.status === 'pending')}
            onOpen={open}
          />
          <DecisionSection
            title="Decided"
            empty="No decisions have been made yet."
            decisions={state.data.filter((decision) => decision.status !== 'pending')}
            onOpen={open}
          />
        </>
      ) : null}
    </PageFrame>
  );
};

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  sectionEmpty: { paddingVertical: spacing.sm },
  list: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowMain: { flexGrow: 1, flexShrink: 1, flexBasis: 280, gap: spacing.xs },
  times: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg },
  badges: { gap: spacing.xs },
});
