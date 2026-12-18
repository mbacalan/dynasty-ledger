import type {
  AchievementLink,
  Conditions,
  DialogBacklink,
  DialogData,
  Effect,
  NodeLink,
  ObjectiveLink,
  QuestDriver,
  QuestDriverKind,
  QuestEntry,
  QuestLink,
  Requirement,
} from "../shared/schema.ts";
import { type AchievementIndex, LINK_RANK } from "./achievements.ts";
import { obj, refId, refIds, str } from "./lookup.ts";
import type { Json, RawBlueprint } from "./scan.ts";

/** Colony contracts are quests of their own type, listed in the journal's Contracts group. */
export const QUEST_TYPES = new Set(["BlueprintQuest", "BlueprintQuestContract"]);

export type RefContext = "action" | "cond" | "none";

/**
 * Collects blueprint refs with the context they appear in: anything under an `Actions` list is
 * something that *happens*, anything under a conditions checker is merely *tested*.
 */
export function refsWithContext(
  v: Json | undefined,
  ctx: RefContext,
  out: Array<[string, RefContext]>,
) {
  if (typeof v === "string") {
    const id = refId(v);
    if (id) out.push([id, ctx]);
  } else if (Array.isArray(v)) v.forEach((x) => refsWithContext(x, ctx, out));
  else if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v)) {
      const next =
        k === "Actions" ? "action" : k === "Conditions" || k === "ConditionsChecker" ? "cond" : ctx;
      refsWithContext(val, next, out);
    }
  }
}

const DIALOG_TYPES = new Set([
  "BlueprintDialog",
  "BlueprintCue",
  "BlueprintAnswer",
  "BlueprintAnswersList",
  "BlueprintCueSequence",
  "BlueprintSequenceExit",
  "BlueprintCheck",
  "BlueprintBookPage",
]);

/** Adds `link` under `id`, once per `key`. */
function add<T>(map: Map<string, Map<string, T>>, id: string, key: string, link: T) {
  let byKey = map.get(id);
  if (!byKey) map.set(id, (byKey = new Map()));
  if (!byKey.has(key)) byKey.set(key, link);
}

const values = <T>(map: Map<string, Map<string, T>>) =>
  new Map([...map].map(([id, byKey]) => [id, [...byKey.values()]]));

/**
 * Where each answer is checked from ("did the player pick X?", outside the current run of its
 * conversation). Only places that can actually run count: conversation lines reachable from an
 * opening, and story events. Unreachable dialog nodes are cut content and are ignored.
 */
export function answerChecks(
  blueprints: Array<[string, RawBlueprint]>,
  dialogIds: Set<string>,
  nodeDialog: Map<string, string>,
) {
  const lines = new Map<string, Map<string, NodeLink>>();
  const events = new Map<string, number>();
  for (const [src, bp] of blueprints) {
    if (!bp.d) continue;
    const at: NodeLink | "event" | undefined = dialogIds.has(src)
      ? { dialog: src, node: refIds(obj(obj(bp.d).FirstCue).Cues)[0] ?? src }
      : nodeDialog.has(src)
        ? { dialog: nodeDialog.get(src)!, node: src }
        : DIALOG_TYPES.has(bp.t)
          ? undefined
          : "event";
    if (!at) continue;
    const visit = (v: Json | undefined): void => {
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v === "object") {
        // Same-run checks ("already asked about X") aren't consequences worth flagging.
        const answer =
          v.$type === "AnswerSelected" && v.CurrentDialog !== true && refId(v.m_Answer);
        if (answer) {
          if (at === "event") events.set(answer, (events.get(answer) ?? 0) + 1);
          else add(lines, answer, `${at.dialog}/${at.node}`, at);
        }
        Object.values(v).forEach(visit);
      }
    };
    visit(bp.d);
  }
  return { lines: values(lines), events };
}

/**
 * Reverse links out of the generated conversations: which lines change or check each counter,
 * give or close each objective, and start or check other conversations. Built from the same
 * effects and requirements the trees display, so links always match what a reader sees.
 */
export function backlinks(dialogs: DialogData[]) {
  const flagChanged = new Map<string, Map<string, NodeLink>>();
  const flagChecked = new Map<string, Map<string, NodeLink>>();
  const objectives = new Map<string, Map<string, ObjectiveLink>>();
  const referencedBy = new Map<string, Map<string, DialogBacklink>>();

  for (const data of dialogs) {
    const effects = (fx: Effect[] | undefined, at: NodeLink) => {
      for (const { ref } of fx ?? []) {
        const key = `${at.dialog}/${at.node}`;
        if (ref?.type === "flag") add(flagChanged, ref.id, key, at);
        if (ref?.type === "quest" && ref.objective && ref.set) {
          add(objectives, ref.objective, `${key}/${ref.set}`, { ...at, set: ref.set });
        }
        if (ref?.type === "dialog" && ref.id !== data.id) {
          add(referencedBy, ref.id, `${at.dialog}/starts`, { ...at, how: "starts" });
        }
      }
    };
    const requirements = (cond: Conditions | undefined, at: NodeLink) => {
      for (const item of cond?.items ?? []) {
        if ("items" in item) {
          requirements(item, at);
          continue;
        }
        const { ref } = item as Requirement;
        if (ref?.type === "flag") add(flagChecked, ref.id, `${at.dialog}/${at.node}`, at);
        if (ref?.type === "dialog" && ref.id !== data.id) {
          add(referencedBy, ref.id, `${at.dialog}/checks`, { ...at, how: "checks" });
        }
      }
    };

    const opening = { dialog: data.id, node: data.entry[0] ?? data.id };
    effects(data.startFx, opening);
    effects(data.finishFx, opening);
    requirements(data.req, opening);
    for (const node of Object.values(data.nodes)) {
      const at = { dialog: data.id, node: node.id };
      effects(node.fx, at);
      requirements(node.req, at);
      if (node.kind === "cue" || node.kind === "answer") requirements(node.textIf, at);
      if (node.kind === "answer") requirements(node.selectReq, at);
      if (node.kind === "check") {
        effects(node.fxSuccess, at);
        effects(node.fxFail, at);
      }
    }
  }
  return {
    flagChanged: values(flagChanged),
    flagChecked: values(flagChecked),
    objectives: values(objectives),
    referencedBy: values(referencedBy),
  };
}

