import { describe, expect, it } from "vite-plus/test";
import {
  deserializeSave,
  isOutdated,
  otherPlaythrough,
  SAVE_VERSION,
  type SaveState,
  serializeSave,
} from "./parseSave.ts";

const save: SaveState = {
  version: SAVE_VERSION,
  fileName: "Manual_1.zks",
  saveName: "Bridge",
  character: "Aldric",
  playtime: "16:02:11",
  savedAt: "2026-10-31T21:52:00Z",
  answers: new Set(["a1"]),
  cues: new Set(["c1", "c2"]),
  dialogs: new Set(["d1"]),
  answerLists: new Set(),
  quests: new Map([["q1", "Started"]]),
  objectives: new Map([["o1", { state: "Completed", startedAt: "01:00:00" }]]),
  flags: new Map([["f1", 3]]),
  achievements: new Map([["x1", { unlocked: true, counter: 0 }]]),
  journal: [],
  facts: ["voidborn"],
  etudes: new Map([["e1", "Playing"]]),
  companions: new Map([["abelard", { place: "InParty", dead: false }]]),
  chapter: 2,
  area: "bridge",
  visitedAreas: new Set(["bridge"]),
  soulMarks: new Map([["hope", 41]]),
};

describe("stored saves", () => {
  it("come back from storage as they went in", () => {
    expect(deserializeSave(serializeSave(save))).toEqual(save);
  });

  it("are current when read by this version of the parser", () => {
    expect(isOutdated(deserializeSave(serializeSave(save)))).toBe(false);
  });

  it("are outdated when stored before versions were kept, and still load", () => {
    const old: SaveState = {
      ...save,
      version: undefined,
      etudes: undefined,
      companions: undefined,
    };
    const stored = deserializeSave(serializeSave(old));
    expect(isOutdated(stored)).toBe(true);
    expect(stored.etudes).toBeUndefined();
    expect(stored.answers).toEqual(save.answers);
  });

  it("are outdated when read by an earlier version", () => {
    expect(isOutdated({ ...save, version: SAVE_VERSION - 1 })).toBe(true);
  });

  it("load from before the journal existed", () => {
    const plain = JSON.parse(serializeSave(save)) as Record<string, unknown>;
    delete plain.journal;
    delete plain.facts;
    delete plain.achievements;
    const stored = deserializeSave(JSON.stringify(plain));
    expect(stored.journal).toEqual([]);
    expect(stored.facts).toEqual([]);
    expect(stored.achievements.size).toBe(0);
  });
});

describe("otherPlaythrough", () => {
  const of = (gameId?: string): SaveState => ({ ...save, gameId });

  it("tells playthroughs apart by the game's id, even with one name for both characters", () => {
    expect(otherPlaythrough(of("first"), of("second"))).toBe(true);
    expect(otherPlaythrough(of("first"), of("first"))).toBe(false);
  });

  it("doesn't hold back a save when either has no id", () => {
    expect(otherPlaythrough(of("first"), of())).toBe(false);
    expect(otherPlaythrough(of(), of("first"))).toBe(false);
  });
});
