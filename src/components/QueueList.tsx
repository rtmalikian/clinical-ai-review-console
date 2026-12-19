import type { ReviewItem } from '../domain/types';

interface Props {
  items: ReviewItem[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}

export function QueueList({ items, selectedId, onSelect }: Props) {
  return (
    <nav aria-label="Review queue" className="queue">
      <h2>Review queue</h2>
      <ul>
        {items.map((item) => (
          <li key={item.vignette.id}>
            <button
              type="button"
              className={item.vignette.id === selectedId ? 'queue-item selected' : 'queue-item'}
              aria-current={item.vignette.id === selectedId ? 'true' : undefined}
              onClick={() => onSelect(item.vignette.id)}
            >
              <span className="queue-title">{item.vignette.title}</span>
              <span className="queue-meta">
                <span className={`badge risk-${item.vignette.risk}`}>{item.vignette.risk} risk</span>
                <span className={`badge decision-${item.decision}`}>{item.decision}</span>
                {item.grounding.blocksApproval && <span className="badge blocked">grounding blocked</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
