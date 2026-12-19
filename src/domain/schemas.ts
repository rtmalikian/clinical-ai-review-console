import { z } from 'zod';

/**
 * The contract every model response must satisfy before a human ever sees it.
 * Free-text model output is never rendered directly: it is parsed into this
 * schema, and a parse failure is a pipeline failure state, not a UI fallback.
 */
export const claimSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(8).max(600),
  citations: z.array(z.string().min(1)).max(6),
  confidence: z.number().min(0).max(1),
});

export const generatedSummarySchema = z.object({
  vignetteId: z.string().min(1),
  headline: z.string().min(4).max(160),
  claims: z.array(claimSchema).min(1).max(12),
  extraction: z.object({
    problems: z.array(z.string().min(1)).max(12),
    medications: z.array(z.string().min(1)).max(12),
    followUps: z.array(z.string().min(1)).max(12),
  }),
  modelName: z.string().min(1),
  providerName: z.string().min(1),
});

export type GeneratedSummaryInput = z.infer<typeof generatedSummarySchema>;

export interface SchemaValidation {
  ok: boolean;
  errors: string[];
  value?: GeneratedSummaryInput;
}

export function validateSummary(raw: unknown): SchemaValidation {
  const parsed = generatedSummarySchema.safeParse(raw);
  if (parsed.success) {
    return { ok: true, errors: [], value: parsed.data };
  }
  return {
    ok: false,
    errors: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
  };
}
