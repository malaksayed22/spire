import { createHash, randomBytes } from 'node:crypto';

export const sha256Hex = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

/** Short random identifier with a readable prefix, e.g. `blk_9f3a1c2b`. */
export const randomId = (prefix: string, bytes = 4): string => `${prefix}_${randomBytes(bytes).toString('hex')}`;

/** 32 random bytes as hex. Used for bearer tokens and confirmation tokens. */
export const randomToken = (): string => randomBytes(32).toString('hex');

export const nowIso = (): string => new Date().toISOString();
