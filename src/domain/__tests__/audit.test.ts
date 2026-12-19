import { describe, expect, it } from 'vitest';
import { appendAudit, verifyChain } from '../audit';
import type { AuditEntry } from '../types';

function buildChain(): AuditEntry[] {
  let chain: AuditEntry[] = [];
  chain = appendAudit(chain, {
    timestamp: '2026-12-19T08:00:00Z',
    actor: 'system',
    action: 'pipeline.completed',
    subjectId: 'v-diabetes-review',
    detail: 'Groundedness 100%.',
  });
  chain = appendAudit(chain, {
    timestamp: '2026-12-19T08:05:00Z',
    actor: 'reviewer',
    action: 'review.approved',
    subjectId: 'v-diabetes-review',
    detail: 'Reviewer approved. Contact 555-123-4567 noted.',
  });
  return chain;
}

describe('audit chain', () => {
  it('verifies an untampered chain', () => {
    const chain = buildChain();
    expect(verifyChain(chain)).toEqual({ valid: true, firstBadIndex: -1 });
  });

  it('redacts identifiers before hashing', () => {
    const chain = buildChain();
    expect(chain[1].detail).not.toContain('555-123-4567');
    expect(chain[1].detail).toContain('[REDACTED]');
  });

  it('detects a tampered entry', () => {
    const chain = buildChain();
    const tampered = chain.map((e, i) => (i === 0 ? { ...e, detail: 'Groundedness 12%.' } : e));
    const result = verifyChain(tampered);
    expect(result.valid).toBe(false);
    expect(result.firstBadIndex).toBe(0);
  });

  it('detects a deleted entry', () => {
    const chain = buildChain();
    const result = verifyChain([chain[1]]);
    expect(result.valid).toBe(false);
  });
});
