import { useEffect, useMemo, useState } from 'react';
import type { ReviewDecision, ReviewItem } from '../domain/types';
import { ClaimCard } from './ClaimCard';

interface Props {
  item: ReviewItem;
  onDecide: (
    vignetteId: string,
    decision: Exclude<ReviewDecision, 'pending'>,
    editedText?: string,
    reviewerNote?: string,
  ) => void;
}

export function ReviewPanel({ item, onDecide }: Props) {
  const sourcesById = useMemo(
    () => new Map(item.vignette.sources.map((s) => [s.id, s])),
    [item.vignette.sources],
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setEditing(false);
    setDraft(item.summary.claims.map((c) => c.text).join(' '));
    setNote('');
    setFormError(null);
  }, [item.vignette.id, item.summary]);

  const approvalBlocked = item.grounding.blocksApproval || item.safety.blocksApproval;

  const submitEdit = () => {
    if (draft.trim().length < 20) {
      setFormError('Edited summary must be at least 20 characters.');
      return;
    }
    setFormError(null);
    onDecide(item.vignette.id, 'edited', draft.trim(), note.trim() || undefined);
    setEditing(false);
  };

  return (
    <section aria-label="Summary review" className="review-panel">
      <header>
        <h2>{item.summary.headline}</h2>
        <p className="patient-label">{item.vignette.patientLabel} · synthetic data</p>
        <p>{item.vignette.encounterSummary}</p>
        <dl className="metrics">
          <div>
            <dt>Groundedness</dt>
            <dd>{Math.round(item.grounding.groundedness * 100)}%</dd>
          </div>
          <div>
            <dt>Citation coverage</dt>
            <dd>{Math.round(item.grounding.citationCoverage * 100)}%</dd>
          </div>
          <div>
            <dt>Provider</dt>
            <dd>
              {item.summary.providerName} · {item.summary.modelName}
            </dd>
          </div>
          <div>
            <dt>Decision</dt>
            <dd>{item.decision}</dd>
          </div>
        </dl>
      </header>

      {item.safety.findings.length > 0 && (
        <div className="safety-box" role="alert">
          <h3>Safety findings</h3>
          <ul>
            {item.safety.findings.map((f, i) => (
              <li key={`${f.rule}-${i}`}>
                <strong>[{f.severity}] {f.rule}:</strong> {f.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <h3>Generated claims with grounding</h3>
      <div className="claims">
        {item.summary.claims.map((claim) => {
          const grounding = item.grounding.claims.find((g) => g.claimId === claim.id)!;
          return <ClaimCard key={claim.id} claim={claim} grounding={grounding} sourcesById={sourcesById} />;
        })}
      </div>

      <details className="extraction">
        <summary>Structured extraction</summary>
        <ul>
          <li>Problems: {item.summary.extraction.problems.join(', ') || 'none'}</li>
          <li>Medications: {item.summary.extraction.medications.join(', ') || 'none'}</li>
          <li>Follow-ups: {item.summary.extraction.followUps.join(' ') || 'none'}</li>
        </ul>
      </details>

      <details className="trace">
        <summary>Pipeline trace</summary>
        <ol>
          {item.pipelineTrace.map((step, i) => (
            <li key={i}>
              <strong>{step.stage}</strong> ({step.latencyMs} ms): {step.detail}
            </li>
          ))}
        </ol>
      </details>

      {item.decision === 'edited' && item.editedText && (
        <div className="edited-box">
          <h3>Reviewer-edited summary</h3>
          <p>{item.editedText}</p>
        </div>
      )}

      <form
        className="decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          submitEdit();
        }}
      >
        <label htmlFor="reviewer-note">Reviewer note (optional, stored in the audit log)</label>
        <input
          id="reviewer-note"
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Checked citations against encounter note"
        />

        {editing && (
          <>
            <label htmlFor="edited-summary">Edited summary text</label>
            <textarea
              id="edited-summary"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={5}
              aria-invalid={formError ? 'true' : undefined}
              aria-describedby={formError ? 'edit-error' : undefined}
            />
            {formError && (
              <p id="edit-error" role="alert" className="danger-text">
                {formError}
              </p>
            )}
          </>
        )}

        <div className="decision-actions">
          <button
            type="button"
            disabled={approvalBlocked}
            onClick={() => onDecide(item.vignette.id, 'approved', undefined, note.trim() || undefined)}
          >
            Approve for chart
          </button>
          {editing ? (
            <button type="submit">Save edit</button>
          ) : (
            <button type="button" onClick={() => setEditing(true)}>
              Edit summary
            </button>
          )}
          <button
            type="button"
            onClick={() => onDecide(item.vignette.id, 'escalated', undefined, note.trim() || undefined)}
          >
            Escalate to clinician
          </button>
        </div>
        {approvalBlocked && (
          <p className="blocked-note" role="note">
            Approval is blocked: {item.grounding.blocksApproval ? 'at least one claim is not supported by its citations' : ''}
            {item.grounding.blocksApproval && item.safety.blocksApproval ? ' and ' : ''}
            {item.safety.blocksApproval ? 'safety rules require escalation' : ''}. Edit the summary or escalate instead.
          </p>
        )}
      </form>
    </section>
  );
}
