import type { CompareOp, FlagCondition, FlagEntry, FlagLinks, FlagTest } from "../shared/schema.ts";
import { humanize } from "../shared/text.ts";
import type { AchievementIndex } from "./achievements.ts";
import type { Backlinks } from "./links.ts";
import type { Live } from "./live.ts";
import { compact, type Lookup, num, obj, refId, str } from "./lookup.ts";
import type { Json, JsonObject, RawBlueprint } from "./scan.ts";

/**
 * Companion folders named after a role rather than the companion. Checked against the data
 * (2026-10-31): the companion named here speaks 67–97% of the companion lines in each.
 */
const ROLE_FOLDERS: Record<string, string> = {
  Seneschal: "Abelard",
  Sororitas: "Argenta",
  Navigator: "Cassia",
  Interrogator: "Heinrix",
  Psyker: "Idira",
  DeathCultist: "Kibellah",
  Manipulus: "Eogunn",
};

/**
 * Folders that are one companion's as a whole. In DLC 4's, Stella speaks 363 of the 371
 * companion lines (1.7.2).
 */
const COMPANION_FOLDERS: Record<string, string> = {
  "DLC/DLC4/Narrative/Companion/": "Stella",
};

const EXTRA_ALIASES: Record<string, string[]> = { Cassia: ["Cass"] };

export interface Companion {
  name: string;
  /** Names used in flag and file names: the display name and the unit's file name. */
  aliases: string[];
}

