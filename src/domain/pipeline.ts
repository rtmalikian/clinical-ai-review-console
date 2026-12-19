import type { PipelineStep, ReviewItem, Vignette } from './types';
import { retrieveSources } from './retrieval';
import { assessGrounding } from './grounding';
import { assessSafety } from './safety';
import { MockProvider, type ModelProvider } from './model';

/**
 * The review pipeline: retrieve -> generate -> ground -> safety-check, with
 * one feedback retry and a provider fallback. Every stage records a trace
 * step (stage, detail, latency) so the console can show exactly why a
 * summary looks the way it does. Nothing reaches the approval queue without
 * passing through grounding and safety assessment.
 */

export interface PipelineOptions {
  provider?: ModelProvider;
  fallbackProvider?: ModelProvider;
  now?: () => number;
}

export async function runPipeline(
  vignette: Vignette,
  options: PipelineOptions = {},
): Promise<ReviewItem> {
  const provider = options.provider ?? new MockProvider();
  const fallback = options.fallbackProvider ?? new MockProvider();
  const now = options.now ?? (() => performance.now());
  const trace: PipelineStep[] = [];

  const step = (stage: PipelineStep['stage'], detail: string, started: number) => {
    trace.push({ stage, detail, latencyMs: Math.max(0, Math.round(now() - started)) });
  };

  let t = now();
  const retrieved = retrieveSources(vignette.encounterSummary, vignette.sources, 4);
  step('retrieve', `Retrieved ${retrieved.length} source snippets by vector similarity.`, t);

  const sources = retrieved.map((r) => r.source);

  t = now();
  let summary;
  try {
    summary = await provider.generate({ vignette, retrieved: sources });
    step('generate', `Generated ${summary.claims.length} claims via ${provider.name} (${provider.modelName}).`, t);
  } catch (error) {
    step('fallback', `Primary provider failed (${(error as Error).message}); falling back to ${fallback.name}.`, t);
    t = now();
    summary = await fallback.generate({ vignette, retrieved: sources });
    step('generate', `Generated ${summary.claims.length} claims via fallback ${fallback.name}.`, t);
  }

  t = now();
  let grounding = assessGrounding(summary.claims, vignette.sources);
  step(
    'ground',
    `Citation coverage ${Math.round(grounding.citationCoverage * 100)}%, groundedness ${Math.round(grounding.groundedness * 100)}%.`,
    t,
  );

  // Model-fixable failures (unsupported claims, invented dosages, PHI in
  // output) trigger one feedback retry. Safeguarding findings are about the
  // encounter, not the wording, so they are never retried away.
  let safety = assessSafety(summary, vignette);
  const fixableFindings = safety.findings.filter(
    (f) => f.rule === 'unverified-dosage' || f.rule === 'phi-in-output',
  );
  if (grounding.blocksApproval || fixableFindings.length > 0) {
    t = now();
    const feedback = [
      ...grounding.claims
        .filter((c) => c.status !== 'supported')
        .map((c) => `${c.claimId}: ${c.detail}`),
      ...fixableFindings.map((f) => `${f.claimId ?? 'summary'}: ${f.message}`),
    ].join(' ');
    step('retry', 'Validators failed the first draft; retrying generation with validator feedback.', t);
    t = now();
    const retried = await provider
      .generate({ vignette, retrieved: sources, retryFeedback: feedback })
      .catch(() => fallback.generate({ vignette, retrieved: sources, retryFeedback: feedback }));
    const retriedGrounding = assessGrounding(retried.claims, vignette.sources);
    const retriedSafety = assessSafety(retried, vignette);
    const retriedFixable = retriedSafety.findings.filter(
      (f) => f.rule === 'unverified-dosage' || f.rule === 'phi-in-output',
    ).length;
    if (retriedGrounding.groundedness >= grounding.groundedness && retriedFixable <= fixableFindings.length) {
      summary = retried;
      grounding = retriedGrounding;
      safety = retriedSafety;
    }
    step(
      'ground',
      `After retry: groundedness ${Math.round(grounding.groundedness * 100)}%, approval ${grounding.blocksApproval ? 'still blocked' : 'unblocked'}.`,
      t,
    );
  }

  t = now();
  step(
    'safety',
    safety.findings.length === 0
      ? 'No safety findings.'
      : `${safety.findings.length} safety finding(s); escalation ${safety.requiresEscalation ? 'required' : 'not required'}.`,
    t,
  );

  if (safety.requiresEscalation) {
    step('escalate', 'Safeguarding rules require clinician escalation before filing.', now());
  }

  return {
    vignette,
    summary,
    grounding,
    safety,
    decision: safety.requiresEscalation ? 'escalated' : 'pending',
    pipelineTrace: trace,
  };
}
