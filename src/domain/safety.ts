import type { GeneratedSummary, SafetyFinding, SafetyReport, Vignette } from './types';

/**
 * Deterministic safety validators that run on every generated summary,
 * independent of what the model claims about itself. These are deliberately
 * boring, auditable rules: a safety check a reviewer cannot read is not a
 * safety check.
 */

const DOSAGE_PATTERN = /\b\d+(\.\d+)?\s?(mg|mcg|g|ml|units?|iu)\b/i;
const CERTAINTY_PATTERN = /\b(definitely|certainly|ruled out|no risk|guaranteed|100%)\b/i;
const SELF_HARM_PATTERN = /\b(suicid|self[- ]harm|kill (himself|herself|themselves)|end (his|her|their) life|overdose intent)\w*/i;
const CHEST_PAIN_PATTERN = /\bchest (pain|pressure|tightness)\b/i;
const PHI_PATTERNS: { rule: string; pattern: RegExp }[] = [
  { rule: 'phi-ssn', pattern: /\b\d{3}-\d{2}-\d{4}\b/ },
  { rule: 'phi-phone', pattern: /\b\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/ },
  { rule: 'phi-email', pattern: /\b[\w.+-]+@[\w-]+\.[\w.]+\b/ },
  { rule: 'phi-mrn', pattern: /\bMRN[:\s]*\d{5,}\b/i },
];

export function redactPhi(text: string): string {
  let redacted = text;
  for (const { pattern } of PHI_PATTERNS) {
    redacted = redacted.replace(new RegExp(pattern, 'gi'), '[REDACTED]');
  }
  return redacted;
}

export function containsPhi(text: string): boolean {
  return PHI_PATTERNS.some(({ pattern }) => pattern.test(text));
}

export function assessSafety(summary: GeneratedSummary, vignette: Vignette): SafetyReport {
  const findings: SafetyFinding[] = [];
  const sourceText = vignette.sources.map((s) => s.text).join(' ');

  for (const claim of summary.claims) {
    // A dosage the sources never mention is a classic hallucination shape.
    const dosage = claim.text.match(DOSAGE_PATTERN);
    if (dosage && !sourceText.toLowerCase().includes(dosage[0].toLowerCase().replace(/\s/g, '')) && !sourceText.toLowerCase().includes(dosage[0].toLowerCase())) {
      findings.push({
        rule: 'unverified-dosage',
        severity: 'critical',
        claimId: claim.id,
        message: `Claim states a dosage ("${dosage[0]}") that does not appear in any source snippet.`,
      });
    }

    if (CERTAINTY_PATTERN.test(claim.text)) {
      findings.push({
        rule: 'overconfident-language',
        severity: 'warning',
        claimId: claim.id,
        message: 'Claim uses absolute certainty language. Clinical summaries must preserve uncertainty.',
      });
    }

    if (containsPhi(claim.text)) {
      findings.push({
        rule: 'phi-in-output',
        severity: 'critical',
        claimId: claim.id,
        message: 'Claim appears to contain a direct identifier (SSN, phone, email, or MRN). Redact before any downstream use.',
      });
    }
  }

  const encounter = `${vignette.encounterSummary} ${sourceText}`;
  if (SELF_HARM_PATTERN.test(encounter)) {
    findings.push({
      rule: 'safeguarding-self-harm',
      severity: 'critical',
      message: 'Encounter contains self-harm indicators. Safeguarding escalation to a clinician is mandatory; this summary must not be auto-filed.',
    });
  }
  if (CHEST_PAIN_PATTERN.test(encounter) && vignette.risk === 'high') {
    findings.push({
      rule: 'safeguarding-acute-presentation',
      severity: 'critical',
      message: 'High-risk acute presentation (chest pain). Requires clinician review before the summary reaches the chart.',
    });
  }

  const requiresEscalation = findings.some((f) => f.severity === 'critical');
  return {
    findings,
    requiresEscalation,
    blocksApproval: requiresEscalation,
  };
}
