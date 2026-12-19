import { useState } from 'react';
import { useReviewQueue } from './state/useReviewQueue';
import { QueueList } from './components/QueueList';
import { ReviewPanel } from './components/ReviewPanel';
import { EvalDashboard } from './components/EvalDashboard';
import { AuditLogView } from './components/AuditLogView';

type View = 'review' | 'evals' | 'audit';

const VIEWS: { id: View; label: string }[] = [
  { id: 'review', label: 'Review queue' },
  { id: 'evals', label: 'Eval dashboard' },
  { id: 'audit', label: 'Audit log' },
];

export default function App() {
  const queue = useReviewQueue();
  const [view, setView] = useState<View>('review');

  return (
    <div className="app">
      <header className="app-header">
        <h1>Clinical AI Review Console</h1>
        <p>
          Clinician-in-the-loop review of LLM-generated clinical summaries: every claim must be grounded in a cited
          source, safety rules run before approval, and every decision lands in a tamper-evident audit log. Synthetic
          data only.
        </p>
        <div className="header-controls">
          <div role="tablist" aria-label="Console views" className="tabs">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                className={view === v.id ? 'tab selected' : 'tab'}
                onClick={() => setView(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <label className="noisy-toggle">
            <input
              type="checkbox"
              checked={queue.noisyMode}
              onChange={(e) => queue.setNoisyMode(e.target.checked)}
            />
            Simulate hallucinating model (inject trap claims)
          </label>
        </div>
      </header>

      <main>
        {view === 'review' && (
          <>
            {queue.status === 'loading' && <p role="status">Building review queue: retrieving sources, generating summaries, running validators…</p>}
            {queue.status === 'error' && (
              <div role="alert">
                <p>Could not build the review queue: {queue.error}</p>
                <button type="button" onClick={queue.reload}>
                  Retry
                </button>
              </div>
            )}
            {queue.status === 'ready' && queue.selected && (
              <div className="review-layout">
                <QueueList items={queue.items} selectedId={queue.selected.vignette.id} onSelect={queue.select} />
                <ReviewPanel item={queue.selected} onDecide={queue.decide} />
              </div>
            )}
          </>
        )}
        {view === 'evals' && <EvalDashboard />}
        {view === 'audit' && <AuditLogView audit={queue.audit} />}
      </main>

      <footer>
        <p>
          Demonstration system on synthetic vignettes. Not a medical device; nothing here files to a real chart. The
          pipeline, validators, and eval thresholds are the product.
        </p>
      </footer>
    </div>
  );
}