const QUEST_LINK_RANK: Record<QuestLink, number> = {
  leads: 0,
  follows: 1,
  checks: 2,
  checkedBy: 3,
};

/**
 * Quests linked through their objectives' (and the quest's own) triggers: an action there that
 * gives, completes or fails another quest's objective "leads" to it; a condition there that tests
 * another quest "checks" it. Each pair gets the reverse link too.
 */
export function questToQuest(
  blueprints: Array<[string, RawBlueprint]>,
  questOf: Map<string, string>,
  titled: Set<string>,
): Map<string, Array<{ id: string; link: QuestLink }>> {
  const links = new Map<string, Map<string, QuestLink>>();
  const set = (from: string, to: string, link: QuestLink) => {
    let byQuest = links.get(from);
    if (!byQuest) links.set(from, (byQuest = new Map()));
    const prev = byQuest.get(to);
    if (!prev || QUEST_LINK_RANK[link] < QUEST_LINK_RANK[prev]) byQuest.set(to, link);
  };
  for (const [id, bp] of blueprints) {
    if (!QUEST_TYPES.has(bp.t) && bp.t !== "BlueprintQuestObjective") continue;
    const from = questOf.get(id);
    if (!from || !titled.has(from)) continue;
    const refs: Array<[string, RefContext]> = [];
    refsWithContext(obj(bp.d).Components, "none", refs);
    for (const [ref, ctx] of refs) {
      const to = questOf.get(ref);
      if (!to || to === from || !titled.has(to) || ctx === "none") continue;
      if (ctx === "action") {
        set(from, to, "leads");
        set(to, from, "follows");
      } else {
        set(from, to, "checks");
        set(to, from, "checkedBy");
      }
    }
  }
  return new Map(
    [...links].map(([q, byQuest]) => [
      q,
      [...byQuest]
        .map(([to, link]) => ({ id: to, link }))
        .sort((a, b) => QUEST_LINK_RANK[a.link] - QUEST_LINK_RANK[b.link]),
    ]),
  );
}

function driverKind(bp: RawBlueprint): QuestDriverKind | undefined {
  if (bp.t === "BlueprintColonyProject") return "colony project";
  if (bp.t === "BlueprintAnomaly") return "anomaly";
  if (bp.t.startsWith("BlueprintPointOfInterest")) return "point of interest";
  if (bp.t === "BlueprintScriptZone") return "trigger zone";
  if (bp.t === "BlueprintEtude")
    return bp.p.includes("/GlobalMap/") ? "galaxy map event" : "story event";
  return undefined;
}

/**
 * What starts or advances quests that no conversation touches: galaxy map events, colony
 * projects, anomalies, points of interest, area trigger zones and story events whose actions give,
 * complete or fail the quest's objectives. Exact references only; some quests have none because
 * they're driven by game systems or map objects the blueprints don't describe.
 */
export function questDrivers(
  blueprints: Array<[string, RawBlueprint]>,
  questOf: Map<string, string>,
  quests: Set<string>,
  name: (id: string) => string,
): Map<string, QuestDriver[]> {
  const drivers = new Map<string, Map<string, QuestDriver>>();
  for (const [id, bp] of blueprints) {
    const kind = driverKind(bp);
    if (!kind || !bp.d) continue;
    const refs: Array<[string, RefContext]> = [];
    refsWithContext(bp.d, "none", refs);
    // Rewards start quests too, e.g. a colony project's RewardStartContract.
    const components = obj(bp.d).Components;
    for (const c of Array.isArray(components) ? components : []) {
      if (str(obj(c).$type).startsWith("Reward")) refsWithContext(c, "action", refs);
    }
    for (const [ref, ctx] of refs) {
      const quest = questOf.get(ref);
      if (ctx === "action" && quest && quests.has(quest)) {
        // Keyed by what's shown: two zones or events with the same name read as one line.
        const label = name(id);
        add(drivers, quest, `${kind}/${label}`, { kind, name: label });
      }
    }
  }
  return values(drivers);
}

/**
 * Achievements per quest: what its objectives' triggers unlock, advance or start the unlocking
 * event for, plus achievements whose trigger tests the quest or one of its objectives.
 */
export function questToAchievement(
  quests: QuestEntry[],
  achievements: AchievementIndex,
): Map<string, Map<string, AchievementLink>> {
  const result = new Map<string, Map<string, AchievementLink>>();
  for (const quest of quests) {
    const links = new Map<string, AchievementLink>();
    const set = (a: string, link: AchievementLink) => {
      const prev = links.get(a);
      if (!prev || LINK_RANK[link] < LINK_RANK[prev]) links.set(a, link);
    };
    for (const o of quest.objectives) {
      for (const [a, link] of achievements.forObjective(o.id)) set(a, link);
      for (const a of achievements.checking(o.id)) set(a, "affects");
    }
    for (const a of achievements.checking(quest.id)) set(a, "affects");
    if (links.size) result.set(quest.id, links);
  }
  return result;
}

/** Where things are changed, checked or started, by what they are (see `backlinks`). */
export type Backlinks = ReturnType<typeof backlinks>;
