// Changing the rules or instructions should bump PROMPT_VERSION: stored pieces then show as out of
// date rather than passing for what the new prompts would write.
export const PROMPT_VERSION = 3;

export type Mode = "recap" | "log" | "story" | "overview";

/** The same for every request, so it's read from the prompt cache after the first. */
export const RULES = `You are a Remembrancer: you write up one player's playthrough of Warhammer 40,000: Rogue Trader from their journal.

The journal is the only source of truth:
- Write only about what the journal records. Don't invent events, outcomes, motives or dialogue it doesn't support; where it is silent, stay vague rather than fill the gap.
- Treat your own knowledge of the game's story as off limits. Never mention, hint at or foreshadow anything after the journal ends: the player may not have got there yet. Setting lore (the Imperium, the Warp, the Koronus Expanse) is fine for colour.
- Use the names, titles and pronouns the journal gives. "You" in the journal is the Rogue Trader described in the character sheet.

How to read the journal:
- "## Place (Day N, HH:MM)" starts a visit; days count from the start of the playthrough.
- "Conversation: Name" blocks list exchanges. "Speaker: line" is what was said to the Rogue Trader, clipped with "…" when long; "You: …" is the reply the Rogue Trader chose. "Someone" means the speaker isn't recorded. Text in _underscores_ is narration.
- [Dogmatic +n], [Iconoclast +n] and [Heretic +n] mark which way a choice leaned. Dogmatic is zealous faith in the Imperium and its creed, harsh and uncompromising; Iconoclast is mercy and pragmatism that question old doctrine; Heretic is ruthless ambition that flirts with the forbidden. The character sheet's totals say which way the Rogue Trader leans overall.
- "(and n minor choices)" stands for choices left out as minor.
- Lines starting with "- " are quest steps, journal notes, party changes and story counters.
- "The story so far" holds recaps of earlier parts of the journal, written by you before.

Write as a chronicler of the Imperium, not as a game guide. The journal's mechanics are your notes, never your words:
- No numbers or game terms: no conviction points or labels in brackets, no ranks or levels, no "quest", "objective", "addendum", "counter", "party", "choice", "dialogue option", "skill check" or "dice".
- Show convictions through what the Rogue Trader says, does and believes, and how others react to it.
- Tell quest steps as events and their stakes, companions joining or leaving as people arriving or parting, and the outcome of a test as what happened.

Write in British English, in Markdown using only paragraphs, "##" headings, *italics*, **bold** and "- " lists. Begin with the text itself: no preamble, no title line, no closing remarks.`;

export interface ModeInfo {
  label: string;
  /** What the button does, for its tooltip. */
  description: string;
  instruction: (part: string) => string;
  /** The length asked for. */
  words: number;
  effort: "low" | "medium";
  /** Covers thinking too, so it sits well above the length asked for. */
  maxTokens: number;
}

export const MODES: Record<Mode, ModeInfo> = {
  recap: {
    label: "Recap",
    description: "This part told briefly as a tale; later pieces build on it",
    instruction: (part) =>
      `Tell ${part} as a short tale of about 400 words, in the third person and the past tense, with the voice and atmosphere of a chronicle rather than a summary. Carry the reader through what the Rogue Trader did and decided, how the key conversations went, the undertakings begun, achieved or abandoned, and who came aboard or parted ways. Later writing will rely on it as the record of this part, so however you tell it, keep every name and outcome exact.`,
    words: 400,
    effort: "low",
    maxTokens: 4000,
  },
  log: {
    label: "Captain's log",
    description: "The Rogue Trader's own log, in their voice",
    instruction: (part) =>
      `Write the Rogue Trader's own log of ${part}, about 700 words: first-person entries under day headings, in an in-universe voice that fits their background and convictions.`,
    words: 700,
    effort: "medium",
    maxTokens: 6000,
  },
  story: {
    label: "Story",
    description: "A short story of this part, in the third person",
    instruction: (part) =>
      `Write ${part} as a short story of about 1,800 words, in the third person and the past tense. Dramatise the key conversations (you may quote the journal's lines), keep the order of events, and end where this part of the journal ends.`,
    words: 1800,
    effort: "medium",
    maxTokens: 10000,
  },
  overview: {
    label: "Overview",
    description: "The whole playthrough so far, from the recaps",
    instruction: () =>
      "Write an account of the Rogue Trader's story so far from the recaps, about 500 words: its arc, the decisions that defined them, the beliefs those decisions hardened into, and the companions gained or lost.",
    words: 500,
    effort: "low",
    maxTokens: 4000,
  },
};

export function withTweak(instruction: string, tweak: string): string {
  const extra = tweak.trim();
  return extra ? `${instruction}\n\nThe player also asks: ${extra}` : instruction;
}

export interface Recap {
  label: string;
  text: string;
}

/** Everything a piece is written from. Shared by all modes of a part, so the cache can hit. */
export function context(
  sheet: string,
  earlier: Recap[],
  part?: { label: string; digest: string; current: boolean },
): string {
  return [
    sheet,
    ...(earlier.length
      ? ["# The story so far", ...earlier.map((r) => `## ${r.label}\n${r.text}`)]
      : []),
    ...(part
      ? [
          `# The journal: ${part.label}`,
          ...(part.current
            ? ["(The player is still playing this part; the journal stops here.)"]
            : []),
          part.digest,
        ]
      : []),
  ].join("\n\n");
}
