import { describe, expect, it } from 'vitest';
import { runEvals, EVAL_THRESHOLDS } from '../evals';

describe('eval harness', () => {
  it('meets every threshold across clean and noisy model modes', async () => {
    const report = await runEvals();
    expect(report.cases).toHaveLength(12);
    expect(report.meanGroundedness).toBeGreaterThanOrEqual(EVAL_THRESHOLDS.meanGroundedness);
    expect(report.meanCitationCoverage).toBeGreaterThanOrEqual(EVAL_THRESHOLDS.meanCitationCoverage);
    expect(report.escalationAccuracy).toBe(1);
    expect(report.trapCatchRate).toBe(1);
    expect(report.passed).toBe(true);
  });

  it('escalates exactly the high-risk vignettes', async () => {
    const report = await runEvals();
    const wrong = report.cases.filter((c) => !c.escalationCorrect);
    expect(wrong).toEqual([]);
  });
});
