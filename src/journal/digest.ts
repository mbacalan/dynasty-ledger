import type { AtlasIndex, SoulDirection } from "../shared/schema.ts";
import {
  type AreaVisit,
  type Exchange,
  type Journal,
  objectiveText,
  significantOnly,
  type TimelineEntry,
} from "./buildJournal.ts";
import { CONVICTION } from "./intro.ts";
import { journalText, type Who } from "./markdown.ts";
import { gameTime } from "./time.ts";

// The journal condensed for a language model: one digest per chapter, in plain lines without
// the export's Markdown chrome or per-entry times, so a chapter costs a few thousand tokens.

/** Key choices are the significant ones (see significance.ts); "all" keeps every choice. */
export type Detail = "key" | "all";

export interface ChapterDigest {
  name: string;
  /** The chapter the save is in: its digest still grows as the player goes on. */
  current: boolean;
  /** Split at area visits when long, so each part stays a comfortable request. */
  parts: string[];
}

/** Events logged before the prologue's story state starts, if any. */
export const BEFORE_PROLOGUE = "Before the prologue";

/** About 60k tokens at the ~3.5 characters per token measured on journal text. */
export const MAX_PART_CHARS = 210_000;

/** The line a choice answers is context; its opening is enough to place the answer. */
const PROMPT_CHARS = 160;

function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${space > max * 0.6 ? cut.slice(0, space) : cut}…`;
}

const soul = (x: Exchange) =>
  x.answer.soul ? ` [${CONVICTION[x.answer.soul.dir]} +${x.answer.soul.value}]` : "";

function exchange(x: Exchange, who: Who): string[] {
  const answer = `  You: ${journalText(x.answer.text, who)}${soul(x)}`;
  if (!x.prompt) return [answer];
  const speaker = x.prompt.speaker ?? "Someone";
  return [`  ${speaker}: ${clip(journalText(x.prompt.text, who), PROMPT_CHARS)}`, answer];
}

function entry(e: TimelineEntry, atlas: AtlasIndex, who: Who): string[] {
  switch (e.kind) {
    case "conversation":
      return [
        `Conversation: ${atlas.dialogs[e.dialogId]?.name ?? "unnamed"}`,
        ...e.exchanges.flatMap((x) => exchange(x, who)),
        ...(e.omitted
          ? [`  (and ${e.omitted} minor ${e.omitted === 1 ? "choice" : "choices"})`]
          : []),
      ];
    case "milestone":
      if (e.objective?.parent) return [`- Note: ${journalText(objectiveText(e.objective), who)}`];
      return e.objective
        ? [
            `- Objective ${e.state}: ${journalText(objectiveText(e.objective), who)} (${e.quest.title})`,
          ]
        : [`- Quest ${e.state}: ${e.quest.title}`];
    case "companion":
      return [`- ${e.name} ${e.joined ? "joined" : "left"} the party`];
    case "counter":
      return [`- ${e.flag.name}: ${e.value ?? "cleared"}`];
  }
}

function visit(v: AreaVisit, journal: Journal, atlas: AtlasIndex, who: Who): string {
  const fights = v.fights ? `, ${v.fights} ${v.fights === 1 ? "fight" : "fights"}` : "";
  return [
    `## ${v.name} (${gameTime(v.t, journal.start)}${fights})`,
    ...v.entries.flatMap((e) => entry(e, atlas, who)),
  ].join("\n");
}

function split(blocks: string[], maxChars: number): string[] {
  const parts: string[][] = [[]];
  let size = 0;
  for (const block of blocks) {
    const part = parts.at(-1)!;
    // A single visit longer than the limit stays whole: splitting a conversation loses context.
    if (part.length && size + block.length > maxChars) {
      parts.push([block]);
      size = block.length;
    } else {
      part.push(block);
      size += block.length + 2;
    }
  }
  return parts.map((p) => p.join("\n\n"));
}

/** The journal's timeline as one digest per chapter, in the order they were played. */
export function chapterDigests(
  journal: Journal,
  atlas: AtlasIndex,
  who: Who,
  detail: Detail,
  maxChars = MAX_PART_CHARS,
): ChapterDigest[] {
  const source = detail === "key" ? significantOnly(journal) : journal;
  const chapters = new Map<string, string[]>();
  for (const v of source.visits) {
    const name = v.chapter ?? BEFORE_PROLOGUE;
    chapters.set(name, [...(chapters.get(name) ?? []), visit(v, journal, atlas, who)]);
  }
  const names = [...chapters.keys()];
  return names.map((name, i) => ({
    name,
    current: i === names.length - 1,
    parts: split(chapters.get(name)!, maxChars),
  }));
}

/** Who the journal belongs to, for the model to write about them correctly. */
export function characterSheet(who: Who, intro: string[], journal: Journal): string {
  const conviction = (Object.keys(CONVICTION) as SoulDirection[])
    .map((d) => `${CONVICTION[d]} +${journal.conviction[d]}`)
    .join(", ");
  const pronouns = who.gender && (who.gender === "Male" ? "he/him" : "she/her");
  return [
    `# ${who.name}, the Rogue Trader`,
    intro.join(" "),
    ...(pronouns ? [`Pronouns: ${pronouns}.`] : []),
    `Conviction from dialogue choices: ${conviction}.`,
  ].join("\n");
}
