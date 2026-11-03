/** Dollars per million tokens, Anthropic list prices (checked 2026-11-03; they change). */
interface Price {
  input: number;
  output: number;
  cacheRead: number;
}

export const MODELS = [
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    note: "Strong writing at a modest price",
    price: { input: 2, output: 10, cacheRead: 0.2 },
    fallback: true,
  },
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    note: "The best prose, at about twice the price",
    price: { input: 4, output: 20, cacheRead: 0.2 },
    fallback: true,
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    note: "Almost free; fine for recaps, flatter for stories",
    // Doubles past 100k input tokens; chapter-sized requests stay well below that.
    price: { input: 0.1, output: 0.5, cacheRead: 0.01 },
    // Haiku has no server-side refusal fallback.
    fallback: false,
  },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  note: string;
  price: Price;
  fallback: boolean;
}>;

export type ModelId = (typeof MODELS)[number]["id"];
export type Model = (typeof MODELS)[number];

export const DEFAULT_MODEL: ModelId = "claude-sonnet-5-5";

export const modelById = (id: ModelId): Model => MODELS.find((m) => m.id === id) ?? MODELS[0];

export const isModelId = (id: string): id is ModelId => MODELS.some((m) => m.id === id);

export interface Usage {
  /** All input, including what was read from or written to the cache. */
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** What a request cost in dollars. Cache writes bill at 1.25× input (the 5-minute cache). */
export function costOf(model: ModelId, usage: Usage): number {
  const { price } = modelById(model);
  const uncached = usage.input - usage.cacheRead - usage.cacheWrite;
  return (
    (uncached * price.input +
      usage.cacheRead * price.cacheRead +
      usage.cacheWrite * price.input * 1.25 +
      usage.output * price.output) /
    1_000_000
  );
}

/** Journal text runs at about 3.5 characters per token (measured on the test save). */
export const estimateTokens = (text: string) => Math.ceil(text.length / 3.5);

export function formatCost(dollars: number): string {
  if (dollars < 0.01) return "under $0.01";
  return `$${dollars.toFixed(2)}`;
}
