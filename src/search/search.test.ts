import { describe, expect, it } from "vite-plus/test";
import { searchCorpus } from "../extract/search.ts";
import type { DialogData, DialogNode, QuestEntry } from "../shared/schema.ts";
import { SearchEngine, type SearchHit } from "./engine.ts";
import { fold, terms } from "./fold.ts";
import { snippet } from "./snippet.ts";

const id = (n: number) => String(n).padStart(32, "0");
const cue = (n: number, text: string, speaker?: string): DialogNode => ({
  kind: "cue",
  id: id(n),
  text,
  speaker,
  answers: [],
  continue: [],
});
const answer = (n: number, text: string): DialogNode => ({
  kind: "answer",
  id: id(n),
  text,
  next: [],
});
const dialog = (name: string, nodes: DialogNode[]): DialogData => ({
  id: name,
  path: name,
  entry: [],
  nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
});

const quest = (n: number, title: string, steps: Array<[number, string, string]>): QuestEntry => ({
  id: id(n),
  title,
  group: "",
  type: "",
  path: "",
  objectives: steps.map(([step, name, description]) => ({
    id: id(step),
    title: name,
    description,
    addendum: false,
    hidden: false,
  })),
});
const quests = [
  quest(90, "The Emperor’s Due", [[91, "Find the {g|abc}tithe{/g}", "Ask on the bridge."]]),
  quest(95, "", [[96, "Bookkeeping", ""]]),
];
const details = new Map([
  [id(90), { description: "A debt to the Golden Throne.", completion: "", dialogs: [], links: {} }],
]);

const lines = [
  dialog("bridge", [
    cue(1, "{n}Abelard bows.{/n} “The Emperor protects, {name}.”", "Abelard"),
    answer(2, "“Don’t test my patience.”"),
    cue(3, "The {g|abc}warp{/g} is restless{nc| tonight|}."),
    cue(4, ""),
  ]),
  dialog("temple", [
    cue(3, "The {g|abc}warp{/g} is restless{nc| tonight|}."),
    cue(5, "An emperor’s ransom in swords.", "Jae"),
    cue(6, "Protect the temperor."),
  ]),
];
const corpus = searchCorpus(lines, quests, details);
const engine = () => new SearchEngine(corpus);
const idOf = (h: SearchHit) =>
  h.kind === "quest" ? h.quest : h.kind === "objective" ? h.objective : h.node;
const found = (query: string, e = engine(), seenOnly = false) =>
  e.search(query, 10, seenOnly).hits.map(idOf);

describe("searchCorpus", () => {
  it("keeps each line with text once, readable", () => {
    expect(corpus.text.split("\n")).toEqual([
      "The Emperor’s Due",
      "A debt to the Golden Throne.",
      "Find the tithe",
      "Ask on the bridge.",
      "Abelard bows. “The Emperor protects, {name}.”",
      "“Don’t test my patience.”",
      "The warp is restless( tonight).",
      "An emperor’s ransom in swords.",
      "Protect the temperor.",
    ]);
    expect(corpus.nodes).toHaveLength(9 * 32);
    expect(corpus.quests).toEqual([id(90)]);
  });
});

describe("fold and terms", () => {
  it("keeps length while lowering and plaining quotes", () => {
    expect(fold("“Don’t” — İ")).toBe('"don\'t" - İ');
  });

  it("splits words, keeps quoted phrases and drops repeats", () => {
    expect(terms('The "lord captain" the  warp')).toEqual(["the", "lord captain", "warp"]);
    expect(terms('"unfinished phrase')).toEqual(["unfinished phrase"]);
    expect(terms("  ")).toEqual([]);
  });
});

