import { describe, expect, it } from "vite-plus/test";
import type { SaveState } from "../save/parseSave.ts";
import type { Conditions, DialogData, DialogNode, Effect, Test } from "../shared/schema.ts";
import { beenThrough, closedNodes } from "./reach.ts";

const save = (over: Partial<SaveState> = {}) =>
  ({
    answers: new Set(),
    cues: new Set(),
    dialogs: new Set(),
    answerLists: new Set(),
    quests: new Map(),
    objectives: new Map(),
    flags: new Map(),
    etudes: new Map(),
    companions: new Map([
      ["abelard", { place: "InParty", dead: false }],
      ["heinrix", { place: "Remote", dead: false }],
      ["traitor", { place: "ExCompanion", dead: false }],
      ["fallen", { place: "InParty", dead: true }],
    ]),
    facts: ["voidborn"],
    chapter: 2,
    area: "bridge",
    visitedAreas: new Set(["bridge"]),
    soulMarks: new Map(),
    ...over,
  }) as SaveState;

const iff = (test: Test, not?: true): Conditions => ({
  op: "and",
  items: [{ text: "", test, not }],
});
const unmet = iff({ on: "chapter", is: 5 });
const met = iff({ on: "chapter", is: 2 });

const cue = (id: string, answers: string[] = [], over: Partial<DialogNode> = {}) =>
  ({ kind: "cue", id, text: id, answers, continue: [], ...over }) as DialogNode;
const answer = (id: string, next: string[] = [], over: Partial<DialogNode> = {}) =>
  ({ kind: "answer", id, text: id, next, ...over }) as DialogNode;
const dialog = (entry: string[], ...nodes: DialogNode[]): DialogData => ({
  id: "talk",
  path: "",
  entry,
  nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
});
const closed = (d: DialogData, s = save()) =>
  [...closedNodes(d, { save: s, convictions: {} })].sort();

describe("closedNodes", () => {
  it("closes what follows a condition the save fails, whatever its own says", () => {
    const d = dialog(
      ["spared", "hello"],
      cue("spared", ["brother"], { req: unmet }),
      answer("brother", ["reply"], { req: met }),
      cue("reply"),
      cue("hello", ["leave"]),
      answer("leave"),
    );
    expect(closed(d)).toEqual(["brother", "reply", "spared"]);
  });

  it("keeps open what another way still leads to", () => {
    const d = dialog(
      ["a", "b"],
      cue("a", ["shared"], { req: unmet }),
      cue("b", ["shared"]),
      answer("shared"),
    );
    expect(closed(d)).toEqual(["a"]);
  });

  it("doesn't count a loop back as a way in", () => {
    const d = dialog(
      ["hub"],
      cue("hub", ["ask"], { req: unmet }),
      answer("ask", ["reply"]),
      cue("reply", ["ask"]),
    );
    expect(closed(d)).toEqual(["ask", "hub", "reply"]);
  });

  it("leaves an option that can't be picked open, and closes what follows", () => {
    const d = dialog(["a"], cue("a", ["b"]), answer("b", ["c"], { selectReq: unmet }), cue("c"));
    expect(closed(d)).toEqual(["c"]);
  });

  it("closes what is shown once and has been", () => {
    const d = dialog(
      ["a"],
      cue("a", ["b", "c"]),
      answer("b", ["d"], { showOnce: true }),
      answer("c"),
      cue("d"),
    );
    expect(closed(d)).toEqual([]);
    expect(closed(d, save({ answers: new Set(["b"]) }))).toEqual(["b", "d"]);
  });

  it("closes nothing on a condition the save can't tell", () => {
    const untold: Conditions = { op: "and", items: [{ text: "has an item" }] };
    expect(closed(dialog(["a"], cue("a", [], { req: untold })))).toEqual([]);
  });

  /** Whether a line with this condition closes, in a conversation with these effects. */
  const shuts = (cond: Conditions, fx: Effect[] = []) =>
    closed(dialog(["start", "line"], cue("start", [], { fx }), cue("line", [], { req: cond })))
      .length > 0;

  it("leaves alone what the conversation can bring about itself", () => {
    expect(shuts(iff({ on: "cue", id: "start" }))).toBe(false);
    expect(shuts(iff({ on: "cue", id: "elsewhere" }))).toBe(true);
    const counts: Effect = { kind: "flag", text: "", ref: { type: "flag", id: "trust" } };
    const trusted = iff({ on: "flag", id: "trust" });
    expect(shuts(trusted)).toBe(true);
    expect(shuts(trusted, [counts])).toBe(false);
    const playing = iff({ on: "etude", id: "e", states: ["Playing"] });
    expect(shuts(playing)).toBe(true);
    expect(shuts(playing, [counts])).toBe(false);
  });

  it("takes a story event as able to change counters, quests and the party", () => {
    const event: Effect = { kind: "story", text: "" };
    expect(shuts(iff({ on: "flag", id: "trust" }), [event])).toBe(false);
    expect(shuts(iff({ on: "quest", id: "q", state: "Completed" }), [event])).toBe(false);
    expect(shuts(iff({ on: "companion", id: "fallen", with: ["InParty"] }), [event])).toBe(false);
    expect(shuts(unmet, [event])).toBe(true);
  });

  it("doesn't hold the player to where they saved or whom they had along", () => {
    const along = (id: string, not?: true) => iff({ on: "companion", id, with: ["InParty"] }, not);
    expect(shuts(along("heinrix"))).toBe(false);
    expect(shuts(along("abelard", true))).toBe(false);
    expect(shuts(along("traitor"))).toBe(true);
    expect(shuts(along("fallen"))).toBe(true);
    expect(shuts(along("never met"))).toBe(true);
    expect(shuts(iff({ on: "area", id: "footfall" }))).toBe(false);
    expect(shuts(iff({ on: "area", id: "footfall", visited: true }))).toBe(true);
  });
});

describe("beenThrough", () => {
  const d = dialog(
    ["a"],
    cue("a"),
    { kind: "check", id: "roll", skill: "", dc: 1, difficulty: "", hidden: false, success: "won" },
    cue("won"),
  );

  it("reads lines from the save, and a check by what followed it", () => {
    const s = save({ cues: new Set(["won"]) });
    expect(beenThrough(d.nodes.a, d, s)).toBe(false);
    expect(beenThrough(d.nodes.won, d, s)).toBe(true);
    expect(beenThrough(d.nodes.roll, d, s)).toBe(true);
    expect(beenThrough(d.nodes.roll, d, save())).toBe(false);
  });
});
