import { describe, expect, it } from "vite-plus/test";
import type { SaveState } from "../save/parseSave.ts";
import type { Conditions, Requirement, Test } from "../shared/schema.ts";
import { conditionsMet, requirementMet, type Standing } from "./available.ts";

const save = (over: Partial<SaveState> = {}): SaveState => ({
  fileName: "",
  saveName: "",
  character: "",
  playtime: "",
  savedAt: "",
  answers: new Set(["picked"]),
  cues: new Set(["heard"]),
  dialogs: new Set(["had"]),
  answerLists: new Set(),
  quests: new Map([["quest", "Completed"]]),
  objectives: new Map([["step", { state: "Started" }]]),
  flags: new Map([
    ["trust", 3],
    ["doubt", 5],
  ]),
  achievements: new Map(),
  journal: [],
  facts: ["voidborn"],
  gender: "Female",
  etudes: new Map([
    ["waiting", "Started"],
    ["live", "Playing"],
    ["done", "Completed"],
  ]),
  companions: new Map([
    ["abelard", { place: "InParty", dead: false }],
    ["heinrix", { place: "Remote", dead: false }],
    ["fallen", { place: "InParty", dead: true }],
    ["stranger", { dead: false }],
  ]),
  chapter: 2,
  area: "bridge",
  visitedAreas: new Set(["bridge", "footfall"]),
  soulMarks: new Map([
    ["faith", 33],
    ["hope", 41],
  ]),
  ...over,
});

const convictions = { Faith: "faith", Hope: "hope", Corruption: "corruption" };
const at = (s = save()): Standing => ({ save: s, convictions });
const met = (test: Test, s?: SaveState) => requirementMet({ text: "", test }, at(s));

