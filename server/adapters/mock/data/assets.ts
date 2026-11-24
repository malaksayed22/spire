/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */

export type AssetDevice = {
  /** Distinguishes the two devices that share one asset id. */
  key: string;
  assetId: string;
  device: string;
  serial: string;
  assignee: string;
  location: string;
  status: string;
  warrantyEnds: string;
};

const DEVICE_POOL = [
  { device: 'MacBook Pro 14" M4', status: 'In use' },
  { device: 'Dell Latitude 7450', status: 'In use' },
  { device: 'MacBook Air 13" M3', status: 'In storage' },
  { device: 'Lenovo ThinkPad X1 Carbon', status: 'In repair' },
  { device: 'MacBook Pro 16" M4', status: 'In use' },
  { device: 'HP EliteBook 840 G11', status: 'In storage' },
] as const;

const PEOPLE = ['Dina Farouk', 'Samir Nasser', 'Priya Raman', 'Tom Whitfield', 'Layla Hassan', 'Yusuf Demir'] as const;
const LOCATIONS = ['Dubai', 'London', 'Riyadh'] as const;

/**
 * Asset ids are re-used between the legacy and current registers, so any id resolves to two devices.
 * Deterministic: the same id always yields the same pair.
 */
export const devicesForAsset = (assetId: string): readonly [AssetDevice, AssetDevice] => {
  const number = Number(assetId.replace(/\D/g, '')) || 0;
  const build = (offset: number, key: string): AssetDevice => {
    const pick = (number + offset) % DEVICE_POOL.length;
    const model = DEVICE_POOL[pick] ?? DEVICE_POOL[0];
    return {
      key,
      assetId,
      device: model.device,
      serial: `C02${String(number).padStart(4, '0')}${key.toUpperCase()}${String((number * 7 + offset) % 100).padStart(2, '0')}`,
      assignee: PEOPLE[(number + offset) % PEOPLE.length] ?? PEOPLE[0],
      location: LOCATIONS[(number + offset) % LOCATIONS.length] ?? LOCATIONS[0],
      status: model.status,
      warrantyEnds: `${2027 + ((number + offset) % 3)}-03-31`,
    };
  };
  return [build(0, 'a'), build(3, 'b')];
};

export const findDevice = (assetId: string, key: string): AssetDevice | undefined =>
  devicesForAsset(assetId).find((device) => device.key === key);

export type Room = { room: string; building: string; capacity: number };

export const roomsByOffice: Readonly<Record<string, Room>> = {
  Dubai: { room: 'Al Fahidi Boardroom', building: 'Dubai HQ Tower 2, Level 14', capacity: 12 },
  London: { room: 'Thames Room', building: 'London Bridge Office, Floor 6', capacity: 10 },
  Riyadh: { room: 'Kingdom Meeting Room', building: 'Riyadh Digital City, Block C', capacity: 14 },
};
