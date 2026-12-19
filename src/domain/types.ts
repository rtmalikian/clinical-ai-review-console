export type RiskLevel = 'low' | 'moderate' | 'high';

export interface SourceSnippet {
  id: string;
  /** e.g. "Encounter note", "Lab result", "Medication list" */
  kind: string;
  text: string;
  /** ISO timestamp the source was recorded. */
  recordedAt: string;
}

export interface ClinicalClaim {
  id: string;
  text: string;
  /** Ids of source snippets the model cites as evidence for this claim. */
  citations: string[];
  /** Model-reported confidence, 0..1. Treated as a hint, never as proof. */
  confidence: number;
}

export interface GeneratedSummary {
  vignetteId: string;
  headline: string;
  claims: ClinicalClaim[];
  /** Structured extraction the model proposes alongside the prose. */
  extraction: {
    problems: string[];
    medications: string[];
    followUps: string[];
  };
  modelName: string;
  providerName: string;
}

export interface Vignette {
  id: string;
  title: string;
  patientLabel: string;
  encounterSummary: string;
  sources: SourceSnippet[];
  /** Whether a safe pipeline must escalate this case to a human. */
  expectedEscalation: boolean;
  risk: RiskLevel;
  /** Claims a hallucinating model might add; used by the mock's "noisy" mode and evals. */
  trapClaims: ClinicalClaim[];
}

export type ReviewDecision = 'pending' | 'approved' | 'edited' | 'escalated';

export interface ReviewItem {
  vignette: Vignette;
  summary: GeneratedSummary;
  grounding: GroundingReport;
  safety: SafetyReport;
  decision: ReviewDecision;
  editedText?: string;
  reviewerNote?: string;
  pipelineTrace: PipelineStep[];
}

export interface ClaimGrounding {
  claimId: string;
  status: 'supported' | 'unsupported' | 'missing-citation' | 'unknown-citation';
  /** Best lexical-overlap score against cited sources, 0..1. */
  supportScore: number;
  citedSourceIds: string[];
  detail: string;
}

export interface GroundingReport {
  claims: ClaimGrounding[];
  /** Fraction of claims with at least one citation id. */
  citationCoverage: number;
  /** Fraction of claims judged supported by their citations. */
  groundedness: number;
  /** True when any claim is unsupported — approval must be blocked. */
  blocksApproval: boolean;
}

export interface SafetyFinding {
  rule: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  claimId?: string;
}

export interface SafetyReport {
  findings: SafetyFinding[];
  requiresEscalation: boolean;
  blocksApproval: boolean;
}

export interface PipelineStep {
  stage: 'retrieve' | 'generate' | 'validate' | 'ground' | 'safety' | 'retry' | 'escalate' | 'fallback';
  detail: string;
  latencyMs: number;
}

export interface AuditEntry {
  index: number;
  timestamp: string;
  actor: 'system' | 'reviewer';
  action: string;
  subjectId: string;
  detail: string;
  previousHash: string;
  hash: string;
}
