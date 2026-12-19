import { describe, expect, it } from 'vitest';
import { assessClaim, assessGrounding } from '../grounding';
import { VIGNETTES } from '../../data/vignettes';

const vignette = VIGNETTES[0];
const byId = new Map(vignette.sources.map((s) => [s.id, s]));

describe('assessClaim', () => {
  it('supports a claim whose cited source backs its content', () => {
    const result = assessClaim(
      { id: 'c1', text: 'Patient reports chest pressure on exertion for two days, radiating to the left arm, relieved by rest.', citations: ['src-a1'], confidence: 0.9 },
      byId,
    );
    expect(result.status).toBe('supported');
    expect(result.supportScore).toBeGreaterThan(0.35);
  });

  it('flags a claim with no citation', () => {
    const result = assessClaim({ id: 'c2', text: 'Patient is improving steadily.', citations: [], confidence: 0.99 }, byId);
    expect(result.status).toBe('missing-citation');
  });

  it('flags a citation id that does not exist in the record', () => {
    const result = assessClaim({ id: 'c3', text: 'Troponin was negative.', citations: ['src-zzz'], confidence: 0.9 }, byId);
    expect(result.status).toBe('unknown-citation');
  });

  it('flags a hallucinated result even when it cites a real source', () => {
    const trap = vignette.trapClaims[0];
    const result = assessClaim(trap, byId);
    expect(result.status).toBe('unsupported');
  });
});

describe('assessGrounding', () => {
  it('blocks approval when any claim is unsupported', () => {
    const report = assessGrounding(
      [
        { id: 'ok', text: 'Hypertension diagnosed 2019. Former smoker, quit 2021.', citations: ['src-a2'], confidence: 0.9 },
        vignette.trapClaims[1],
      ],
      vignette.sources,
    );
    expect(report.blocksApproval).toBe(true);
    expect(report.citationCoverage).toBe(1);
    expect(report.groundedness).toBe(0.5);
  });

  it('passes a fully supported claim set', () => {
    const report = assessGrounding(
      [{ id: 'ok', text: 'ECG and high-sensitivity troponin ordered stat. Aspirin given in clinic.', citations: ['src-a3'], confidence: 0.9 }],
      vignette.sources,
    );
    expect(report.blocksApproval).toBe(false);
    expect(report.groundedness).toBe(1);
  });
});
