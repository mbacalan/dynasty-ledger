export const MODELS = [
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    note: "Strong writing; a good balance of quality and usage",
    fallback: true,
  },
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    note: "The best prose; uses about twice as much",
    fallback: true,
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    note: "The lightest; fine for recaps, flatter for stories",
    // Haiku has no server-side refusal fallback.
    fallback: false,
  },
] as const satisfies ReadonlyArray<{ id: string; label: string; note: string; fallback: boolean }>;

export type ModelId = (typeof MODELS)[number]["id"];
export type Model = (typeof MODELS)[number];

export const DEFAULT_MODEL: ModelId = "claude-sonnet-5-5";

export const modelById = (id: ModelId): Model => MODELS.find((m) => m.id === id) ?? MODELS[0];

export const isModelId = (id: string): id is ModelId => MODELS.some((m) => m.id === id);

/** Token counts Anthropic reported for a request. */
export interface Usage {
  /** All input, including what was read from or written to the cache. */
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** Journal text runs at about 3.5 characters per token (measured on the test save). */
export const estimateTokens = (text: string) => Math.ceil(text.length / 3.5);

export function formatTokens(n: number): string {
  return n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`;
}
