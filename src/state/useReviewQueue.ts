import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { AuditEntry, ReviewDecision, ReviewItem } from '../domain/types';
import { VIGNETTES } from '../data/vignettes';
import { runPipeline } from '../domain/pipeline';
import { MockProvider, providerFromEnv } from '../domain/model';
import { appendAudit } from '../domain/audit';

export type QueueStatus = 'loading' | 'ready' | 'error';

interface QueueState {
  items: ReviewItem[];
  audit: AuditEntry[];
}

type QueueAction =
  | { type: 'loaded'; items: ReviewItem[]; audit: AuditEntry[] }
  | {
      type: 'decide';
      vignetteId: string;
      decision: Exclude<ReviewDecision, 'pending'>;
      editedText?: string;
      reviewerNote?: string;
    };

function reducer(state: QueueState, action: QueueAction): QueueState {
  switch (action.type) {
    case 'loaded':
      return { items: action.items, audit: action.audit };
    case 'decide': {
      const items = state.items.map((item) =>
        item.vignette.id === action.vignetteId
          ? { ...item, decision: action.decision, editedText: action.editedText, reviewerNote: action.reviewerNote }
          : item,
      );
      const audit = appendAudit(state.audit, {
        timestamp: new Date().toISOString(),
        actor: 'reviewer',
        action: `review.${action.decision}`,
        subjectId: action.vignetteId,
        detail:
          action.decision === 'edited'
            ? `Reviewer edited summary text (${(action.editedText ?? '').length} chars). ${action.reviewerNote ?? ''}`.trim()
            : `Reviewer marked summary ${action.decision}. ${action.reviewerNote ?? ''}`.trim(),
      });
      return { items, audit };
    }
  }
}

export function useReviewQueue() {
  const [state, dispatch] = useReducer(reducer, { items: [], audit: [] });
  const [status, setStatus] = useState<QueueStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noisyMode, setNoisyMode] = useState(false);

  const load = useCallback(async (noisy: boolean) => {
    setStatus('loading');
    setError(null);
    try {
      const provider = noisy ? new MockProvider(true) : providerFromEnv(import.meta.env);
      const items: ReviewItem[] = [];
      let audit: AuditEntry[] = [];
      for (const vignette of VIGNETTES) {
        const item = await runPipeline(vignette, { provider, fallbackProvider: new MockProvider(noisy) });
        items.push(item);
        audit = appendAudit(audit, {
          timestamp: new Date().toISOString(),
          actor: 'system',
          action: 'pipeline.completed',
          subjectId: vignette.id,
          detail: `Groundedness ${Math.round(item.grounding.groundedness * 100)}%, citation coverage ${Math.round(item.grounding.citationCoverage * 100)}%, decision ${item.decision}.`,
        });
      }
      dispatch({ type: 'loaded', items, audit });
      setSelectedId((prev) => prev ?? items[0]?.vignette.id ?? null);
      setStatus('ready');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to build the review queue.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load(noisyMode);
  }, [load, noisyMode]);

  const selected = useMemo(
    () => state.items.find((i) => i.vignette.id === selectedId) ?? state.items[0],
    [state.items, selectedId],
  );

  const decide = useCallback(
    (vignetteId: string, decision: Exclude<ReviewDecision, 'pending'>, editedText?: string, reviewerNote?: string) => {
      dispatch({ type: 'decide', vignetteId, decision, editedText, reviewerNote });
    },
    [],
  );

  return {
    status,
    error,
    items: state.items,
    audit: state.audit,
    selected,
    select: setSelectedId,
    decide,
    noisyMode,
    setNoisyMode,
    reload: () => void load(noisyMode),
  };
}
