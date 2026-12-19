# Clinical AI Review Console

A clinician-in-the-loop web console for reviewing LLM-generated clinical summaries **before** they reach a chart. Every generated claim must be grounded in a cited source snippet, deterministic safety validators run before approval is even possible, and every reviewer decision is written to a tamper-evident, hash-chained audit log.

![Review console screenshot](docs/review-console.png)

The project runs fully offline on synthetic vignettes — no real patient data anywhere — and can be pointed at any OpenAI-compatible model endpoint when you want a live model in the loop.

## Why this exists

Ambient scribes and summarization copilots are shipping into clinics faster than their safety tooling. The failure mode that matters is not a clumsy sentence; it is a confident, uncited claim — a negative troponin that was never resulted, a dosage nobody prescribed, a risk assessment flattened into reassurance. This console is built around that failure mode:

- **Uncited or unsupported claims cannot be approved.** Grounding is computed from the cited source text, not from the model's self-reported confidence.
- **Safety is deterministic and readable.** Dosage verification, certainty-language checks, PHI detection, and safeguarding escalation are plain rules a clinician can audit, not a second black-box model.
- **The human decision is the product.** Approve / edit / escalate is a first-class workflow, and every decision is hash-chained so history cannot be quietly rewritten.

## Architecture

```
Encounter sources ──► Retrieval ──► Model provider ──► Schema validation (zod)
 (synthetic notes,     (vector        (mock offline /     │
  labs, plans)          similarity)    OpenAI-compatible) ▼
                                              Grounding assessment
                                              (citation enforcement)
                                                        │
                                                        ▼
                                              Safety validators
                                              (dosage, PHI, certainty,
                                               safeguarding escalation)
                                                        │
                                     ┌──────────────────┴──────────────────┐
                                     │ model-fixable failure?                │
                                     │ retry once with validator feedback    │
                                     └──────────────────┬──────────────────┘
                                                        ▼
                                              Review queue (React)
                                              approve / edit / escalate
                                                        │
                                                        ▼
                                              Hash-chained audit log
                                              (PHI-redacted, verifiable)
```

| Layer | Implementation | Notes |
| --- | --- | --- |
| Retrieval | Hashed token-vector embeddings + cosine ranking (`src/domain/retrieval.ts`) | Deterministic stand-in for a dense embedding model; the ranking interface mirrors a vector store, so a hosted embedder drops in without pipeline changes. |
| Model | `ModelProvider` contract with a deterministic offline mock and an OpenAI-compatible chat-completions client (`src/domain/model.ts`) | All output is parsed through a zod schema; malformed output is a pipeline failure, never rendered. Provider failure falls back to the mock. |
| Structured extraction | Problems / medications / follow-ups extracted alongside prose claims, schema-validated | Free text is never the only output. |
| Grounding | Per-claim citation enforcement (`src/domain/grounding.ts`) | Missing citations, unknown citation ids, and low content-overlap citations are all "unsupported" and block approval. |
| Safety | Deterministic validators (`src/domain/safety.ts`) | Unverified dosages, PHI in output, absolute-certainty language, self-harm and acute-presentation safeguarding escalation. |
| Agent loop | Retrieve → generate → validate → ground → safety, with one feedback retry (`src/domain/pipeline.ts`) | Model-fixable failures retry with validator feedback; safeguarding findings are never retried away. Every stage records latency and detail in a visible trace. |
| Human-in-the-loop | React review queue with approve / edit / escalate, validated edit form, blocked-approval explanations (`src/components/`) | Reviewer edits and notes are captured and audited. |
| Audit | Hash-chained log with PHI redaction before hashing (`src/domain/audit.ts`) | `verifyChain` detects edits and deletions at the tampered index. |
| Evals | Scored harness over clean + hallucination-injected model modes (`src/domain/evals.ts`, `scripts/run-evals.ts`) | Groundedness, citation coverage, escalation accuracy, and trap-claim catch rate with enforced thresholds. |

### The noisy-model demo

Each synthetic vignette carries "trap" claims a hallucinating model might invent (a ruled-out MI, a doubled dose, an antibiotic for a viral illness). Toggle **"Simulate hallucinating model"** in the UI and the mock injects them; watch the grounding and safety layers reject the first draft, retry with feedback, and recover — or block approval outright. The eval harness scores exactly this behavior.

## Eval results

`npm run eval` runs the full pipeline over 6 vignettes × 2 model modes (clean and trap-injected):

```
mean groundedness     100.0%  (bar 90.0%)
mean citation cover.  100.0%  (bar 95.0%)
escalation accuracy   100.0%  (bar 100.0%)
trap catch rate       100.0%  (bar 100.0%)
EVALS PASS
```

Escalation accuracy is exact on this set: the chest-pain and low-mood vignettes escalate, the four routine vignettes do not, in both model modes. The eval dashboard view in the app renders the same report.

## Running it

Requirements: Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest + Testing Library (30 tests)
npm run eval       # scored eval harness, exits non-zero below thresholds
npm run build      # type-check + production build
```

### Using a live model (optional)

Copy `.env.example` to `.env` and set an OpenAI-compatible endpoint:

```bash
VITE_MODEL_BASE_URL=https://your-endpoint.example/v1
VITE_MODEL_API_KEY=...
VITE_MODEL_NAME=your-model
```

The provider prompts for JSON matching the summary schema, validates the response with zod, and falls back to the offline mock if the endpoint errors or returns invalid output. Without these variables the console is fully offline and deterministic, which is also how the tests and evals run.

## Tests

30 tests across 6 files:

- `grounding.test.ts` — supported / missing / unknown / hallucinated citations, approval blocking
- `safety.test.ts` — safeguarding escalation, dosage verification, certainty language, PHI detection and redaction
- `audit.test.ts` — chain verification, tamper and deletion detection, redaction before hashing
- `pipeline.test.ts` — retrieval ranking, schema rejection, retry recovery, provider fallback
- `evals.test.ts` — all thresholds enforced, exact escalation behavior
- `ReviewPanel.test.tsx` — approval gating in the UI, blocked-approval messaging, edit-form validation, escalation action

## Tech stack

React 19 + TypeScript (strict) + Vite. State via a typed reducer and custom hook (`useReviewQueue`); view routing via accessible tabs; forms with validation and ARIA error wiring; Vitest + Testing Library + user-event; zod for runtime schema validation.

## Scope and limits

This is a demonstration and evaluation system on synthetic data, not a medical device and not connected to any EHR. The grounding score is lexical-overlap based — deliberately transparent and testable; a production deployment would pair it with entailment models and clinician-calibrated thresholds, which the eval harness is structured to measure. The audit hash is a synchronous FNV-1a construction so the chain behaves identically in browser, tests, and CLI; production would use SHA-256 with server-side anchoring.

## License

MIT
