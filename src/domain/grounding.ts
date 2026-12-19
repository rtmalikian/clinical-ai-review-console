import type { ClinicalClaim, GroundingReport, SourceSnippet, ClaimGrounding } from './types';
import { lexicalSupport } from './retrieval';

/**
 * Citation enforcement.
 *
 * A claim is only "supported" when (a) it cites at least one real source and
 * (b) the cited source text actually overlaps the claim's content. A citation
 * id pointing nowhere, or a citation whose text does not back the claim, is
 * treated as unsupported and blocks approval. Confidence reported by the
 * model plays no role here.
 */

export const SUPPORT_THRESHOLD = 0.35;

export function assessClaim(
  claim: ClinicalClaim,
  sourcesById: Map<string, SourceSnippet>,
): ClaimGrounding {
  if (claim.citations.length === 0) {
    return {
      claimId: claim.id,
      status: 'missing-citation',
      supportScore: 0,
      citedSourceIds: [],
      detail: 'Claim carries no citation. Uncited clinical claims cannot be approved.',
    };
  }

  const unknown = claim.citations.filter((id) => !sourcesById.has(id));
  if (unknown.length > 0) {
    return {
      claimId: claim.id,
      status: 'unknown-citation',
      supportScore: 0,
      citedSourceIds: claim.citations,
      detail: `Citation id(s) not found in the source record: ${unknown.join(', ')}.`,
    };
  }

  const citedTexts = claim.citations.map((id) => sourcesById.get(id)!.text);
  const score = lexicalSupport(claim.text, citedTexts);
  if (score < SUPPORT_THRESHOLD) {
    return {
      claimId: claim.id,
      status: 'unsupported',
      supportScore: score,
      citedSourceIds: claim.citations,
      detail: `Cited source text overlaps only ${Math.round(score * 100)}% of the claim's content (threshold ${Math.round(SUPPORT_THRESHOLD * 100)}%).`,
    };
  }

  return {
    claimId: claim.id,
    status: 'supported',
    supportScore: score,
    citedSourceIds: claim.citations,
    detail: `Supported by ${claim.citations.join(', ')} (${Math.round(score * 100)}% content overlap).`,
  };
}

export function assessGrounding(
  claims: ClinicalClaim[],
  sources: SourceSnippet[],
): GroundingReport {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const assessed = claims.map((c) => assessClaim(c, byId));
  const cited = claims.filter((c) => c.citations.length > 0).length;
  const supported = assessed.filter((a) => a.status === 'supported').length;
  return {
    claims: assessed,
    citationCoverage: claims.length === 0 ? 0 : cited / claims.length,
    groundedness: claims.length === 0 ? 0 : supported / claims.length,
    blocksApproval: assessed.some((a) => a.status !== 'supported'),
  };
}
