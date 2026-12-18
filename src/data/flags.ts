import type { CompareOp, FlagTest } from "../shared/schema.ts";

/** "≥ 4", "1 to 3", "set to 2"… Comparisons with another counter need its name, so not here. */
export function flagTestText(t: Exclude<FlagTest, { kind: "versus" }>): string {
  if (t.kind === "set") {
    const values = t.values?.join(t.except ? ", " : " or ");
    const text = values ? (t.except ? `set, except ${values}` : `set to ${values}`) : "set";
    return t.not ? `not ${text}` : text;
  }
  const { min, max, not } = t;
  if (min === undefined && max === undefined) return not ? "no value" : "any value";
  if (min === max) return `${not ? "≠" : "="} ${min}`;
  if (max === undefined) return `${not ? "<" : "≥"} ${min}`;
  if (min === undefined) return `${not ? ">" : "≤"} ${max}`;
  return `${not ? "not " : ""}${min} to ${max}`;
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
 * Whether a save's counters pass a test, or undefined when it can't tell: the save only lists
 * counters that are set, and an unset counter's value isn't known.
 */
export function flagTestMet(
  t: FlagTest,
  flag: string,
  values: Map<string, number>,
): boolean | undefined {
  const v = values.get(flag);
  switch (t.kind) {
    case "set": {
      const set = v !== undefined && (!t.values || t.values.includes(v) !== !!t.except);
      return t.not ? !set : set;
    }
    case "range": {
      const within = (n: number) =>
        (t.min === undefined || n >= t.min) && (t.max === undefined || n <= t.max);
      // Unset probably reads as 0 in the game, which is unconfirmed: a range that leaves 0 out
      // fails either way, one that takes it in can't be told.
      if (v === undefined && within(0)) return undefined;
      const inside = v !== undefined && within(v);
      return t.not ? !inside : inside;
    }
    case "versus": {
      const w = values.get(t.flag);
      return v === undefined || w === undefined ? undefined : COMPARE[t.op](v, w);
    }
  }
}
