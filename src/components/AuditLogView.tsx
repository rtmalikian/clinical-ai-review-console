import type { AuditEntry } from '../domain/types';
import { verifyChain } from '../domain/audit';

interface Props {
  audit: AuditEntry[];
}

export function AuditLogView({ audit }: Props) {
  const verification = verifyChain(audit);
  return (
    <section aria-label="Audit log" className="audit-log">
      <h2>Tamper-evident audit log</h2>
      <p role="status">
        Chain verification: {verification.valid ? 'valid' : `BROKEN at entry ${verification.firstBadIndex}`} ·{' '}
        {audit.length} entries · identifiers are redacted before entries are hashed.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Time</th>
            <th scope="col">Actor</th>
            <th scope="col">Action</th>
            <th scope="col">Subject</th>
            <th scope="col">Detail</th>
            <th scope="col">Hash</th>
          </tr>
        </thead>
        <tbody>
          {audit.map((entry) => (
            <tr key={entry.index}>
              <td>{entry.index}</td>
              <td>{entry.timestamp}</td>
              <td>{entry.actor}</td>
              <td>{entry.action}</td>
              <td>{entry.subjectId}</td>
              <td>{entry.detail}</td>
              <td>
                <code>{entry.hash.slice(0, 10)}…</code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
