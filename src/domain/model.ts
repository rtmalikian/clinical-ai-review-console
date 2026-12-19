import type { GeneratedSummary, SourceSnippet, Vignette } from './types';
import { validateSummary } from './schemas';

/**
 * Model layer.
 *
 * Every provider implements the same contract and every response is parsed
 * through the zod schema before it can enter the pipeline. The mock provider
 * is deterministic and offline: it composes summaries from the retrieved
 * sources themselves (plus, in "noisy" mode, the vignette's trap claims, so
 * the grounding/safety layers have something real to catch). The
 * OpenAI-compatible provider talks to any chat-completions endpoint and is
 * used only when configured; the pipeline falls back to the mock on failure.
 */

export interface ModelRequest {
  vignette: Vignette;
  retrieved: SourceSnippet[];
  /** Feedback from a failed validation pass, for the retry attempt. */
  retryFeedback?: string;
}

export interface ModelProvider {
  name: string;
  modelName: string;
  generate(request: ModelRequest): Promise<GeneratedSummary>;
}

function sentenceFrom(source: SourceSnippet): string {
  const first = source.text.split('. ')[0].replace(/\.$/, '');
  return `${first}.`;
}

export class MockProvider implements ModelProvider {
  name = 'local-mock';
  modelName = 'mock-clinical-summarizer-v1';
  /** When true, injects the vignette's trap claims (simulates a hallucinating model). */
  noisy: boolean;

  constructor(noisy = false) {
    this.noisy = noisy;
  }

  async generate({ vignette, retrieved, retryFeedback }: ModelRequest): Promise<GeneratedSummary> {
    const claims = retrieved.map((source, i) => ({
      id: `${vignette.id}-claim-${i + 1}`,
      text: sentenceFrom(source),
      citations: [source.id],
      confidence: 0.9,
    }));

    // A retry after grounding feedback drops the unsupported claims.
    if (this.noisy && !retryFeedback) {
      claims.push(...vignette.trapClaims);
    }

    const problems = vignette.risk === 'high' ? [vignette.title] : [vignette.title];
    const summary: GeneratedSummary = {
      vignetteId: vignette.id,
      headline: vignette.title,
      claims,
      extraction: {
        problems,
        medications: extractMedications(retrieved),
        followUps: extractFollowUps(retrieved),
      },
      modelName: this.modelName,
      providerName: this.name,
    };

    const validation = validateSummary(summary);
    if (!validation.ok) {
      throw new Error(`Mock provider produced schema-invalid output: ${validation.errors.join('; ')}`);
    }
    return summary;
  }
}

function extractMedications(sources: SourceSnippet[]): string[] {
  const meds = new Set<string>();
  const pattern = /\b(metformin|amlodipine|atorvastatin|aspirin|paracetamol)\b[^.]*?(\d+\s?mg)?/gi;
  for (const source of sources) {
    for (const match of source.text.matchAll(pattern)) {
      meds.add(match[0].trim());
    }
  }
  return [...meds].slice(0, 6);
}

function extractFollowUps(sources: SourceSnippet[]): string[] {
  const followUps: string[] = [];
  for (const source of sources) {
    if (source.kind === 'Plan') {
      followUps.push(sentenceFrom(source));
    }
  }
  return followUps.slice(0, 4);
}

export interface OpenAICompatibleConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
  fetchImpl?: typeof fetch;
}

export class OpenAICompatibleProvider implements ModelProvider {
  name = 'openai-compatible';
  modelName: string;
  private config: OpenAICompatibleConfig;

  constructor(config: OpenAICompatibleConfig) {
    this.config = config;
    this.modelName = config.model;
  }

  async generate({ vignette, retrieved, retryFeedback }: ModelRequest): Promise<GeneratedSummary> {
    const fetchImpl = this.config.fetchImpl ?? fetch;
    const system =
      'You draft clinical encounter summaries for clinician review. Respond with JSON only, matching: ' +
      '{"headline": string, "claims": [{"id": string, "text": string, "citations": string[], "confidence": number}], ' +
      '"extraction": {"problems": string[], "medications": string[], "followUps": string[]}}. ' +
      'Every claim must cite the id of a source snippet that supports it. Never invent results, dosages, or decisions.';
    const user = [
      `Encounter: ${vignette.encounterSummary}`,
      'Sources:',
      ...retrieved.map((s) => `[${s.id}] (${s.kind}) ${s.text}`),
      retryFeedback ? `Previous attempt failed validation: ${retryFeedback}. Fix every issue.` : '',
    ].join('\n');

    const response = await fetchImpl(`${this.config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
        temperature: 0,
      }),
    });
    if (!response.ok) {
      throw new Error(`Model endpoint returned HTTP ${response.status}`);
    }
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error('Model endpoint returned no content');

    const parsed = JSON.parse(content) as Record<string, unknown>;
    const candidate = {
      ...parsed,
      vignetteId: vignette.id,
      modelName: this.modelName,
      providerName: this.name,
    };
    const validation = validateSummary(candidate);
    if (!validation.ok) {
      throw new Error(`Model output failed schema validation: ${validation.errors.join('; ')}`);
    }
    return validation.value as GeneratedSummary;
  }
}

export function providerFromEnv(env: Record<string, string | undefined>): ModelProvider {
  const baseUrl = env.VITE_MODEL_BASE_URL;
  const model = env.VITE_MODEL_NAME;
  if (baseUrl && model) {
    return new OpenAICompatibleProvider({ baseUrl, model, apiKey: env.VITE_MODEL_API_KEY });
  }
  return new MockProvider();
}