describe("SearchEngine", () => {
  it("finds parts of words, whatever the case, with word starts first", () => {
    expect(found("EMPEROR")).toEqual([id(90), id(1), id(5), id(6)]);
  });

  it("needs every word, in any order", () => {
    expect(found("protects emperor")).toEqual([id(1)]);
    expect(found("throne debt")).toEqual([id(90)]);
    expect(found("emperor swords")).toEqual([id(5)]);
    expect(found("emperor warp")).toEqual([]);
  });

  it("keeps a quoted phrase together", () => {
    expect(found('"emperor protects"')).toEqual([id(1)]);
    expect(found('"protects emperor"')).toEqual([]);
  });

  it("matches typed quotes against the game's", () => {
    expect(found("don't")).toEqual([id(2)]);
  });

  it("never matches across two lines", () => {
    expect(found('patience." the')).toEqual([]);
  });

  it("asks for two characters", () => {
    expect(engine().search("e", 10)).toEqual({ total: 0, seenTotal: 0, hits: [] });
  });

  it("says who speaks, and where", () => {
    const [first] = engine().search("ransom", 10).hits;
    expect(first).toMatchObject({ kind: "line", dialog: "temple", speaker: "Jae", seen: false });
    expect(engine().search("patience", 10).hits[0]).toMatchObject({ kind: "option", node: id(2) });
    expect(engine().search("restless", 10).hits[0]).toMatchObject({
      dialog: "bridge",
      speaker: "",
    });
  });

  it("puts lines the save has met first, and counts all matches past the limit", () => {
    const e = engine();
    e.setSeen([id(6), "not a line"]);
    expect(found("emperor", e)).toEqual([id(6), id(90), id(1), id(5)]);
    expect(e.search("emperor", 1)).toMatchObject({
      total: 4,
      seenTotal: 1,
      hits: [{ seen: true }],
    });
    e.setSeen([]);
    expect(found("emperor", e)).toEqual([id(90), id(1), id(5), id(6)]);
  });

  it("finds quests and their steps, and says which", () => {
    expect(engine().search("golden", 10).hits).toEqual([
      { kind: "quest", quest: id(90), text: "A debt to the Golden Throne.", seen: false },
    ]);
    expect(engine().search("tithe", 10).hits[0]).toMatchObject({
      kind: "objective",
      quest: id(90),
      objective: id(91),
    });
    expect(found("bookkeeping")).toEqual([]);
  });

  it("marks a met quest's title and description alike", () => {
    const e = engine();
    e.setSeen([id(90), id(91)]);
    expect(e.search("golden", 10).hits[0].seen).toBe(true);
    expect(e.search("due", 10).hits[0].seen).toBe(true);
    expect(e.search("ask on", 10).hits[0].seen).toBe(true);
    expect(e.search("abelard bows", 10).hits[0].seen).toBe(false);
  });

  it("can keep to what the save has met", () => {
    const e = engine();
    e.setSeen([id(5)]);
    expect(found("emperor", e, true)).toEqual([id(5)]);
    expect(e.search("emperor", 10, true)).toMatchObject({ total: 1, seenTotal: 1 });
    expect(found("warp", e, true)).toEqual([]);
  });
});

describe("snippet", () => {
  it("marks every match", () => {
    expect(snippet("The Emperor protects the emperor.", ["emperor"])).toEqual([
      { text: "The ", match: false },
      { text: "Emperor", match: true },
      { text: " protects the ", match: false },
      { text: "emperor", match: true },
      { text: ".", match: false },
    ]);
  });

  it("cuts a long line around its first match, at word ends", () => {
    const long = `${"word ".repeat(40)}needle ${"tail ".repeat(80)}`;
    const pieces = snippet(long, ["needle"]);
    expect(pieces[0].text).toBe("… ");
    expect(pieces.at(-1)!.text).toBe(" …");
    expect(pieces.find((p) => p.match)!.text).toBe("needle");
    const shown = pieces.map((p) => p.text).join("");
    expect(shown.length).toBeLessThan(260);
    expect(shown).toMatch(/^… word /);
  });

  it("shows the start of a line when nothing in it matches as written", () => {
    expect(snippet("Short line.", ["absent"])).toEqual([{ text: "Short line.", match: false }]);
  });
});
