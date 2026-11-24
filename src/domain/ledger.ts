import { hashText } from './format';
import type { LedgerDraft, LedgerEntry } from './types';

export const GENESIS_HASH = '00000000';

const FIRST_ENTRY_NUMBER = 73000;

let entryNumber = FIRST_ENTRY_NUMBER;

export const nextLedgerId = (): string => {
  entryNumber += 1;
  return `ADT-${entryNumber}`;
};

/**
 * Seals a draft into an immutable entry. Each entry's hash covers the previous
 * entry's hash, so editing or removing an earlier entry visibly breaks the chain.
 */
export const sealEntry = (draft: LedgerDraft, id: string, previousHash: string): LedgerEntry => {
  const hash = hashText(
    [previousHash, id, draft.at, draft.tool, draft.operation, draft.outcome, draft.prompt, draft.payload].join('|'),
  );
  return Object.freeze({ ...draft, id, hash, previousHash });
};

export const isChainIntact = (entries: readonly LedgerEntry[]): boolean =>
  entries.every((entry, index) => entry.previousHash === (entries[index - 1]?.hash ?? GENESIS_HASH));
