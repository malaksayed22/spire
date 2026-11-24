import { useMemo } from 'react';

import * as api from '@/api/endpoints';
import type { FleetServer } from '@/contract/api';
import type { StatusTone, TableBlock } from '@/domain/types';
import { DataTable } from '@/features/blocks/DataTable';
import { Forbidden } from '@/features/shell/RouteGate';
import { useRouter } from 'expo-router';
import type { TextTone } from '@/ui/AppText';
import { PageFrame } from './PageFrame';
import { EmptyState, ErrorState, PageSkeleton } from './PageStates';
import { StatRow, StatTile } from './StatTile';
import { useApiResource } from './useApiResource';

const STATUS_TONE: Readonly<Record<string, StatusTone>> = {
  Healthy: 'success',
  'Out of warranty': 'running',
  'End of life': 'danger',
};

const toneFor = (status: string): StatusTone => STATUS_TONE[status] ?? 'neutral';

const TEXT_TONE: Readonly<Record<StatusTone, TextTone>> = {
  neutral: 'default',
  running: 'running',
  success: 'success',
  danger: 'danger',
};

const toTable = (servers: readonly FleetServer[]): TableBlock => ({
  id: 'fleet-table',
  kind: 'table',
  title: `Server fleet · ${servers.length} hosts`,
  columns: [
    { key: 'host', label: 'Host', kind: 'id' },
    { key: 'site', label: 'Site', kind: 'text' },
    { key: 'model', label: 'Model', kind: 'text' },
    { key: 'age', label: 'Age (years)', kind: 'number' },
    { key: 'warranty', label: 'Warranty ends', kind: 'date' },
    { key: 'status', label: 'Status', kind: 'status' },
    { key: 'mac', label: 'MAC address', kind: 'id' },
  ],
  rows: servers.map((server) => ({
    id: server.host,
    cells: {
      host: server.host,
      site: server.site,
      model: server.model,
      age: server.ageYears,
      warranty: server.warrantyEnds,
      status: { label: server.status, tone: toneFor(server.status) },
      mac: server.mac,
    },
  })),
  actions: [],
});

const countByStatus = (servers: readonly FleetServer[]): readonly (readonly [string, number])[] => {
  const counts = new Map<string, number>();
  for (const server of servers) counts.set(server.status, (counts.get(server.status) ?? 0) + 1);
  return [...counts.entries()].sort(([, a], [, b]) => b - a);
};

export const FleetPage = () => {
  const router = useRouter();
  const { state, retry } = useApiResource(api.listFleet);
  const servers = state.status === 'ready' ? state.data : null;
  const table = useMemo(() => (servers ? toTable(servers) : null), [servers]);

  // The server is the authority: a 403 shows the same screen as the client-side gate, with no data.
  if (state.status === 'error' && state.error.status === 403) return <Forbidden />;

  return (
    <PageFrame
      title="Fleet Management"
      description="Every server the IT team runs: where it is, how old it is, and whether its warranty still covers it. Sort any column; ask the agent in the Playground to plan a replacement."
    >
      {state.status === 'loading' ? (
        <>
          <PageSkeleton shape="stats" label="Loading fleet summary" />
          <PageSkeleton shape="table" label="Loading fleet" />
        </>
      ) : null}
      {state.status === 'error' ? <ErrorState error={state.error} what="The fleet" onRetry={retry} /> : null}
      {servers && servers.length === 0 ? (
        <EmptyState
          icon="server"
          title="No servers in the inventory"
          body="The asset database returned no servers. Check that the Internal IT Database source is enabled in the control pane, or ask the agent about the fleet in the Playground."
          action={{ label: 'Go to the Playground', onPress: () => router.push('/') }}
        />
      ) : null}
      {servers && table && servers.length > 0 ? (
        <>
          <StatRow>
            <StatTile label="Servers" value={String(servers.length)} />
            {countByStatus(servers).map(([status, count]) => (
              <StatTile key={status} label={status} value={String(count)} tone={TEXT_TONE[toneFor(status)]} />
            ))}
          </StatRow>
          <DataTable block={table} onAction={() => undefined} />
        </>
      ) : null}
    </PageFrame>
  );
};