describe("requirementMet", () => {
  it("reads what was picked, heard and had", () => {
    expect(met({ on: "answer", id: "picked" })).toBe(true);
    expect(met({ on: "answer", id: "other" })).toBe(false);
    expect(met({ on: "cue", id: "heard" })).toBe(true);
    expect(met({ on: "dialog", id: "never" })).toBe(false);
  });

  it("can't tell what only one run of a conversation decides", () => {
    expect(met({ on: "answer", id: "picked", local: true })).toBeUndefined();
    expect(requirementMet({ text: "passed Awareness check" }, at())).toBeUndefined();
  });

  it("takes a quest or step that isn't in the save as not started", () => {
    expect(met({ on: "quest", id: "quest", state: "Completed" })).toBe(true);
    expect(met({ on: "quest", id: "quest", state: "Started" })).toBe(false);
    expect(met({ on: "quest", id: "unknown", state: "None" })).toBe(true);
    expect(met({ on: "objective", id: "step", state: "Started" })).toBe(true);
  });

  it("counts a playing or completing story state as started, as the game does", () => {
    const etude = (id: string, ...states: Extract<Test, { on: "etude" }>["states"]) =>
      met({ on: "etude", id, states });
    expect(etude("live", "Playing")).toBe(true);
    expect(etude("live", "Started")).toBe(true);
    expect(etude("waiting", "Playing")).toBe(false);
    expect(etude("waiting", "Started")).toBe(true);
    expect(etude("done", "Started")).toBe(false);
    expect(etude("done", "Completed")).toBe(true);
    expect(etude("absent", "NotStarted")).toBe(true);
    expect(etude("absent", "Started", "Playing")).toBe(false);
    expect(etude("live")).toBe(false);
  });

  it("can't tell story states from a save stored before they were read", () => {
    expect(
      met({ on: "etude", id: "live", states: ["Playing"] }, save({ etudes: undefined })),
    ).toBeUndefined();
    expect(
      met({ on: "companion", id: "abelard", with: ["InParty"] }, save({ companions: undefined })),
    ).toBeUndefined();
  });

  it("reads counters, leaving alone what an unset one would decide", () => {
    expect(met({ on: "flag", id: "trust" })).toBe(true);
    expect(met({ on: "flag", id: "unset" })).toBe(false);
    expect(met({ on: "flag", id: "trust", values: [1, 2] })).toBe(false);
    expect(met({ on: "flag", id: "trust", values: [1, 2], except: true })).toBe(true);
    expect(met({ on: "range", id: "trust", min: 3, max: 99 })).toBe(true);
    expect(met({ on: "range", id: "unset", min: 1, max: 99 })).toBe(false);
    expect(met({ on: "range", id: "unset", min: 0, max: 2 })).toBeUndefined();
    expect(met({ on: "compare", op: "<", left: { flag: "trust" }, right: { flag: "doubt" } })).toBe(
      true,
    );
    expect(met({ on: "compare", op: "≥", left: { flag: "trust" }, right: 4 })).toBe(false);
    expect(met({ on: "compare", op: "<", left: { flag: "unset" }, right: 4 })).toBeUndefined();
  });

  it("places companions, and leaves the dead out unless asked", () => {
    expect(met({ on: "companion", id: "abelard", with: ["InParty"] })).toBe(true);
    expect(met({ on: "companion", id: "heinrix", with: ["InParty"] })).toBe(false);
    expect(met({ on: "companion", id: "heinrix", with: ["InParty", "Remote"] })).toBe(true);
    expect(met({ on: "companion", id: "fallen", with: ["InParty"] })).toBe(false);
    expect(met({ on: "companion", id: "fallen", with: ["InParty"], dead: true })).toBe(true);
    expect(met({ on: "companion", id: "stranger", with: ["InParty"] })).toBe(false);
    expect(met({ on: "companion", id: "unmet", with: ["InParty", "Remote"] })).toBe(false);
  });

  it("reads the chapter, areas, the Rogue Trader and their conviction", () => {
    expect(met({ on: "chapter", is: 2 })).toBe(true);
    expect(met({ on: "area", id: "footfall" })).toBe(false);
    expect(met({ on: "area", id: "footfall", visited: true })).toBe(true);
    expect(met({ on: "gender", is: "Male" })).toBe(false);
    expect(met({ on: "fact", id: "voidborn" })).toBe(true);
    expect(met({ on: "conviction", is: "Hope" })).toBe(true);
    expect(met({ on: "conviction", is: "Faith" })).toBe(false);
    expect(met({ on: "conviction", is: "Corruption" })).toBe(false);
    const tied = save({
      soulMarks: new Map([
        ["faith", 5],
        ["hope", 5],
      ]),
    });
    expect(met({ on: "conviction", is: "Hope" }, tied)).toBeUndefined();
    expect(met({ on: "never" })).toBe(false);
  });

  it('turns a known answer round for "not", and leaves an unknown one unknown', () => {
    expect(
      requirementMet({ text: "", not: true, test: { on: "answer", id: "picked" } }, at()),
    ).toBe(false);
    expect(requirementMet({ text: "has an item", not: true }, at())).toBeUndefined();
  });
});

describe("conditionsMet", () => {
  const yes: Requirement = { text: "", test: { on: "answer", id: "picked" } };
  const no: Requirement = { text: "", test: { on: "answer", id: "other" } };
  const untold: Requirement = { text: "has an item" };
  const all = (...items: Conditions["items"]): Conditions => ({ op: "and", items });
  const any = (...items: Conditions["items"]): Conditions => ({ op: "or", items });

  it('needs every part of an "and", and one of an "or"', () => {
    expect(conditionsMet(all(yes, yes), at())).toBe(true);
    expect(conditionsMet(all(yes, no), at())).toBe(false);
    expect(conditionsMet(any(no, yes), at())).toBe(true);
    expect(conditionsMet(any(no, no), at())).toBe(false);
  });

  it("is settled by one failing or passing part, whatever isn't known", () => {
    expect(conditionsMet(all(untold, no), at())).toBe(false);
    expect(conditionsMet(all(untold, yes), at())).toBeUndefined();
    expect(conditionsMet(any(untold, yes), at())).toBe(true);
    expect(conditionsMet(any(untold, no), at())).toBeUndefined();
  });

  it("handles groups inside groups, and negated ones", () => {
    expect(conditionsMet(all(yes, any(no, all(yes, yes))), at())).toBe(true);
    expect(conditionsMet({ ...all(yes, no), not: true }, at())).toBe(true);
    expect(conditionsMet({ ...any(untold, no), not: true }, at())).toBeUndefined();
  });
});
