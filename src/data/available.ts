import type { SaveState } from "../save/parseSave.ts";
import type {
  CompareOp,
  Conditions,
  EtudeFlag,
  Id,
  Operand,
  Requirement,
  SoulDirection,
  Test,
} from "../shared/schema.ts";

/** Whether the save meets something, or undefined when it can't tell. */
export type Verdict = boolean | undefined;

/** What conditions are checked against: a save, and the atlas's ids for conviction facts. */
export interface Standing {
  save: SaveState;
  convictions: Partial<Record<SoulDirection, Id>>;
}

const COMPARE: Record<CompareOp, (a: number, b: number) => boolean> = {
  "=": (a, b) => a === b,
  "≠": (a, b) => a !== b,
  ">": (a, b) => a > b,
  "≥": (a, b) => a >= b,
  "<": (a, b) => a < b,
  "≤": (a, b) => a <= b,
};

/**
 * How the game reads an etude's standing for `EtudeStatus`. "Started" there means started and
 * not yet completed, playing or not. Like the rest of this file it was checked against the test
 * save's log, where the game notes each line and option it shows or holds back: replaying the
 * log, 3,836 of 3,837 verdicts agreed (the other was the replay's own mistake).
 */
function etudeIs(flag: EtudeFlag, progress: string | undefined): boolean {
  switch (flag) {
    case "NotStarted":
      return progress === undefined;
    case "Started":
      return progress === "Started" || progress === "Playing" || progress === "Completing";
    case "Playing":
      return progress === "Playing";
    case "CompletionInProgress":
      return progress === "Completing";
    case "Completed":
      return progress === "Completed";
  }
}

function testMet(test: Test, { save, convictions }: Standing): Verdict {
  switch (test.on) {
    // "In this conversation" is about one run of it, which a save doesn't keep.
    case "answer":
      return test.local ? undefined : save.answers.has(test.id);
    case "cue":
      return test.local ? undefined : save.cues.has(test.id);
    case "list":
      return test.local ? undefined : save.answerLists.has(test.id);
    case "dialog":
      return save.dialogs.has(test.id);
    case "quest":
      return (save.quests.get(test.id) ?? "None") === test.state;
    case "objective":
      return (save.objectives.get(test.id)?.state ?? "None") === test.state;
    case "etude":
      return save.etudes && test.states.some((flag) => etudeIs(flag, save.etudes!.get(test.id)));
    case "flag": {
      const value = save.flags.get(test.id);
      if (value === undefined) return false;
      return !test.values || test.values.includes(value) !== !!test.except;
    }
    case "range": {
      const value = save.flags.get(test.id);
      if (value !== undefined) return value >= test.min && value <= test.max;
      // A counter never set probably reads as 0, but the save's log has no case that shows
      // it. A range without 0 fails either way; one with 0 is left untold.
      return test.min <= 0 && test.max >= 0 ? undefined : false;
    }
    case "compare": {
      const read = (o: Operand) => (typeof o === "number" ? o : save.flags.get(o.flag));
      const left = read(test.left);
      const right = read(test.right);
      return left === undefined || right === undefined ? undefined : COMPARE[test.op](left, right);
    }
    case "companion": {
      if (!save.companions) return undefined;
      const status = save.companions.get(test.id);
      // A companion never met isn't among the save's units at all.
      if (!status?.place) return false;
      return test.with.includes(status.place) && (!status.dead || !!test.dead);
    }
    case "chapter":
      return save.chapter === undefined ? undefined : save.chapter === test.is;
    case "area":
      if (test.visited) return save.visitedAreas?.has(test.id);
      return save.area === undefined ? undefined : save.area === test.id;
    case "gender":
      return save.gender && save.gender === test.is;
    case "fact":
      return save.facts.length ? save.facts.includes(test.id) : undefined;
    case "conviction": {
      if (!save.soulMarks) return undefined;
      const rank = (dir: SoulDirection) => save.soulMarks!.get(convictions[dir] ?? "") ?? 0;
      const others = (["Faith", "Hope", "Corruption"] as const).filter((d) => d !== test.is);
      const mine = rank(test.is);
      // A tie has no dominant conviction to speak of; how the game breaks one isn't known.
      if (others.some((d) => rank(d) === mine)) return mine === 0 ? false : undefined;
      return others.every((d) => rank(d) < mine);
    }
    case "never":
      return false;
  }
}

export function requirementMet(req: Requirement, standing: Standing): Verdict {
  const met = req.test && testMet(req.test, standing);
  return met === undefined ? undefined : met !== !!req.not;
}

/**
 * Three-valued: an "and" fails as soon as one part fails, whatever isn't known about the rest,
 * and an "or" passes as soon as one part passes; otherwise one unknown part leaves it unknown.
 */
export function judge(cond: Conditions, part: (req: Requirement) => Verdict): Verdict {
  const decisive = cond.op === "or";
  let unknown = false;
  let result = !decisive;
  for (const item of cond.items) {
    const met = "items" in item ? judge(item, part) : part(item);
    if (met === undefined) unknown = true;
    else if (met === decisive) {
      result = decisive;
      unknown = false;
      break;
    }
  }
  if (unknown) return undefined;
  return result !== !!cond.not;
}

export const conditionsMet = (cond: Conditions, standing: Standing): Verdict =>
  judge(cond, (req) => requirementMet(req, standing));
