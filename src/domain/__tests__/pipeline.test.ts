import { describe, expect, it } from 'vitest';
import { runPipeline } from '../pipeline';
import { MockProvider, type ModelProvider, type ModelRequest } from '../model';
import { validateSummary } from '../schemas';
import { retrieveSources } from '../retrieval';
import { VIGNETTES } from '../../data/vignettes';
import type { GeneratedSummary } from '../types';

describe('retrieval', () => {
  it('ranks the most relevant source first', () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-diabetes-review')!;
    const results = retrieveSources('HbA1c result and cholesterol', vignette.sources, 2);
    expect(results[0].source.id).toBe('src-b1');
  });
});

describe('schema validation', () => {
  it('rejects malformed model output with readable errors', () => {
    const result = validateSummary({ headline: 'x', claims: 'not-an-array' });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('runPipeline', () => {
  it('produces a pending, approvable item for a routine case', async () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-diabetes-review')!;
    const item = await runPipeline(vignette, { provider: new MockProvider() });
    expect(item.decision).toBe('pending');
    expect(item.grounding.blocksApproval).toBe(false);
    expect(item.pipelineTrace.map((s) => s.stage)).toContain('retrieve');
  });

  it('escalates high-risk cases automatically', async () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-low-mood')!;
    const item = await runPipeline(vignette, { provider: new MockProvider() });
    expect(item.decision).toBe('escalated');
    expect(item.pipelineTrace.map((s) => s.stage)).toContain('escalate');
  });

  it('retries with feedback and recovers from a hallucinating model', async () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-hypertension-refill')!;
    const item = await runPipeline(vignette, { provider: new MockProvider(true) });
    expect(item.pipelineTrace.map((s) => s.stage)).toContain('retry');
    expect(item.grounding.blocksApproval).toBe(false);
    expect(item.summary.claims.some((c) => c.id.startsWith('trap-'))).toBe(false);
  });

  it('falls back when the primary provider throws', async () => {
    const broken: ModelProvider = {
      name: 'broken',
      modelName: 'broken-v1',
      generate: async (_req: ModelRequest): Promise<GeneratedSummary> => {
        throw new Error('endpoint unreachable');
      },
    };
    const vignette = VIGNETTES.find((v) => v.id === 'v-back-pain')!;
    const item = await runPipeline(vignette, { provider: broken, fallbackProvider: new MockProvider() });
    expect(item.summary.providerName).toBe('local-mock');
    expect(item.pipelineTrace.map((s) => s.stage)).toContain('fallback');
  });
});
