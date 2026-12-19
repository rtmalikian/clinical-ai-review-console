import type { AuditEntry } from './types';
import { redactPhi } from './safety';

/**
 * Tamper-evident audit chain.
 *
 * Each entry commits to the hash of the entry before it, so editing or
 * deleting history breaks verification at the point of tampering. The hash
 * here is a synchronous FNV-1a construction so the chain can be built and
 * verified identically in the browser, in tests, and in the eval script;
 * the chaining and verification semantics are the production-relevant part.
 */

export const GENESIS_HASH = 'GENESIS';

export function hashEntry(payload: string): string {
  let h1 = 2166136261;
  let h2 = 42424242;
  for (let i = 0; i < payload.length; i++) {
    const code = payload.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 16777619);
    h2 = Math.imul(h2 ^ code, 31);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function appendAudit(
  chain: AuditEntry[],
  entry: Omit<AuditEntry, 'index' | 'previousHash' | 'hash'>,
): AuditEntry[] {
  const previousHash = chain.length === 0 ? GENESIS_HASH : chain[chain.length - 1].hash;
  const index = chain.length;
  const detail = redactPhi(entry.detail);
  const hash = hashEntry(
    [index, entry.timestamp, entry.actor, entry.action, entry.subjectId, detail, previousHash].join('|'),
  );
  return [...chain, { ...entry, detail, index, previousHash, hash }];
}

export interface ChainVerification {
  valid: boolean;
  /** Index of the first entry that fails verification, or -1. */
  firstBadIndex: number;
}

export function verifyChain(chain: AuditEntry[]): ChainVerification {
  let previousHash = GENESIS_HASH;
  for (let i = 0; i < chain.length; i++) {
    const e = chain[i];
    const expected = hashEntry(
      [e.index, e.timestamp, e.actor, e.action, e.subjectId, e.detail, e.previousHash].join('|'),
    );
    if (e.index !== i || e.previousHash !== previousHash || e.hash !== expected) {
      return { valid: false, firstBadIndex: i };
    }
    previousHash = e.hash;
  }
  return { valid: true, firstBadIndex: -1 };
}
