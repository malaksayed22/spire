/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { DisambiguationBlock, TableBlock } from '@/domain/types';

import { citation, createId, textBlock } from '../blocks';
import { devicesForAsset, findDevice } from '../data/assets';
import type { AssetDevice } from '../data/assets';
import { jsonWire } from '../payloads';
import { ASSET_ID_PATTERN } from '../resolveRequest';
import type { Scenario, ScenarioInput } from '../types';

const findAssetId = (input: ScenarioInput): string | null => {
  if (input.params.assetId) return input.params.assetId.toUpperCase();
  const fromPrompt = ASSET_ID_PATTERN.exec(input.prompt)?.[0];
  return fromPrompt ? fromPrompt.toUpperCase() : null;
};

const describe = (device: AssetDevice): string => `${device.device} (${device.serial})`;

const askWhichDevice = (assetId: string, first: AssetDevice, second: AssetDevice): DisambiguationBlock => ({
  id: createId('blk'),
  kind: 'disambiguation',
  question: `The asset ID provided matches two devices. Did you mean ${describe(first)} or ${describe(second)}?`,
  resolution: { status: 'open' },
  options: [first, second].map((device) => ({
    id: device.key,
    label: describe(device),
    detail: `${device.assignee} · ${device.location} · ${device.status}`,
    request: {
      scenarioId: 'asset-lookup',
      params: { assetId, device: device.key },
      prompt: `Show details for ${describe(device)}`,
    },
  })),
  freeText: {
    label: 'Neither of these',
    placeholder: 'Describe the device or enter its serial number',
    request: { scenarioId: 'asset-lookup', params: { assetId }, prompt: `Look up asset ${assetId}` },
  },
});

export const assetLookup: Scenario = {
  id: 'asset-lookup',
  title: 'Asset lookup',
  expects: 'disambiguation',
  wrapSteps: true,

  steps: (input) => {
    const assetId = findAssetId(input);
    return [
      {
        label: 'Querying Asset Mgmt MCP',
        durationMs: 650,
        source: 'internal-it-db',
        call: {
          tool: 'asset-mgmt',
          operation: 'assets.lookup',
          ...jsonWire('assets.lookup', { asset_id: assetId, device: input.params.device ?? null }),
        },
      },
      { label: 'Matching devices', durationMs: 400, source: null, call: null },
    ];
  },

  respond: (input) => {
    const assetId = findAssetId(input);
    if (!assetId) {
      return {
        blocks: [textBlock('Which asset do you mean? Give me an asset id such as `AST-1042`.')],
        citations: [],
        followUps: ['Look up asset AST-1042'],
      };
    }

    if (input.params.answer) {
      return {
        blocks: [
          textBlock(
            `I could not match \`${input.params.answer}\` to a device registered under \`${assetId}\`. Nothing was changed. Try the serial number printed on the device.`,
          ),
        ],
        citations: [],
        followUps: [],
      };
    }

    const [first, second] = devicesForAsset(assetId);
    const chosen = input.params.device ? findDevice(assetId, input.params.device) : undefined;

    if (!chosen) {
      return {
        blocks: [textBlock(`\`${assetId}\` is registered twice, so I will not guess which device you mean.`), askWhichDevice(assetId, first, second)],
        citations: [
          citation(input, {
            sourceId: 'internal-it-db',
            title: `Asset register entries for ${assetId}`,
            reference: assetId,
            path: `assets/${assetId}`,
            claim: `${assetId} matches two registered devices.`,
          }),
        ],
        followUps: [],
      };
    }

    const table: TableBlock = {
      id: createId('blk'),
      kind: 'table',
      title: `Asset ${assetId}`,
      columns: [
        { key: 'device', label: 'Device', kind: 'text' },
        { key: 'serial', label: 'Serial', kind: 'id' },
        { key: 'assignee', label: 'Assigned to', kind: 'text' },
        { key: 'location', label: 'Location', kind: 'text' },
        { key: 'status', label: 'Status', kind: 'text' },
        { key: 'warranty', label: 'Warranty ends', kind: 'date' },
      ],
      rows: [
        {
          id: `${assetId}-${chosen.key}`,
          cells: {
            device: chosen.device,
            serial: chosen.serial,
            assignee: chosen.assignee,
            location: chosen.location,
            status: chosen.status,
            warranty: chosen.warrantyEnds,
          },
        },
      ],
      actions: [],
    };

    return {
      blocks: [
        textBlock(
          `\`${assetId}\` is the \`${chosen.device}\` assigned to ${chosen.assignee} in ${chosen.location}. Its warranty ends on ${chosen.warrantyEnds}.`,
        ),
        table,
      ],
      citations: [
        citation(input, {
          sourceId: 'internal-it-db',
          title: `Asset register entry ${chosen.serial}`,
          reference: chosen.serial,
          path: `assets/${assetId}/${chosen.serial}`,
          claim: `${assetId} (${chosen.serial}) is assigned to ${chosen.assignee}.`,
        }),
      ],
      followUps: ['Show our MacBook Pro inventory'],
    };
  },
};
