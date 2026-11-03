import { describe, expect, it } from "vite-plus/test";
import type { ChapterDigest } from "../journal/digest.ts";
import { formatTokens } from "./models.ts";
import {
  contextFor,
  freshness,
  hashOf,
  type Part,
  partsOf,
  type Piece,
  pieceKey,
  type Pieces,
  recapsNeeded,
} from "./plan.ts";
import { context, withTweak } from "./prompts.ts";

const digests: ChapterDigest[] = [
  { name: "Prologue", current: false, parts: ["## Bridge\nprologue events"] },
  {
    name: "Chapter 1",
    current: false,
    parts: ["## Rykad\nfirst half", "## Footfall\nsecond half"],
  },
  { name: "Chapter 2", current: true, parts: ["## Dargonus\nongoing"] },
];
const parts = partsOf(digests);
const sheet = "# Aldric, the Rogue Trader";

const piece = (hash: string, text = "recap text"): Piece => ({
  hash,
  text,
  model: "claude-sonnet-5-5",
  usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  finish: "stop",
  at: "2026-11-03T00:00:00Z",
});

/** Recaps written in order for the first `count` parts, each from its then-current context. */
function recapsUpTo(count: number): Pieces {
  let pieces: Pieces = {};
  for (let i = 0; i < count; i++) {
    const target = { part: i, mode: "recap" as const };
    const hash = hashOf(contextFor(sheet, parts, target, pieces));
    pieces = { ...pieces, [pieceKey(parts, target)]: piece(hash, `recap ${i}`) };
  }
  return pieces;
}

describe("partsOf", () => {
  it("makes one part per chapter, and numbered parts for split chapters", () => {
    expect(parts.map((p: Part) => [p.key, p.label, p.current])).toEqual([
      ["Prologue", "Prologue", false],
      ["Chapter 1#1", "Chapter 1, part 1", false],
      ["Chapter 1#2", "Chapter 1, part 2", false],
      ["Chapter 2", "Chapter 2", true],
    ]);
  });
});

describe("contexts", () => {
  it("give a part the recaps before it as the story so far, and its own journal", () => {
    const pieces = recapsUpTo(2);
    const text = contextFor(sheet, parts, { part: 2, mode: "story" }, pieces);
    expect(text).toContain("# The story so far");
    expect(text).toContain("## Prologue\nrecap 0");
    expect(text).toContain("## Chapter 1, part 1\nrecap 1");
    expect(text).toContain("# The journal: Chapter 1, part 2\n\n## Footfall");
    expect(text).not.toContain("first half");
  });

  it("note that the current part is still being played", () => {
    expect(contextFor(sheet, parts, { part: 3, mode: "recap" }, {})).toContain(
      "still playing this part",
    );
  });

  it("are the same for every mode of a part, so the prompt cache can be reused", () => {
    const pieces = recapsUpTo(3);
    const recap = contextFor(sheet, parts, { part: 3, mode: "recap" }, pieces);
    expect(contextFor(sheet, parts, { part: 3, mode: "story" }, pieces)).toBe(recap);
    expect(contextFor(sheet, parts, { part: 3, mode: "log" }, pieces)).toBe(recap);
  });

  it("give the overview every recap and no journal", () => {
    const text = contextFor(sheet, parts, { mode: "overview" }, recapsUpTo(4));
    expect(text).toContain("recap 3");
    expect(text).not.toContain("# The journal");
  });
});

describe("freshness", () => {
  it("is missing, fresh, or stale once the journal changes", () => {
    const target = { part: 0, mode: "recap" as const };
    expect(freshness(sheet, parts, target, {})).toBe("missing");
    const pieces = recapsUpTo(1);
    expect(freshness(sheet, parts, target, pieces)).toBe("fresh");
    const grown = partsOf([{ ...digests[0], parts: ["## Bridge\nprologue events, and more"] }]);
    expect(freshness(sheet, grown, target, pieces)).toBe("stale");
  });

  it("goes stale downstream when an earlier recap is rewritten", () => {
    const pieces = recapsUpTo(3);
    const rewritten = { ...pieces, "Prologue|recap": { ...pieces["Prologue|recap"], text: "new" } };
    expect(freshness(sheet, parts, { part: 1, mode: "recap" }, pieces)).toBe("fresh");
    expect(freshness(sheet, parts, { part: 1, mode: "recap" }, rewritten)).toBe("stale");
  });
});

describe("recapsNeeded", () => {
  it("lists nothing when every earlier recap is fresh", () => {
    expect(recapsNeeded(sheet, parts, { part: 3, mode: "story" }, recapsUpTo(3))).toEqual([]);
  });

  it("lists every earlier recap when none is written yet", () => {
    expect(recapsNeeded(sheet, parts, { part: 0, mode: "story" }, {})).toEqual([]);
    expect(recapsNeeded(sheet, parts, { part: 3, mode: "story" }, {})).toEqual([0, 1, 2]);
  });

  it("lists every recap from the first missing one, since later ones read it", () => {
    const pieces = recapsUpTo(3);
    const { ["Chapter 1#1|recap"]: _gone, ...withGap } = pieces;
    expect(recapsNeeded(sheet, parts, { part: 3, mode: "story" }, withGap)).toEqual([1, 2]);
  });

  it("needs all recaps, including the current part's, for the overview", () => {
    expect(recapsNeeded(sheet, parts, { mode: "overview" }, recapsUpTo(3))).toEqual([3]);
  });
});

describe("formatTokens", () => {
  it("shows small counts whole and large ones in thousands", () => {
    expect([formatTokens(950), formatTokens(1234), formatTokens(12_345)]).toEqual([
      "950",
      "1.2k",
      "12k",
    ]);
  });
});

describe("prompts", () => {
  it("add the player's request only when there is one", () => {
    expect(withTweak("Write.", "  ")).toBe("Write.");
    expect(withTweak("Write.", "as a memoir")).toBe("Write.\n\nThe player also asks: as a memoir");
  });

  it("leave out the story so far when there's none", () => {
    expect(context(sheet, [])).toBe(sheet);
  });
});
