import type { ChapterDigest } from "../journal/digest.ts";
import { costOf, estimateTokens, type ModelId, type Usage } from "./models.ts";
import { context, type Mode, MODES, PROMPT_VERSION, type Recap, RULES } from "./prompts.ts";

/** A unit of writing: a chapter, or a part of a chapter too long for one request. */
export interface Part {
  key: string;
  label: string;
  chapter: string;
  digest: string;
  current: boolean;
}

export interface Piece {
  /** Of the context it was written from; a different hash now means the journal moved on. */
  hash: string;
  text: string;
  model: ModelId;
  usage: Usage;
  cost: number;
  finish: "stop" | "length";
  at: string;
  tweak?: string;
}

export type Pieces = Record<string, Piece>;

/** Where a piece is written for: a part, or the whole journal (the overview). */
export type Target = { part: number; mode: Exclude<Mode, "overview"> } | { mode: "overview" };

export function partsOf(digests: ChapterDigest[]): Part[] {
  return digests.flatMap((d) =>
    d.parts.map((digest, i) => ({
      key: d.parts.length > 1 ? `${d.name}#${i + 1}` : d.name,
      label: d.parts.length > 1 ? `${d.name}, part ${i + 1}` : d.name,
      chapter: d.name,
      digest,
      current: d.current && i === d.parts.length - 1,
    })),
  );
}

export const pieceKey = (parts: Part[], target: Target) =>
  target.mode === "overview" ? "journal|overview" : `${parts[target.part].key}|${target.mode}`;

/** A fast string hash (cyrb53); it only has to tell inputs apart, not resist tampering. */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** The recaps written so far for the parts before `upTo`, as the story so far. */
function earlierRecaps(parts: Part[], upTo: number, pieces: Pieces): Recap[] {
  return parts.slice(0, upTo).flatMap((p) => {
    const recap = pieces[`${p.key}|recap`];
    return recap ? [{ label: p.label, text: recap.text }] : [];
  });
}

export function contextFor(sheet: string, parts: Part[], target: Target, pieces: Pieces): string {
  if (target.mode === "overview") return context(sheet, earlierRecaps(parts, parts.length, pieces));
  const part = parts[target.part];
  return context(sheet, earlierRecaps(parts, target.part, pieces), part);
}

export const hashOf = (contextText: string) => hashText(`${PROMPT_VERSION}\n${contextText}`);

export type Freshness = "missing" | "stale" | "fresh";

export function freshness(sheet: string, parts: Part[], target: Target, pieces: Pieces): Freshness {
  const piece = pieces[pieceKey(parts, target)];
  if (!piece) return "missing";
  return piece.hash === hashOf(contextFor(sheet, parts, target, pieces)) ? "fresh" : "stale";
}

/**
 * The recaps to write before `target`, in order. Every piece reads the recaps of the parts
 * before it, so from the first recap that's missing or out of date, all later ones are too.
 */
export function recapsNeeded(
  sheet: string,
  parts: Part[],
  target: Target,
  pieces: Pieces,
): number[] {
  const upTo = target.mode === "overview" ? parts.length : target.part;
  for (let i = 0; i < upTo; i++) {
    if (freshness(sheet, parts, { part: i, mode: "recap" }, pieces) !== "fresh") {
      return Array.from({ length: upTo - i }, (_, k) => i + k);
    }
  }
  return [];
}

/** Rough output, thinking included: about 1.4 tokens a word plus room for the effort level. */
const outputTokens = (mode: Mode) =>
  Math.round(MODES[mode].words * 1.4) + (MODES[mode].effort === "low" ? 500 : 1500);

/** Recaps not written yet still go into later contexts; count them at their asked length. */
const RECAP_TOKENS = Math.round(MODES.recap.words * 1.4);

/** What writing `target` would cost, including any recaps it needs first; no cache assumed. */
export function estimate(
  model: ModelId,
  sheet: string,
  parts: Part[],
  target: Target,
  pieces: Pieces,
): { cost: number; requests: number } {
  const steps: Target[] = [
    ...recapsNeeded(sheet, parts, target, pieces).map((part) => ({ part, mode: "recap" as const })),
    target,
  ];
  let cost = 0;
  steps.forEach((step, i) => {
    const input =
      estimateTokens(RULES + contextFor(sheet, parts, step, pieces)) +
      // Roughly, the recaps this run writes first: missing ones aren't in the stored context yet.
      i * RECAP_TOKENS +
      200;
    cost += costOf(model, { input, output: outputTokens(step.mode), cacheRead: 0, cacheWrite: 0 });
  });
  return { cost, requests: steps.length };
}
