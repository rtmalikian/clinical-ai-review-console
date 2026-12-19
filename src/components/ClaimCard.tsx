import type { ClaimGrounding, ClinicalClaim, SourceSnippet } from '../domain/types';

interface Props {
  claim: ClinicalClaim;
  grounding: ClaimGrounding;
  sourcesById: Map<string, SourceSnippet>;
}

export function ClaimCard({ claim, grounding, sourcesById }: Props) {
  const supported = grounding.status === 'supported';
  return (
    <article className={supported ? 'claim supported' : 'claim unsupported'} aria-label={`Claim ${claim.id}`}>
      <p className="claim-text">{claim.text}</p>
      <p className="claim-status">
        <span className={`badge ${supported ? 'ok' : 'danger'}`}>
          {supported ? 'supported' : grounding.status.replace('-', ' ')}
        </span>
        <span className="claim-score">support {Math.round(grounding.supportScore * 100)}%</span>
        <span className="claim-confidence">model confidence {Math.round(claim.confidence * 100)}%</span>
      </p>
      <p className="claim-detail">{grounding.detail}</p>
      {claim.citations.length > 0 && (
        <ul className="citations">
          {claim.citations.map((id) => {
            const source = sourcesById.get(id);
            return (
              <li key={id}>
                <strong>[{id}]</strong>{' '}
                {source ? (
                  <>
                    <span className="source-kind">{source.kind}:</span> {source.text}
                  </>
                ) : (
                  <span className="danger-text">source not found in record</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
