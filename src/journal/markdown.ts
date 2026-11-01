import type { AtlasIndex, SoulDirection } from "../shared/schema.ts";
import { type Exchange, type Journal, objectiveText, type TimelineEntry } from "./buildJournal.ts";
import { TAGLINE } from "./intro.ts";
import { fillText, type Gender, stripLinks } from "../shared/text.ts";
import { gameDays, gameTime } from "./time.ts";

const SOUL_LABEL: Record<SoulDirection, string> = {
  Faith: "Dogmatic",
  Hope: "Iconoclast",
  Corruption: "Heretic",
};

/** Whose journal: the Rogue Trader's name and pronoun gender fill in the game's text. */
export interface Who {
  name: string;
  gender?: Gender;
}

function text(s: string, who: Who): string {
  const narrated = stripLinks(s).replace(/\{n\}([\s\S]*?)\{\/n\}/g, "_$1_");
  return fillText(narrated, who.name, who.gender).replace(/\n+/g, " ");
}

function exchange(x: Exchange, who: Who): string[] {
  const lines: string[] = [];
  if (x.prompt) {
    const speaker = x.prompt.speaker ? `**${x.prompt.speaker}:** ` : "";
    lines.push(`> ${speaker}${text(x.prompt.text, who)}`, ">");
  }
  const soul = x.answer.soul ? ` _(${SOUL_LABEL[x.answer.soul.dir]} +${x.answer.soul.value})_` : "";
  lines.push(`> **You:** ${text(x.answer.text, who)}${soul}`, "");
  return lines;
}

function entry(e: TimelineEntry, journal: Journal, atlas: AtlasIndex, who: Who): string[] {
  const at = gameTime(e.t, journal.start);
  switch (e.kind) {
    case "conversation":
      return [
        `#### ${atlas.dialogs[e.dialogId]?.name ?? "Conversation"} (${at})`,
        "",
        ...e.exchanges.flatMap((x) => exchange(x, who)),
        ...(e.omitted
          ? [`_And ${e.omitted} other ${e.omitted === 1 ? "choice" : "choices"}._`, ""]
          : []),
      ];
    case "milestone": {
      if (e.objective?.parent) {
        return [`- Addendum: ${text(objectiveText(e.objective), who)} (${at})`, ""];
      }
      const what = e.objective
        ? `Objective ${e.state}: ${text(objectiveText(e.objective), who)}`
        : `Quest ${e.state}: ${e.quest.title}`;
      return [`- **${what}** (${at})`, ""];
    }
    case "companion":
      return [`- _${e.name} ${e.joined ? "joined" : "left"} the party_ (${at})`, ""];
    case "counter":
      return [`- _${e.flag.name}: ${e.value ?? "cleared"}_ (${at})`, ""];
  }
}

function chapterTime(journal: Journal, name: string): string {
  const t = journal.chapters.find((c) => c.name === name)?.t;
  return t === undefined ? "?" : gameTime(t, journal.start);
}

/** The timeline as Markdown, for keeping or sharing outside the app. */
export function journalMarkdown(
  journal: Journal,
  atlas: AtlasIndex,
  who: Who,
  intro: string[],
): string {
  const conviction = (Object.keys(SOUL_LABEL) as SoulDirection[])
    .map((d) => `${SOUL_LABEL[d]} +${journal.conviction[d]}`)
    .join(", ");
  return [
    `# ${who.name}'s journal`,
    "",
    intro.join(" "),
    "",
    `> _${TAGLINE}_`,
    "",
    `${gameDays(journal.start, journal.end)} days of game time, ${journal.conversations} conversations, ${journal.choices} choices. Conviction from choices: ${conviction}.`,
    "",
    ...journal.visits.flatMap((v, i) => [
      ...(v.chapter && v.chapter !== journal.visits[i - 1]?.chapter
        ? [`## ${v.chapter} (began ${chapterTime(journal, v.chapter)})`, ""]
        : []),
      `### ${v.name} (${gameTime(v.t, journal.start)})`,
      "",
      ...v.entries.flatMap((e) => entry(e, journal, atlas, who)),
    ]),
  ].join("\n");
}
