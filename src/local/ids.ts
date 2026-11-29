import { sha256Hex } from './hash';

export { sha256Hex };

const randomHex = (bytes: number): string => {
  const buffer = new Uint8Array(bytes);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buffer);
  } else {
    for (let i = 0; i < bytes; i += 1) buffer[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

/** Short random identifier with a readable prefix, e.g. `blk_9f3a1c2b`. */
export const randomId = (prefix: string, bytes = 4): string => `${prefix}_${randomHex(bytes)}`;

/** 32 random bytes as hex. Used for session tokens and confirmation tokens. */
export const randomToken = (): string => randomHex(32);

export const randomHexString = randomHex;

export const nowIso = (): string => new Date().toISOString();
