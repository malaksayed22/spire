import type { ApprovalBlock, ApprovalFact, ApprovalRisk } from '@/domain/types';
import type { IconName } from '@/ui/Icon';

export const riskLabel = {
  standard: 'Confirmation required',
  financial: 'Financial commitment',
  destructive: 'Destructive action',
} as const satisfies Record<ApprovalRisk, string>;

export const riskIcon = {
  standard: 'shield',
  financial: 'dollar-sign',
  destructive: 'alert-octagon',
} as const satisfies Record<ApprovalRisk, IconName>;

const MONEY = /[$€£¥]\s?[\d,]+|\b(?:USD|AED|EUR|GBP|SAR)\s[\d,]+/;
const AMOUNT_LABEL = /^(amount|total|credit requested|quote|price|cost)$/i;
const TARGET_LABEL = /account|retiring|target|vendor|supplier|room|invoice|requester|date|leave/i;

export type ApprovalSummary = {
  /** What will happen, in the block's own words. */
  action: string;
  /** What it will happen to. */
  target: string;
  /** The money involved, or a plain statement that there is none. */
  amount: string;
  /** The facts that are not already shown as the target or the amount. */
  details: readonly ApprovalFact[];
};

const NO_AMOUNT = 'No amount involved';

/**
 * The three things a person must see before they confirm: ACTION, TARGET and AMOUNT.
 * They are read from the block's own facts, so every approval the agent proposes gets them.
 */
export const summarizeApproval = (block: ApprovalBlock): ApprovalSummary => {
  const amountFact =
    block.facts.find((fact) => AMOUNT_LABEL.test(fact.label) && MONEY.test(fact.value)) ??
    block.facts.find((fact) => MONEY.test(fact.value));
  const targetFact =
    block.facts.find((fact) => fact !== amountFact && TARGET_LABEL.test(fact.label)) ??
    block.facts.find((fact) => fact !== amountFact);
  return {
    action: block.title,
    target: targetFact ? `${targetFact.label}: ${targetFact.value}` : block.summary,
    amount: amountFact ? amountFact.value : NO_AMOUNT,
    details: block.facts.filter((fact) => fact !== amountFact && fact !== targetFact),
  };
};
