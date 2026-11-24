/** Registers the block kinds that ship with the app. Imported once, for its side effect, by the root layout. */
import { StyleSheet, View } from 'react-native';

import type {
  ApprovalBlock,
  ChartBlock,
  DisambiguationBlock,
  FailureBlock,
  TableBlock,
  TextBlock,
} from '@/domain/types';
import { useApprovalNotice } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, radius, spacing } from '@/theme/tokens';
import { ApprovalCard } from './ApprovalCard';
import { BarChart } from './BarChart';
import { DataTable } from './DataTable';
import { DisambiguationCard } from './DisambiguationCard';
import { FailureCard } from './FailureCard';
import { FormBlockView } from './FormBlockView';
import { PurchaseOrderCard } from './PurchaseOrderCard';
import { registerBlock } from './registry';
import type { BlockComponentProps } from './registry';
import { RichText } from './RichText';
import {
  approvalBlockSchema,
  chartBlockSchema,
  disambiguationBlockSchema,
  failureBlockSchema,
  formBlockSchema,
  purchaseOrderBlockSchema,
  tableBlockSchema,
  textBlockSchema,
} from './schemas';

const TextBlockView = ({ block, messageId }: BlockComponentProps<TextBlock>) => (
  <View style={styles.prose}>
    <RichText text={block.text} messageId={messageId} />
  </View>
);

const TableBlockView = ({ block, sessionId, messageId }: BlockComponentProps<TableBlock>) => {
  const { sendRequest } = useSpireActions();
  return (
    <DataTable
      block={block}
      messageId={messageId}
      onAction={(actionId) => {
        const action = block.actions.find((candidate) => candidate.id === actionId);
        if (action) sendRequest(sessionId, action.request);
      }}
    />
  );
};

const ChartBlockView = ({ block, messageId }: BlockComponentProps<ChartBlock>) => <BarChart block={block} messageId={messageId} />;

const DisambiguationBlockView = ({ block, sessionId, messageId }: BlockComponentProps<DisambiguationBlock>) => {
  const { chooseOption, submitFreeText } = useSpireActions();
  return (
    <DisambiguationCard
      block={block}
      onChoose={(optionId) => chooseOption(sessionId, messageId, block.id, optionId)}
      onSubmitText={(text) => submitFreeText(sessionId, messageId, block.id, text)}
    />
  );
};

const ApprovalBlockView = ({ block, sessionId, messageId }: BlockComponentProps<ApprovalBlock>) => {
  const { decideApproval, setMode } = useSpireActions();
  const notice = useApprovalNotice(block.id);
  return (
    <ApprovalCard
      block={block}
      messageId={messageId}
      notice={notice}
      onDecide={(decision, password) => decideApproval(sessionId, messageId, block.id, decision, password)}
      onSwitchToExecuting={() => setMode('executing')}
    />
  );
};

const FailureBlockView = ({ block, sessionId, messageId }: BlockComponentProps<FailureBlock>) => {
  const { retryRun } = useSpireActions();
  return <FailureCard block={block} onRetry={() => retryRun(sessionId, messageId, block.retry)} />;
};

registerBlock('text', { component: TextBlockView, schema: textBlockSchema });
registerBlock('table', { component: TableBlockView, schema: tableBlockSchema });
registerBlock('chart', { component: ChartBlockView, schema: chartBlockSchema });
registerBlock('disambiguation', { component: DisambiguationBlockView, schema: disambiguationBlockSchema });
registerBlock('approval', { component: ApprovalBlockView, schema: approvalBlockSchema });
registerBlock('failure', { component: FailureBlockView, schema: failureBlockSchema });
registerBlock('purchase_order', { component: PurchaseOrderCard, schema: purchaseOrderBlockSchema });
registerBlock('form', { component: FormBlockView, schema: formBlockSchema });

const styles = StyleSheet.create({
  prose: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
});
