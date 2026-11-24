import { createId } from '@/domain/format';
import type { ChartBlock, TableBlock, TableRow } from '@/domain/types';

import { citation, textBlock } from '../blocks';
import { fleet } from '../data/fleet';
import type { Server } from '../data/fleet';
import { jsonWire } from '../payloads';
import type { Scenario } from '../types';

const toRow = (server: Server): TableRow => ({
  id: server.host,
  cells: {
    host: server.host,
    site: server.site,
    model: server.model,
    age: server.ageYears,
    warranty: server.warrantyEnds,
    status: { label: server.status, tone: server.tone },
  },
});

const countByStatus = (status: Server['status']): number => fleet.filter((server) => server.status === status).length;

export const fleetStatus: Scenario = {
  id: 'fleet-status',
  title: 'Server fleet status',
  expects: 'table',

  steps: () => [
    {
      label: 'Querying Asset Mgmt MCP',
      durationMs: 800,
      call: {
        tool: 'asset-mgmt',
        operation: 'assets.list_servers',
        ...jsonWire('assets.list_servers', { category: 'server', include: ['model', 'site', 'age', 'warranty'] }),
      },
    },
    { label: 'Scoring hardware health', durationMs: 550, call: null },
  ],

  respond: () => {
    const endOfLife = countByStatus('End of life');
    const outOfWarranty = countByStatus('Out of warranty');

    const table: TableBlock = {
      id: createId('blk'),
      kind: 'table',
      title: `Server fleet · ${fleet.length} hosts`,
      columns: [
        { key: 'host', label: 'Host', kind: 'id' },
        { key: 'site', label: 'Site', kind: 'text' },
        { key: 'model', label: 'Model', kind: 'text' },
        { key: 'age', label: 'Age (yrs)', kind: 'number' },
        { key: 'warranty', label: 'Warranty ends', kind: 'date' },
        { key: 'status', label: 'Status', kind: 'status' },
      ],
      rows: fleet.map(toRow),
      actions: [
        {
          id: createId('act'),
          label: 'Replace a server',
          request: { scenarioId: 'replace-server', params: {}, prompt: 'Replace the server' },
        },
      ],
    };

    const chart: ChartBlock = {
      id: createId('blk'),
      kind: 'chart',
      title: 'Hosts by health',
      unit: 'hosts',
      bars: [
        { label: 'Healthy', value: countByStatus('Healthy'), tone: 'success' },
        { label: 'Out of warranty', value: outOfWarranty, tone: 'running' },
        { label: 'End of life', value: endOfLife, tone: 'danger' },
      ],
    };

    return {
      blocks: [
        textBlock(
          `Your estate has \`${fleet.length}\` servers. \`${endOfLife}\` are at end of life and \`${outOfWarranty}\` are out of warranty. Sort by age to see the oldest first.`,
        ),
        chart,
        table,
      ],
      citations: [citation('Server inventory export', 'ASSET-SRV-ALL', 'Asset DB', 'assets/inventory/servers')],
      followUps: ['Replace the server', 'Show our MacBook Pro inventory'],
    };
  },
};
