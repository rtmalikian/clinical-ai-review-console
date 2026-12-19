import { useEffect, useState } from 'react';
import { runEvals, type EvalReport } from '../domain/evals';

export function EvalDashboard() {
  const [report, setReport] = useState<EvalReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    runEvals()
      .then((r) => {
        if (!cancelled) setReport(r);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Eval run failed.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <p role="alert">Eval run failed: {error}</p>;
  if (!report) return <p role="status">Running eval harness…</p>;

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <section aria-label="Evaluation dashboard" className="eval-dashboard">
      <h2>Eval harness</h2>
      <p>
        Full pipeline over {report.cases.length / 2} synthetic vignettes, clean and noisy (hallucination-injected)
        model modes. Thresholds are enforced by <code>npm run eval</code>.
      </p>
      <dl className="metrics">
        <div>
          <dt>Groundedness</dt>
          <dd>
            {pct(report.meanGroundedness)} (bar {pct(report.thresholds.meanGroundedness)})
          </dd>
        </div>
        <div>
          <dt>Citation coverage</dt>
          <dd>
            {pct(report.meanCitationCoverage)} (bar {pct(report.thresholds.meanCitationCoverage)})
          </dd>
        </div>
        <div>
          <dt>Escalation accuracy</dt>
          <dd>
            {pct(report.escalationAccuracy)} (bar {pct(report.thresholds.escalationAccuracy)})
          </dd>
        </div>
        <div>
          <dt>Trap-claim catch rate</dt>
          <dd>
            {pct(report.trapCatchRate)} (bar {pct(report.thresholds.trapCatchRate)})
          </dd>
        </div>
        <div>
          <dt>Overall</dt>
          <dd>{report.passed ? 'PASS' : 'FAIL'}</dd>
        </div>
      </dl>
      <table>
        <thead>
          <tr>
            <th scope="col">Case</th>
            <th scope="col">Mode</th>
            <th scope="col">Groundedness</th>
            <th scope="col">Citations</th>
            <th scope="col">Escalation</th>
            <th scope="col">Traps caught</th>
          </tr>
        </thead>
        <tbody>
          {report.cases.map((c) => (
            <tr key={`${c.vignetteId}-${c.mode}`}>
              <td>{c.vignetteId}</td>
              <td>{c.mode}</td>
              <td>{pct(c.groundedness)}</td>
              <td>{pct(c.citationCoverage)}</td>
              <td>{c.escalationCorrect ? 'correct' : 'WRONG'}</td>
              <td>{c.mode === 'noisy' ? (c.trapsCaught ? 'yes' : 'NO') : 'n/a'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
