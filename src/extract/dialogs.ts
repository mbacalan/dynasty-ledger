import type {
  AchievementLink,
  AnswerListNode,
  AnswerNode,
  CheckNode,
  CueNode,
  DialogData,
  DialogEntry,
  DialogLink,
  DialogNode,
  Effect,
  ExitNode,
  PageNode,
  QuestRelation,
  Ref,
  SequenceNode,
} from "../shared/schema.ts";
import { isSignificantNode } from "../shared/significance.ts";
import { humanize } from "../shared/text.ts";
import { AchievementIndex } from "./achievements.ts";
import { Describer, skillName, soulShift } from "./describe.ts";
import { answerChecks, type RefContext, refsWithContext } from "./links.ts";
import type { Live } from "./live.ts";
import { compact, type Lookup, num, obj, refId, refIds, str } from "./lookup.ts";
import { dialogNames } from "./names.ts";
import type { Json, JsonObject } from "./scan.ts";
import { dialogOwners, isNarrated } from "./speakers.ts";

export const CATEGORIES: Array<{ id: string; name: string; match: RegExp }> = [
  { id: "prologue", name: "Prologue", match: /^World\/Dialogs\/Ch0/ },
  { id: "ch1", name: "Chapter 1", match: /^World\/Dialogs\/Ch1\// },
  { id: "ch2", name: "Chapter 2", match: /^World\/Dialogs\/Ch2/ },
  { id: "ch3", name: "Chapter 3", match: /^World\/Dialogs\/Ch3\// },
  { id: "ch4", name: "Chapter 4", match: /^World\/Dialogs\/Ch4\// },
  { id: "ch5", name: "Chapter 5", match: /^World\/Dialogs\/Ch5\// },
  { id: "epilogues", name: "Epilogues", match: /^World\/Dialogs\/(Epilogues|TinyEpilogue)\// },
  { id: "companions", name: "Companions", match: /^World\/Dialogs\/Companions\// },
  { id: "dlc1", name: "DLC 1", match: /^DLC\/DLC1\// },
  { id: "dlc2", name: "DLC 2", match: /^DLC\/DLC2\// },
  { id: "dlc3", name: "DLC 3", match: /^DLC\/DLC3\// },
  { id: "dlc4", name: "DLC 4", match: /^DLC\/DLC4\// },
  { id: "conviction", name: "Conviction events", match: /^World\/Dialogs\/SoulMarksEvents\// },
  { id: "travel", name: "Travel prompts", match: /^World\/Dialogs\/TravelPrompts\// },
  { id: "warp", name: "Warp travel", match: /^GlobalMaps\/WarpTravel\// },
  {
    id: "exploration",
    name: "Exploration",
    match: /^(GlobalMaps\/StarSystemObjects|World\/Dialogs\/ExplorationEvents)\//,
  },
  { id: "colonies", name: "Colonies", match: /^GlobalMaps\/Colonization\// },
  { id: "banters", name: "Banters", match: /^World\/Dialogs\/Banters?/ },
  { id: "other", name: "Other", match: /./ },
];

/** Strongest first: a conversation that advances a quest outranks one that mentions it. */
export const RELATION_RANK: Record<QuestRelation, number> = {
  advances: 0,
  mentions: 1,
  indirect: 2,
};

function rawChildren(t: string, d: Record<string, Json>): string[] {
  switch (t) {
    case "BlueprintCue":
      return [...refIds(d.Answers), ...refIds(obj(d.Continue).Cues)];
    case "BlueprintAnswer":
      return refIds(obj(d.NextCue).Cues);
    case "BlueprintAnswersList":
      return refIds(d.Answers);
    case "BlueprintCueSequence":
      return [...refIds(d.Cues), refId(d.m_Exit)].filter((x): x is string => !!x);
    case "BlueprintSequenceExit":
      return [...refIds(d.Answers), ...refIds(obj(d.Continue).Cues)];
    case "BlueprintCheck":
      return [refId(d.m_Success), refId(d.m_Fail)].filter((x): x is string => !!x);
    case "BlueprintBookPage":
      return [...refIds(d.Cues), ...refIds(d.Answers)];
    default:
      return [];
  }
}

export interface BuiltDialogs {
  dialogs: DialogData[];
  entries: Record<string, DialogEntry>;
  /** Per quest or contract, the conversations that touch it. */
  questDialogs: Map<string, DialogLink[]>;
  /** Every counter a conversation changes or checks. */
  flagRefs: Set<string>;
  /** Per achievement and conversation, the strongest link and the first node that has it. */
  achievementLinks: Map<string, Map<string, { node: string; link: AchievementLink }>>;
}

/**
 * Every conversation with its nodes described, and what falls out along the way: the list
 * entries, which quests each touches, the counters and achievements involved. `questOf` maps a
 * quest or objective to its quest.
 */
export function buildDialogs(
  { all, shipped, ofType }: Live,
  L: Lookup,
  achievements: AchievementIndex,
  questOf: Map<string, string>,
): BuiltDialogs {
  // A conversation needs at least one line with text. Nine that aren't marked deleted have none
  // in 1.7.2: one has no lines, four only deleted ones, four lines without text.
  const dialogNodes = new Map<string, string[]>();
  for (const [id] of ofType("BlueprintDialog")) {
    const seen = new Set<string>();
    const stack = refIds(obj(L.data(id).FirstCue).Cues).reverse();
    const order: string[] = [];
    while (stack.length) {
      const n = stack.pop()!;
      const bp = L.bp(n);
      if (seen.has(n) || !bp?.d || bp.del) continue;
      seen.add(n);
      order.push(n);
      stack.push(...rawChildren(bp.t, obj(bp.d)).reverse());
    }
    if (order.some((n) => L.text(L.data(n).Text))) dialogNodes.set(id, order);
  }
  const dialogIds = [...dialogNodes.keys()];
  const categoryOf = (path: string) => CATEGORIES.find((c) => c.match.test(path))!;
  const names = dialogNames(
    dialogIds.map((id) => ({
      id,
      path: L.bp(id)!.p,
      type: str(L.data(id).Type),
      category: categoryOf(L.bp(id)!.p).id,
    })),
    (category) => CATEGORIES.find((c) => c.id === category)!.name,
  );
  const dialogName = (id: string) => names.get(id);
  // Test levels start real conversations with stand-in owners; leave them out.
  const owners = dialogOwners(shipped);

  // The first conversation that reaches each node.
  const nodeDialog = new Map<string, string>();
  for (const [id, order] of dialogNodes) {
    for (const n of order) if (!nodeDialog.has(n)) nodeDialog.set(n, id);
  }

  const checks = answerChecks(all, new Set(dialogIds), nodeDialog);

  const describe = new Describer(L, nodeDialog, dialogName, achievements);

  // Direct and one-hop links come from the Describer. On top of those, mark what an
  // achievement's trigger checks: the subject itself (a line heard, an answer picked, a check
  // passed) or anything its actions change (counters, story states, objectives).
  const addAffects = (fx: Effect[], subject: string, raw: Json) => {
    const refs: Array<[string, RefContext]> = [];
    refsWithContext(raw, "cond", refs);
    const changed = refs.filter(([, ctx]) => ctx === "action").map(([r]) => r);
    const linked = new Set(fx.flatMap((e) => (e.ref?.type === "achievement" ? [e.ref.id] : [])));
    for (const a of new Set([subject, ...changed].flatMap((r) => achievements.checking(r)))) {
      if (linked.has(a)) continue;
      fx.push({
        kind: "achievement",
        text: "affects achievement",
        ref: { type: "achievement", id: a, link: "affects" },
      });
    }
  };

  const achievementLinks = new Map<string, Map<string, { node: string; link: AchievementLink }>>();
  const noteAchievements = (dialog: string, node: string, effects: Effect[] = []) => {
    for (const e of effects) {
      if (e.ref?.type !== "achievement") continue;
      const perDialog = achievementLinks.get(e.ref.id) ?? new Map();
      const prev = perDialog.get(dialog);
      if (!prev || AchievementIndex.stronger(e.ref.link, prev.link)) {
        perDialog.set(dialog, { node, link: e.ref.link });
      }
      achievementLinks.set(e.ref.id, perDialog);
    }
  };

  /** Who speaks a cue the files leave unnamed, where the conversation itself tells us. */
  const ownerName = (dialog: string): string | undefined => {
    const owner = owners.get(dialog);
    if (owner === "player") return "You";
    if (owner) return L.label(owner.unit);
    return isNarrated(L.data(dialog)) ? "Narrator" : undefined;
  };

  // `{nc|first|second}` in a line picks its wording by this component's conditions.
  const wordingIf = (d: JsonObject) => {
    if (!L.richText(d.Text).includes("{nc|")) return undefined;
    const checker = (Array.isArray(d.Components) ? d.Components : [])
      .map(obj)
      .find((c) => c.$type === "DialogueNodeTagConditionsChecker");
    return describe.conditions(checker?._conditions);
  };

  const buildNode = (id: string, dialog: string): DialogNode | undefined => {
    const bp = L.bp(id)!;
    const d = obj(bp.d);
    const showOnce = d.ShowOnce === true || undefined;
    switch (bp.t) {
      case "BlueprintCue": {
        const speaker = obj(d.Speaker);
        // An unnamed speaker's portrait is a unit too: the game shows that unit's face.
        const speakerId = refId(speaker.m_Blueprint) ?? refId(speaker.m_SpeakerPortrait);
        return compact<CueNode>({
          kind: "cue",
          id,
          showOnce,
          text: L.richText(d.Text),
          speaker:
            d.IsNarratorText || speaker.NoSpeaker
              ? "Narrator"
              : speakerId
                ? L.label(speakerId)
                : ownerName(dialog),
          answers: refIds(d.Answers),
          continue: refIds(obj(d.Continue).Cues),
          random: str(obj(d.Continue).Strategy) === "Random" || undefined,
          soul: soulShift(d.SoulMarkShift),
          soulReq: soulShift(d.SoulMarkRequirement),
          textIf: wordingIf(d),
          req: describe.conditions(d.Conditions),
          fx: [...describe.actions(d.OnShow), ...describe.actions(d.OnStop)],
        });
      }
      case "BlueprintAnswer": {
        const tag = str(obj(d.ShowCheck).Type);
        return compact<AnswerNode>({
          kind: "answer",
          id,
          showOnce,
          text: L.richText(d.Text),
          next: refIds(obj(d.NextCue).Cues),
          textIf: wordingIf(d),
          req: describe.conditions(d.ShowConditions),
          selectReq: describe.conditions(d.SelectConditions),
          soul: soulShift(d.SoulMarkShift),
          soulReq: soulShift(d.SoulMarkRequirement),
          checkTag: tag && tag !== "Unknown" ? skillName(tag) : undefined,
          remembered:
            (checks.lines.get(id)?.length ?? 0) + (checks.events.get(id) ?? 0) || undefined,
          rememberedIn: checks.lines.get(id),
          fx: describe.actions(d.OnSelect),
        });
      }
      case "BlueprintAnswersList":
        return compact<AnswerListNode>({
          kind: "list",
          id,
          answers: refIds(d.Answers),
          req: describe.conditions(d.Conditions),
        });
      case "BlueprintCueSequence":
        return compact<SequenceNode>({
          kind: "sequence",
          id,
          cues: refIds(d.Cues),
          exit: refId(d.m_Exit),
          req: describe.conditions(d.Conditions),
        });
      case "BlueprintSequenceExit":
        return compact<ExitNode>({
          kind: "exit",
          id,
          answers: refIds(d.Answers),
          continue: refIds(obj(d.Continue).Cues),
        });
      case "BlueprintCheck":
        return compact<CheckNode>({
          kind: "check",
          id,
          skill: skillName(str(d.Type)),
          dc: num(d.DC),
          difficulty: humanize(str(d.Difficulty)),
          hidden: d.Hidden === true,
          success: refId(d.m_Success),
          fail: refId(d.m_Fail),
          req: describe.conditions(d.Conditions),
          fxSuccess: describe.actions(d.OnCheckSuccessActions),
          fxFail: describe.actions(d.OnCheckFailActions),
        });
      case "BlueprintBookPage":
        return compact<PageNode>({
          kind: "page",
          id,
          showOnce,
          title: L.text(d.Title) || undefined,
          cues: refIds(d.Cues),
          answers: refIds(d.Answers),
          req: describe.conditions(d.Conditions),
          fx: describe.actions(d.OnShow),
        });
      default:
        return undefined;
    }
  };

  const etudeQuests = (etude: string): Set<string> => {
    const refs: Array<[string, RefContext]> = [];
    refsWithContext(L.data(etude), "cond", refs);
    return new Set(refs.filter(([, c]) => c === "action").flatMap(([r]) => questOf.get(r) ?? []));
  };

  const flagRefs = new Set<string>();
  const collectFlags = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(collectFlags);
    else if (v && typeof v === "object") {
      const ref = (v as { ref?: Ref }).ref;
      if (ref?.type === "flag") flagRefs.add(ref.id);
      Object.values(v).forEach(collectFlags);
    }
  };

  const dialogs: DialogData[] = [];
  const entries: Record<string, DialogEntry> = {};
  const questDialogs = new Map<string, DialogLink[]>();

  for (const id of dialogIds) {
    const d = L.data(id);
    const nodes: Record<string, DialogNode> = {};
    for (const n of dialogNodes.get(id)!) {
      const node = buildNode(n, id);
      if (!node) continue;
      const fx = node.fx ?? [];
      addAffects(fx, n, L.data(n));
      if (fx.length) node.fx = fx;
      nodes[n] = node;
      noteAchievements(id, n, [
        ...fx,
        ...(node.kind === "check" ? [...(node.fxSuccess ?? []), ...(node.fxFail ?? [])] : []),
      ]);
    }
    const entry = refIds(obj(d.FirstCue).Cues);
    const startFx = describe.actions(d.StartActions);
    addAffects(startFx, id, d);
    const finishFx = describe.actions(d.FinishActions);
    noteAchievements(id, entry[0] ?? "", [...startFx, ...finishFx]);
    const data = compact<DialogData>({
      id,
      path: L.bp(id)!.p,
      entry,
      req: describe.conditions(d.Conditions),
      startFx,
      finishFx,
      nodes,
    });
    dialogs.push(data);
    collectFlags(data);

    const refs: Array<[string, RefContext]> = [];
    refsWithContext(d, "cond", refs);
    for (const n of dialogNodes.get(id)!) refsWithContext(L.data(n), "cond", refs);
    // Action holders are reusable action lists a node runs; what they do is what the node does.
    const holders = new Set<string>();
    for (let i = 0; i < refs.length; i++) {
      const [r, ctx] = refs[i];
      if (ctx !== "action" || holders.has(r) || L.bp(r)?.t !== "ActionsHolder") continue;
      holders.add(r);
      refsWithContext(L.data(r), "action", refs);
    }
    const rel = new Map<string, QuestRelation>();
    const setRel = (q: string, r: QuestRelation) => {
      const prev = rel.get(q);
      if (!prev || RELATION_RANK[r] < RELATION_RANK[prev]) rel.set(q, r);
    };
    for (const [r, ctx] of refs) {
      const q = questOf.get(r);
      if (q) setRel(q, ctx === "action" ? "advances" : "mentions");
      else if (ctx === "action" && L.bp(r)?.t === "BlueprintEtude") {
        for (const eq of etudeQuests(r)) setRel(eq, "indirect");
      }
    }
    const quests = [...rel]
      .map(([q, r]) => ({ id: q, rel: r }))
      .sort((a, b) => RELATION_RANK[a.rel] - RELATION_RANK[b.rel]);
    for (const q of quests) {
      const list = questDialogs.get(q.id) ?? [];
      list.push({ id, rel: q.rel });
      questDialogs.set(q.id, list);
    }

    const speakers = new Map<string, number>();
    for (const node of Object.values(nodes)) {
      if (node.kind === "cue" && node.speaker && !["Narrator", "You"].includes(node.speaker)) {
        speakers.set(node.speaker, (speakers.get(node.speaker) ?? 0) + 1);
      }
    }
    const path = L.bp(id)!.p;
    entries[id] = {
      id,
      name: names.get(id)!,
      category: categoryOf(path).id,
      speakers: [...speakers]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([s]) => s),
      quests,
      nodeCount: Object.keys(nodes).length,
      significant: Object.values(nodes).filter(isSignificantNode).length,
    };
  }

  return { dialogs, entries, questDialogs, flagRefs, achievementLinks };
}
