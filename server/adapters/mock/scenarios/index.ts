/** MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md */
import type { ScenarioId } from '@/domain/types';

import type { Scenario } from '../types';
import { approveCapex } from './approveCapex';
import { assetLookup } from './assetLookup';
import { creditNote } from './creditNote';
import { deleteAccount } from './deleteAccount';
import { facilityBooking } from './facilityBooking';
import { fallback } from './fallback';
import { fleetStatus } from './fleetStatus';
import { invoiceReconciliation } from './invoiceReconciliation';
import { macbookInventory } from './macbookInventory';
import { payrollLookup } from './payrollLookup';
import { pendingApprovals } from './pendingApprovals';
import { policyQuestion } from './policyQuestion';
import { purchaseOrder } from './purchaseOrder';
import { replaceServer } from './replaceServer';
import { timeOff } from './timeOff';

const scenarios = {
  'invoice-reconciliation': invoiceReconciliation,
  'macbook-inventory': macbookInventory,
  'fleet-status': fleetStatus,
  'pending-approvals': pendingApprovals,
  'approve-capex': approveCapex,
  'purchase-order': purchaseOrder,
  'credit-note': creditNote,
  'time-off': timeOff,
  'policy-question': policyQuestion,
  'replace-server': replaceServer,
  'delete-account': deleteAccount,
  'payroll-lookup': payrollLookup,
  'asset-lookup': assetLookup,
  'facility-booking': facilityBooking,
  fallback,
} as const satisfies Record<ScenarioId, Scenario>;

export const getScenario = (id: ScenarioId): Scenario => scenarios[id];