/** The companions, from their unit blueprints (`Units/Companions/XCompanion/XCompanion`). */
export function companions(all: Array<[string, RawBlueprint]>, L: Lookup): Companion[] {
  return all
    .filter(([, bp]) => bp.t === "BlueprintUnit" && /^Units\/Companions\/(\w+)\/\1$/.test(bp.p))
    .map(([id, bp]) => {
      const name = L.label(id);
      const stem = bp.p.split("/")[2].replace(/Companion$/, "");
      return { name, aliases: [...new Set([name, stem, ...(EXTRA_ALIASES[name] ?? [])])] };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The companion a flag's name mentions, e.g. `Heinrix_Romance_Closeness`. */
export function companionByName(flagName: string, list: Companion[]): string | undefined {
  const tokens = flagName.split(/[_\s]+|(?<=[a-z])(?=[A-Z])/);
  return list.find((c) => c.aliases.some((a) => tokens.includes(a)))?.name;
}

/** The companion whose quest or romance folder holds a conversation, if any. */
export function companionByPath(path: string, list: Companion[]): string | undefined {
  if (!/Companion/.test(path)) return undefined;
  for (const [folder, name] of Object.entries(COMPANION_FOLDERS)) {
    if (path.startsWith(folder)) return name;
  }
  const names = (s: string) => [
    ...list.filter((c) => c.aliases.some((a) => owns(s, a))).map((c) => c.name),
    ...Object.entries(ROLE_FOLDERS)
      .filter(([role]) => owns(s, role))
      .map(([, name]) => name),
  ];
  for (const segment of path.split("/")) {
    const found = names(segment);
    if (found.length) return found[0];
  }
  return undefined;
}

const owns = (segment: string, alias: string) =>
  segment === alias || segment.startsWith(`${alias}_`) || segment.startsWith(`${alias}Romance`);

/** FlagInRange uses int.MaxValue / int.MinValue for "no bound". */
const OPEN = 1_000_000;
const FLIP: Record<CompareOp, CompareOp> = {
  "=": "=",
  "≠": "≠",
  ">": "<",
  "≥": "≤",
  "<": ">",
  "≤": "≥",
};
const NOT: Record<CompareOp, CompareOp> = {
  "=": "≠",
  "≠": "=",
  ">": "≤",
  "≥": "<",
  "<": "≥",
  "≤": ">",
};

/** A comparison with a constant as a range; counters are integers, so "> 3" is "≥ 4". */
function constantRange(op: CompareOp, n: number): FlagCondition {
  switch (op) {
    case "=":
      return { kind: "range", min: n, max: n };
    case "≠":
      return { kind: "range", min: n, max: n, not: true };
    case ">":
      return { kind: "range", min: n + 1 };
    case "≥":
      return { kind: "range", min: n };
    case "<":
      return { kind: "range", max: n - 1 };
    case "≤":
      return { kind: "range", max: n };
  }
}

function compareOp(c: JsonObject): CompareOp {
  const type = str(c.$type);
  const op: CompareOp =
    type === "EqualTo"
      ? "="
      : type === "GreaterThan"
        ? c.OrEqualTo
          ? "≥"
          : ">"
        : c.OrEqualTo
          ? "≤"
          : "<";
  return c.Not === true ? NOT[op] : op;
}

const flagOf = (v: Json | undefined) => {
  const e = obj(v);
  return e.$type === "FlagValue" ? refId(e.m_Flag) : undefined;
};

/**
 * How each flag's value is tested anywhere in the game files: conversations, story events,
 * quests, achievements. Exact: these are the conditions themselves, merged and counted.
 */
export function flagTests(
  blueprints: Array<[string, RawBlueprint]>,
  flags: Set<string>,
): Map<string, FlagTest[]> {
  const found = new Map<string, Map<string, FlagTest>>();
  const add = (flag: string | undefined, test: FlagCondition) => {
    if (!flag || !flags.has(flag)) return;
    let byKey = found.get(flag);
    if (!byKey) found.set(flag, (byKey = new Map()));
    const key = JSON.stringify(test);
    const prev = byKey.get(key);
    byKey.set(key, { ...test, count: (prev?.count ?? 0) + 1 });
  };

  const visit = (v: Json | undefined): void => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!v || typeof v !== "object") return;
    const not = v.Not === true || undefined;
    switch (v.$type) {
      case "FlagUnlocked": {
        const values = Array.isArray(v.SpecifiedValues)
          ? v.SpecifiedValues.filter((x): x is number => typeof x === "number")
          : [];
        add(refId(v.m_ConditionFlag), {
          kind: "set",
          not,
          ...(values.length && { values, except: v.ExceptSpecifiedValues === true || undefined }),
        });
        break;
      }
      case "FlagInRange": {
        const min = num(v.MinValue);
        const max = num(v.MaxValue);
        add(refId(v.m_Flag), {
          kind: "range",
          ...(min > -OPEN && { min }),
          ...(max < OPEN && { max }),
          not,
        });
        break;
      }
      case "GreaterThan":
      case "LessThan":
      case "EqualTo": {
        const op = compareOp(v);
        const other = v.MinValue ?? v.MaxValue;
        const left = flagOf(v.Value);
        const right = flagOf(other);
        const constant = (e: Json | undefined) =>
          obj(e).$type === "IntConstant" ? num(obj(e).Value) : undefined;
        if (left && right) {
          add(left, { kind: "versus", op, flag: right });
          add(right, { kind: "versus", op: FLIP[op], flag: left });
        } else if (left && constant(other) !== undefined) {
          add(left, constantRange(op, constant(other)!));
        } else if (right && constant(v.Value) !== undefined) {
          add(right, constantRange(FLIP[op], constant(v.Value)!));
        }
        break;
      }
    }
    Object.values(v).forEach(visit);
  };
  for (const [, bp] of blueprints) visit(bp.d);

  const order = (t: FlagTest) =>
    t.kind === "set" ? -Infinity : t.kind === "range" ? (t.min ?? t.max ?? 0) : Infinity;
  return new Map(
    [...found].map(([flag, byKey]) => [
      flag,
      [...byKey.values()].sort((a, b) => order(a) - order(b)),
    ]),
  );
}

/**
 * The counters conversations touch, with the companion each belongs to, the values the game
 * tests it for, and (apart, for the counters page) where it changes or is checked.
 */
export function flagEntries(
  { all, shipped, ofType }: Live,
  L: Lookup,
  flagRefs: Set<string>,
  reverse: Backlinks,
  achievements: AchievementIndex,
): { flags: Record<string, FlagEntry>; flagLinks: FlagLinks } {
  const companionList = companions(all, L);
  const tests = flagTests(shipped, new Set(ofType("BlueprintUnlockableFlag").map(([id]) => id)));
  // A counter compared with an indexed one gets a row too, so the comparison can link to it.
  for (const id of flagRefs) {
    for (const t of tests.get(id) ?? []) if (t.kind === "versus") flagRefs.add(t.flag);
  }
  const flags: Record<string, FlagEntry> = {};
  const flagLinks: FlagLinks = {};
  for (const id of flagRefs) {
    const name = L.basename(id);
    const checkedBy = achievements.checking(id);
    const companion = companionByName(name, companionList);
    const users = new Set(
      [...(reverse.flagChanged.get(id) ?? []), ...(reverse.flagChecked.get(id) ?? [])].map((l) =>
        companionByPath(L.bp(l.dialog)!.p, companionList),
      ),
    );
    const [onlyUser] = users;
    flags[id] = compact<FlagEntry>({
      id,
      name: humanize(name),
      companion,
      companionByUse: !companion && users.size === 1 ? onlyUser : undefined,
      tests: tests.get(id),
      achievements: checkedBy.length ? checkedBy : undefined,
    });
    const changedIn = reverse.flagChanged.get(id);
    const checkedIn = reverse.flagChecked.get(id);
    if (changedIn || checkedIn) flagLinks[id] = compact({ changedIn, checkedIn });
  }
  return { flags, flagLinks };
}
