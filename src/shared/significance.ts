import type { DialogNode, Effect, EffectKind } from "./schema.ts";

/** Effects with consequences; "story" and "other" are scripted plumbing. "How to read this"
 * (components/Legend.tsx) describes this rule in words: keep the two in step. */
const SIGNIFICANT_KINDS = new Set<EffectKind>([
  "achievement",
  "soul",
  "companion",
  "flag",
  "quest",
  "item",
  "pf",
  "reputation",
  "combat",
]);

export function isSignificantEffect(effect: Effect): boolean {
  return SIGNIFICANT_KINDS.has(effect.kind);
}

export function isSignificantNode(node: DialogNode): boolean {
  if (node.kind === "check") return true;
  if (node.kind !== "answer" && node.kind !== "cue") return false;
  if (node.soul) return true;
  if (node.kind === "answer" && node.remembered) return true;
  return node.fx?.some(isSignificantEffect) ?? false;
}
