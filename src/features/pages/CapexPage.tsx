import { useRouter } from 'expo-router';

import * as api from '@/api/endpoints';
import type { CapexRequest } from '@/contract/api';
import { formatMoney } from '@/domain/format';
import { Forbidden } from '@/features/shell/RouteGate';
import { useSpireActions } from '@/state/SpireProvider';
import { AppText } from '@/ui/AppText';
import { Badge } from '@/ui/Badge';
import type { BadgeTone } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { PageFrame } from './PageFrame';
import { PageTable } from './PageTable';
import type { PageTableColumn } from './PageTable';
import { EmptyState, ErrorState, PageSkeleton } from './PageStates';
import { StatRow, StatTile } from './StatTile';
import { TimeLabel } from './TimeLabel';
import { useApiResource } from './useApiResource';

const STATUS_BADGE = {
  pending: { label: 'Pending', tone: 'running' },
  approved: { label: 'Approved', tone: 'success' },
  declined: { label: 'Declined', tone: 'neutral' },
} as const satisfies Record<CapexRequest['status'], { label: string; tone: BadgeTone }>;

export const CapexPage = () => {
  const router = useRouter();
  const { sendRequest } = useSpireActions();
  const { state, retry } = useApiResource(api.listCapex);

  // Review hands the request to the agent as a forced `approve-capex` run: the approval card, with its confirmation gate, is the decision.
  const review = (request: CapexRequest) => {
    const sessionId = sendRequest(null, {
      scenarioId: 'approve-capex',
      params: { request: request.id },
      prompt: `Review and approve ${request.id}: ${request.title}`,
    });
    if (sessionId) router.push(`/session/${sessionId}`);
  };

  if (state.status === 'error' && state.error.status === 403) return <Forbidden />;

  const columns: readonly PageTableColumn<CapexRequest>[] = [
    {
      key: 'id',
      header: 'Request',
      width: 130,
      render: (request) => (
        <AppText variant="monoSmall" selectable>
          {request.id}
        </AppText>
      ),
    },
    {
      key: 'title',
      header: 'For',
      width: 270,
      render: (request) => (
        <>
          <AppText numberOfLines={2}>{request.title}</AppText>
          <AppText variant="caption" tone="muted">
            {request.requester}
          </AppText>
          <TimeLabel iso={request.submittedAt} prefix="Submitted" />
        </>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      width: 120,
      align: 'end',
      render: (request) => <AppText variant="mono">{formatMoney(request.amount, request.currency)}</AppText>,
    },
    {
      key: 'status',
      header: 'Status',
      width: 120,
      render: (request) => <Badge label={STATUS_BADGE[request.status].label} tone={STATUS_BADGE[request.status].tone} />,
    },
    {
      key: 'review',
      header: 'Decision',
      width: 120,
      render: (request) =>
        request.status === 'pending' ? (
          <Button label="Review" icon="check-circle" variant="primary" onPress={() => review(request)} />
        ) : (
          <AppText variant="caption" tone="muted">
            Decided
          </AppText>
        ),
    },
  ];

  const requests = state.status === 'ready' ? state.data : null;
  const pending = requests?.filter((request) => request.status === 'pending') ?? [];
  const pendingTotal = pending.reduce((sum, request) => sum + request.amount, 0);

  return (
    <PageFrame
      title="CapEx Approvals"
      description="Capital expenditure requests and their status. Review a pending request to ask the agent to approve it: the decision is made on the approval card in the conversation, behind the confirmation gate."
    >
      {state.status === 'loading' ? (
        <>
          <PageSkeleton shape="stats" label="Loading CapEx summary" />
          <PageSkeleton shape="table" label="Loading CapEx requests" />
        </>
      ) : null}
      {state.status === 'error' ? <ErrorState error={state.error} what="CapEx requests" onRetry={retry} /> : null}
      {requests && requests.length === 0 ? (
        <EmptyState
          icon="dollar-sign"
          title="No CapEx requests"
          body="Nothing has been submitted for approval. New requests appear here as soon as they are filed. You can also ask the agent what is pending."
          action={{ label: 'Go to the Playground', onPress: () => router.push('/') }}
        />
      ) : null}
      {requests && requests.length > 0 ? (
        <>
          <StatRow>
            <StatTile label="Pending requests" value={String(pending.length)} tone={pending.length > 0 ? 'running' : 'default'} />
            <StatTile label="Pending value" value={formatMoney(pendingTotal, 'USD')} />
            <StatTile label="Decided" value={String(requests.filter((request) => request.status !== 'pending').length)} />
          </StatRow>
          <PageTable label="CapEx requests" columns={columns} rows={requests} rowKey={(request) => request.id} />
        </>
      ) : null}
    </PageFrame>
  );
};
