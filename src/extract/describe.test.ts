import { describe, expect, it } from "vite-plus/test";
import { AchievementIndex } from "./achievements.ts";
import { Describer } from "./describe.ts";
import { Lookup } from "./lookup.ts";

const flag = "0".repeat(32);
const blueprints = { [flag]: { t: "BlueprintUnlockableFlag", p: "Flags/NecronKnowledge" } };
const lookup = new Lookup({ blueprints } as never, new Map());
const describer = new Describer(
  lookup,
  new Map(),
  () => undefined,
  new AchievementIndex(blueprints, lookup),
);

const inRange = (MinValue: number, MaxValue: number) =>
  describer.conditions({
    Conditions: [{ $type: "FlagInRange", m_Flag: `!bp_${flag}`, MinValue, MaxValue }],
  })?.items[0];

describe("a counter's range", () => {
  it("reads as a range when it has two ends", () => {
    expect(inRange(2, 5)).toMatchObject({ text: "Necron Knowledge between 2 and 5" });
  });

  it("reads as one value when both ends are the same", () => {
    expect(inRange(3, 3)).toMatchObject({
      text: "Necron Knowledge = 3",
      test: { on: "range", id: flag, min: 3, max: 3 },
    });
  });
});
