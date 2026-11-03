import { describe, expect, it } from "vite-plus/test";
import type { AnswerNode, AtlasIndex, CueNode, QuestEntry } from "../shared/schema.ts";
import type { AreaVisit, Journal, TimelineEntry } from "./buildJournal.ts";
import { BEFORE_PROLOGUE, chapterDigests, characterSheet } from "./digest.ts";

const atlas = { dialogs: { d1: { name: "Abelard's Welcome" } } } as unknown as AtlasIndex;
const who = { name: "Aldric", gender: "Male" as const };
const quest = { id: "q", title: "Lord Captain", objectives: [] } as unknown as QuestEntry;

const answer = (text: string, extra: Partial<AnswerNode> = {}) =>
  ({ kind: "answer", id: text, text, next: [], ...extra }) as AnswerNode;
const cue = (text: string, speaker?: string) =>
  ({ kind: "cue", id: text, text, speaker, answers: [], continue: [] }) as CueNode;

const talk = (...answers: AnswerNode[]): TimelineEntry => ({
  kind: "conversation",
  t: 0,
  dialogId: "d1",
  exchanges: answers.map((a) => ({
    t: 0,
    dialogId: "d1",
    answer: a,
    prompt: cue("Welcome.", "Abelard"),
  })),
});

const area = (
  name: string,
  chapter: string | undefined,
  ...entries: TimelineEntry[]
): AreaVisit => ({
  t: 0,
  name,
  fights: 0,
  entries,
  chapter,
});

const journal = (...visits: AreaVisit[]): Journal => ({
  start: 0,
  end: 0,
  chapters: [],
  visits,
  quests: [],
  conviction: { Faith: 3, Hope: 0, Corruption: 1 },
  choices: 0,
  conversations: 0,
});

const significant = answer("I will serve the Emperor.", { soul: { dir: "Faith", value: 1 } });
const minor = answer("Tell me more.");

describe("chapterDigests", () => {
  it("groups area visits by chapter in play order and marks the last one current", () => {
    const digests = chapterDigests(
      journal(
        area("Bridge", undefined, talk(minor)),
        area("Footfall", "Prologue", talk(minor)),
        area("Rykad", "Chapter 1", talk(minor)),
        area("Footfall", "Chapter 1", talk(minor)),
      ),
      atlas,
      who,
      "all",
    );
    expect(digests.map((d) => [d.name, d.current, d.parts.length])).toEqual([
      [BEFORE_PROLOGUE, false, 1],
      ["Prologue", false, 1],
      ["Chapter 1", true, 1],
    ]);
    expect(digests[2].parts[0]).toContain("## Rykad");
    expect(digests[2].parts[0]).toContain("## Footfall");
  });

  it("keeps only key choices and counts the others", () => {
    const [digest] = chapterDigests(
      journal(area("Bridge", "Prologue", talk(significant, minor, minor))),
      atlas,
      who,
      "key",
    );
    const text = digest.parts[0];
    expect(text).toContain("Conversation: Abelard's Welcome");
    expect(text).toContain("  Abelard: Welcome.\n  You: I will serve the Emperor. [Dogmatic +1]");
    expect(text).not.toContain("Tell me more.");
    expect(text).toContain("(and 2 minor choices)");
  });

  it("drops conversations without key choices but keeps quest steps and party changes", () => {
    const [digest] = chapterDigests(
      journal(
        area(
          "Bridge",
          "Prologue",
          talk(minor),
          { kind: "milestone", t: 0, quest, state: "completed" },
          { kind: "companion", t: 0, name: "Abelard", joined: true },
        ),
      ),
      atlas,
      who,
      "key",
    );
    expect(digest.parts[0]).not.toContain("Conversation:");
    expect(digest.parts[0]).toContain("- Quest completed: Lord Captain");
    expect(digest.parts[0]).toContain("- Abelard joined the party");
  });

  it("clips the line a choice answers, but never the choice", () => {
    const long = `${"word ".repeat(60)}end`;
    const entry: TimelineEntry = {
      kind: "conversation",
      t: 0,
      dialogId: "d1",
      exchanges: [{ t: 0, dialogId: "d1", answer: answer(long), prompt: cue(long, "Abelard") }],
    };
    const text = chapterDigests(journal(area("Bridge", "Prologue", entry)), atlas, who, "all")[0]
      .parts[0];
    const [prompt, reply] = text.split("\n").slice(2);
    expect(prompt.length).toBeLessThan(180);
    expect(prompt.endsWith("…")).toBe(true);
    expect(reply).toBe(`  You: ${long}`);
  });

  it("fills in the name and pronouns and marks narration", () => {
    const entry: TimelineEntry = {
      kind: "conversation",
      t: 0,
      dialogId: "d1",
      exchanges: [
        {
          t: 0,
          dialogId: "d1",
          answer: answer("Yes."),
          prompt: cue("{n}{name} nods; {mf|his|her} hand rests.{/n}"),
        },
      ],
    };
    const text = chapterDigests(journal(area("Bridge", "Prologue", entry)), atlas, who, "all")[0]
      .parts[0];
    expect(text).toContain("Someone: _Aldric nods; his hand rests._");
  });

  it("splits a long chapter at area visits, keeping each visit whole", () => {
    const visits = ["A", "B", "C"].map((name) =>
      area(name, "Chapter 1", talk(minor, minor, minor)),
    );
    const [one] = chapterDigests(journal(...visits), atlas, who, "all");
    const [split] = chapterDigests(journal(...visits), atlas, who, "all", one.parts[0].length / 2);
    expect(one.parts).toHaveLength(1);
    expect(split.parts.length).toBeGreaterThan(1);
    expect(split.parts.join("\n\n")).toBe(one.parts[0]);
    for (const part of split.parts) expect(part.startsWith("## ")).toBe(true);
  });
});

describe("characterSheet", () => {
  it("states pronouns and conviction", () => {
    const sheet = characterSheet(who, ["Born in the void."], journal());
    expect(sheet).toBe(
      [
        "# Aldric, the Rogue Trader",
        "Born in the void.",
        "Pronouns: he/him.",
        "Conviction from dialogue choices: Dogmatic +3, Iconoclast +0, Heretic +1.",
      ].join("\n"),
    );
  });

  it("leaves pronouns out when the save doesn't say", () => {
    expect(characterSheet({ name: "Aldric" }, [], journal())).not.toContain("Pronouns");
  });
});
