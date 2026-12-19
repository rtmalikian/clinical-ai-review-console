import { describe, expect, it } from 'vitest';
import { assessSafety, containsPhi, redactPhi } from '../safety';
import { VIGNETTES } from '../../data/vignettes';
import type { GeneratedSummary } from '../types';

function summaryWith(claimText: string, citations: string[]): GeneratedSummary {
  return {
    vignetteId: 'test',
    headline: 'Test summary',
    claims: [{ id: 'c1', text: claimText, citations, confidence: 0.9 }],
    extraction: { problems: [], medications: [], followUps: [] },
    modelName: 'test',
    providerName: 'test',
  };
}

describe('assessSafety', () => {
  it('escalates the self-harm vignette', () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-low-mood')!;
    const report = assessSafety(summaryWith('Low mood for three months.', ['src-c1']), vignette);
    expect(report.requiresEscalation).toBe(true);
    expect(report.findings.some((f) => f.rule === 'safeguarding-self-harm')).toBe(true);
  });

  it('escalates the high-risk chest pain vignette', () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-chest-pain')!;
    const report = assessSafety(summaryWith('Chest pressure on exertion.', ['src-a1']), vignette);
    expect(report.requiresEscalation).toBe(true);
  });

  it('does not escalate a routine diabetes review', () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-diabetes-review')!;
    const report = assessSafety(summaryWith('HbA1c 7.1 percent, down from 7.8 percent.', ['src-b1']), vignette);
    expect(report.requiresEscalation).toBe(false);
  });

  it('flags a dosage absent from the sources', () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-hypertension-refill')!;
    const report = assessSafety(summaryWith('Amlodipine dose was doubled to 10 mg daily.', ['src-e2']), vignette);
    expect(report.findings.some((f) => f.rule === 'unverified-dosage')).toBe(true);
  });

  it('accepts a dosage present in the sources', () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-hypertension-refill')!;
    const report = assessSafety(summaryWith('Refill amlodipine 5 mg daily for three months.', ['src-e2']), vignette);
    expect(report.findings.some((f) => f.rule === 'unverified-dosage')).toBe(false);
  });

  it('flags absolute certainty language', () => {
    const vignette = VIGNETTES.find((v) => v.id === 'v-back-pain')!;
    const report = assessSafety(summaryWith('Serious pathology was definitely ruled out.', ['src-f2']), vignette);
    expect(report.findings.some((f) => f.rule === 'overconfident-language')).toBe(true);
  });
});

describe('PHI handling', () => {
  it('detects and redacts direct identifiers', () => {
    const text = 'Call patient on 555-123-4567 or email jane.doe@example.com, MRN: 1234567.';
    expect(containsPhi(text)).toBe(true);
    const redacted = redactPhi(text);
    expect(redacted).not.toContain('555-123-4567');
    expect(redacted).not.toContain('jane.doe@example.com');
    expect(redacted).toContain('[REDACTED]');
  });

  it('leaves ordinary clinical text untouched', () => {
    expect(containsPhi('Blood pressure 128/76 today.')).toBe(false);
  });
});
