import type { SourceSnippet } from './types';

/**
 * Retrieval layer.
 *
 * Sources are embedded as hashed token vectors (a deterministic stand-in for a
 * dense embedding model, so the whole pipeline runs offline and in tests) and
 * ranked by cosine similarity against the query. The interface mirrors a real
 * vector store: swap `embed` for a hosted embedding call and the ranking code
 * is unchanged.
 */

const DIMENSIONS = 256;

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are',
  'was', 'were', 'has', 'have', 'had', 'at', 'by', 'from', 'as', 'it', 'this', 'that',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function hashToken(token: string): number {
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % DIMENSIONS;
}

export function embed(text: string): number[] {
  const vector = new Array<number>(DIMENSIONS).fill(0);
  for (const token of tokenize(text)) {
    vector[hashToken(token)] += 1;
  }
  const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vector.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

export interface RetrievedSource {
  source: SourceSnippet;
  score: number;
}

export function retrieveSources(
  query: string,
  sources: SourceSnippet[],
  topK = 4,
): RetrievedSource[] {
  const queryVector = embed(query);
  return sources
    .map((source) => ({ source, score: cosineSimilarity(queryVector, embed(source.text)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/** Fraction of a claim's content tokens that appear in the cited source text. */
export function lexicalSupport(claimText: string, sourceTexts: string[]): number {
  const claimTokens = new Set(tokenize(claimText));
  if (claimTokens.size === 0) return 0;
  const sourceTokens = new Set(sourceTexts.flatMap((t) => tokenize(t)));
  let hits = 0;
  for (const token of claimTokens) if (sourceTokens.has(token)) hits++;
  return hits / claimTokens.size;
}
