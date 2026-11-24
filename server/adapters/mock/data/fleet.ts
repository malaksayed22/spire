/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import { createHash } from 'node:crypto';

import type { FleetServer } from '@/contract';
import type { StatusTone } from '@/domain/types';

export type Server = {
  host: string;
  site: string;
  model: string;
  ageYears: number;
  warrantyEnds: string;
  status: 'Healthy' | 'Out of warranty' | 'End of life';
  tone: StatusTone;
  mac: string;
};

const SITES = [
  { code: 'dxb', name: 'Dubai' },
  { code: 'ruh', name: 'Riyadh' },
  { code: 'lon', name: 'London' },
  { code: 'fra', name: 'Frankfurt' },
] as const;

const MODELS = ['Dell PowerEdge R660', 'Dell PowerEdge R760', 'HPE ProLiant DL380 Gen10', 'HPE ProLiant DL380 Gen11'] as const;

const FLEET_SIZE = 50;
const CURRENT_YEAR = 2026;
const WARRANTY_YEARS = 5;
const END_OF_LIFE_AGE = 8;

const toStatus = (ageYears: number, warrantyEndYear: number): Pick<Server, 'status' | 'tone'> => {
  if (ageYears >= END_OF_LIFE_AGE) return { status: 'End of life', tone: 'danger' };
  if (warrantyEndYear <= CURRENT_YEAR) return { status: 'Out of warranty', tone: 'running' };
  return { status: 'Healthy', tone: 'success' };
};

/** Deterministic locally-administered MAC address derived from the host name. */
const macFor = (host: string): string => {
  const digest = createHash('sha1').update(host).digest();
  const octets = [0x02, ...Array.from(digest.subarray(0, 5))];
  return octets.map((octet) => octet.toString(16).padStart(2, '0')).join(':');
};

/** Deterministic 50-server estate so the table, chart and form always agree. */
const buildFleet = (): readonly Server[] => {
  const perSiteCount: Record<string, number> = {};
  return Array.from({ length: FLEET_SIZE }, (_, index) => {
    const number = index + 1;
    const site = SITES[number % SITES.length] ?? SITES[0];
    const model = MODELS[(number * 7) % MODELS.length] ?? MODELS[0];
    const ageYears = ((number * 5) % 9) + 1;
    const warrantyEndYear = CURRENT_YEAR - ageYears + WARRANTY_YEARS;
    const siteCount = (perSiteCount[site.code] ?? 0) + 1;
    perSiteCount[site.code] = siteCount;
    const host = `sv-${site.code}-${String(siteCount).padStart(2, '0')}`;
    return {
      host,
      site: site.name,
      model,
      ageYears,
      warrantyEnds: `${warrantyEndYear}-06-30`,
      mac: macFor(host),
      ...toStatus(ageYears, warrantyEndYear),
    };
  });
};

export const fleet: readonly Server[] = buildFleet();

export const findServer = (host: string): Server | undefined => fleet.find((server) => server.host === host);

/** The oldest servers, i.e. the ones a user most likely means by "replace the server". */
export const getReplacementCandidates = (limit: number): readonly Server[] =>
  [...fleet]
    .filter((server) => server.status === 'End of life')
    .sort((a, b) => b.ageYears - a.ageYears || a.host.localeCompare(b.host))
    .slice(0, limit);

export const listFleet = (): readonly FleetServer[] =>
  fleet.map((server) => ({
    host: server.host,
    site: server.site,
    model: server.model,
    ageYears: server.ageYears,
    warrantyEnds: server.warrantyEnds,
    status: server.status,
    mac: server.mac,
  }));
