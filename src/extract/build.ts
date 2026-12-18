import type {
  AchievementLink,
  BackgroundEntry,
  AnswerListNode,
  AnswerNode,
  AtlasIndex,
  Category,
  CheckNode,
  CueNode,
  DialogData,
  DialogEntry,
  DialogLink,
  DialogNode,
  Effect,
  ExitNode,
  FlagEntry,
  FlagLinks,
  Glossary,
  PageNode,
  QuestDetails,
  QuestEntry,
  QuestRelation,
  Ref,
  SequenceNode,
  SoulDirection,
} from "../shared/schema.ts";
import { isSignificantNode } from "../shared/significance.ts";
import { humanize } from "../shared/text.ts";
import { AchievementIndex } from "./achievements.ts";
import { Describer, skillName, soulShift } from "./describe.ts";
import {
  QUEST_TYPES,
  answerChecks,
  backlinks,
  questDrivers,
  questToAchievement,
  questToQuest,
  type RefContext,
  refsWithContext,
} from "./links.ts";
import { type Lookup, num, obj, refId, refIds, str } from "./lookup.ts";
import { companionByName, companionByPath, companions, flagTests } from "./flags.ts";
import { dialogNames, objectiveInternalName } from "./names.ts";
import { searchCorpus } from "./search.ts";
import type { Json, JsonObject, ScanCache } from "./scan.ts";
import { dialogOwners, isNarrated } from "./speakers.ts";

// Test content lives under QA/, Test/, Tests/, Test_<Something>/, TestArea_<Something>/ or
// <Something>_TestPolygon/; cut content under …_Deleted/ or _ToDelete/. Most cut content is
// marked deleted instead (see build).
const EXCLUDED =
  /^QA\/|(^|\/)Tests?(_[A-Za-z]+)?\/|(^|\/)TestArea_[A-Za-z]+\/|_TestPolygon\/|_Deleted\/|(^|\/)_ToDelete\/|^Obsolete\//;

const CATEGORIES: Array<{ id: string; name: string; match: RegExp }> = [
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

function compact<T extends object>(o: T): T {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || (Array.isArray(v) && v.length === 0 && k.startsWith("fx"))) {
      delete (o as Record<string, unknown>)[k];
    }
  }
  return o;
}

export function build(cache: ScanCache, lookup: Lookup, locale: string) {
  const L = lookup;
  // Blueprints the developers deleted stay in the files (12,569 of 207,538 in 1.7.2: old drafts,
  // superseded copies, the empty twin of every colony contract). The lookup still names them
  // where something live refers to one, but nothing is built from them.
  const all = Object.entries(cache.blueprints).filter(([, bp]) => !bp.del);
  const ofType = (t: string) => all.filter(([, bp]) => bp.t === t && !EXCLUDED.test(bp.p));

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
  const owners = dialogOwners(all.filter(([, bp]) => !EXCLUDED.test(bp.p)));

  // The first conversation that reaches each node.
  const nodeDialog = new Map<string, string>();
  for (const [id, order] of dialogNodes) {
    for (const n of order) if (!nodeDialog.has(n)) nodeDialog.set(n, id);
  }

  const checks = answerChecks(all, new Set(dialogIds), nodeDialog);

  const achievements = new AchievementIndex(cache.blueprints, L);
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

  const questOf = new Map<string, string>();
  for (const [id, bp] of all) {
    if (QUEST_TYPES.has(bp.t)) questOf.set(id, id);
    if (bp.t === "BlueprintQuestObjective") {
      const q = refId(obj(bp.d).m_Quest);
      if (q) questOf.set(id, q);
    }
  }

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
  const rank: Record<QuestRelation, number> = { advances: 0, mentions: 1, indirect: 2 };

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
      if (!prev || rank[r] < rank[prev]) rel.set(q, r);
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
      .sort((a, b) => rank[a.rel] - rank[b.rel]);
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

  const reverse = backlinks(dialogs);
  for (const data of dialogs) {
    const referencedBy = reverse.referencedBy.get(data.id);
    if (referencedBy) data.referencedBy = referencedBy;
  }

  const groupsData = obj(ofType("BlueprintQuestGroups")[0]?.[1].d);
  const groups = (Array.isArray(groupsData.Groups) ? groupsData.Groups : [])
    .map(obj)
    .sort((a, b) => num(a.Order) - num(b.Order))
    .map((g) => ({ id: str(g.Id), name: L.text(g.Name) || humanize(str(g.Id)) }));

  // Built beside each quest rather than in it: they ship per quest, for its page only.
  const questDetails = new Map<string, QuestDetails>();
  const quests: QuestEntry[] = [...ofType("BlueprintQuest"), ...ofType("BlueprintQuestContract")]
    .map(([id, bp]) => {
      const d = obj(bp.d);
      const objectiveIds = refIds(d.m_Objectives);
      // Addendums are notes the journal shows under the objective that lists them. None is
      // listed twice in 1.6.1; if one ever is, the first listing wins.
      const parentOf = new Map<string, string>();
      for (const o of objectiveIds) {
        for (const a of refIds(L.data(o).m_Addendums)) {
          if (objectiveIds.includes(a) && !parentOf.has(a)) parentOf.set(a, o);
        }
      }
      questDetails.set(id, {
        description: L.richText(d.Description),
        completion: L.richText(d.CompletionText),
        dialogs: (questDialogs.get(id) ?? []).sort(
          (a, b) =>
            rank[a.rel] - rank[b.rel] || entries[a.id].name.localeCompare(entries[b.id].name),
        ),
        links: Object.fromEntries(
          objectiveIds.flatMap((o) => {
            const links = reverse.objectives.get(o);
            return links ? [[o, links]] : [];
          }),
        ),
      });
      return {
        id,
        title: L.text(d.Title),
        ...(L.text(d.Place) && { place: L.text(d.Place) }),
        group: str(d.m_Group) || "None",
        type: str(d.m_Type),
        path: bp.p,
        objectives: objectiveIds.map((o) => {
          const od = L.data(o);
          const title = L.richText(od.Title);
          const description = L.richText(od.Description);
          const internalName = !title && !description ? objectiveInternalName(L.basename(o)) : "";
          const addendum = str(od.m_Type) === "Addendum";
          const destination = L.text(od.Destination);
          const parent = addendum ? parentOf.get(o) : undefined;
          return {
            id: o,
            title,
            description,
            addendum,
            hidden: od.m_Hidden === true,
            ...(parent && { parent }),
            ...(destination && { destination }),
            ...(internalName && { internalName }),
          };
        }),
      };
    })
    // A quest with no objectives can't progress. The 28 in 1.6.1 were empty shells
    // (ContractN_quest) beside the real contract (ContractN_q); they are marked deleted, so this
    // only guards against one that isn't.
    .filter((q) => q.objectives.length > 0)
    // Superseded drafts the files still hold, marked in their own text. In 1.7.2 there are two,
    // both from DLC 4, and nothing in the game refers to either.
    .filter((q) => !/^\[draft\]/i.test(q.title))
    .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));

  // Conversations also touch quests that have no page (tests, drafts, empty ones).
  const questIds = new Set(quests.map((q) => q.id));
  for (const entry of Object.values(entries)) {
    entry.quests = entry.quests.filter((q) => questIds.has(q.id));
  }

  const withoutConversations = new Set(
    quests.filter((q) => !questDetails.get(q.id)!.dialogs.length).map((q) => q.id),
  );
  const drivers = questDrivers(
    all.filter(([, bp]) => !EXCLUDED.test(bp.p)),
    questOf,
    withoutConversations,
    (id) => L.label(id),
  );
  const questAchievements = questToAchievement(quests, achievements);
  const relatedQuests = questToQuest(
    all,
    questOf,
    new Set(quests.filter((q) => q.title).map((q) => q.id)),
  );
  for (const quest of quests) {
    const linked = questAchievements.get(quest.id);
    if (linked) quest.achievements = [...linked].map(([id, link]) => ({ id, link }));
    const related = relatedQuests.get(quest.id);
    if (related) quest.related = related;
    const driven = drivers.get(quest.id);
    if (driven) quest.drivers = driven;
  }

  // Star systems and space combat are areas too, as far as the history log is concerned.
  const areas = Object.fromEntries(
    all
      .filter(
        ([, bp]) =>
          /^Blueprint(\w*Area|StarSystemMap|GlobalMap)$/.test(bp.t) && !EXCLUDED.test(bp.p),
      )
      .map(([id]) => [id, L.label(id)]),
  );

  const backgrounds: Record<string, BackgroundEntry> = {};
  for (const [id, bp] of all) {
    const name = L.text(bp.name);
    if (!name || EXCLUDED.test(bp.p)) continue;
    if (/^Backgrounds\/Homeworlds\/[^/]+\/[^/]+_Homeworld$/.test(bp.p)) {
      backgrounds[id] = { kind: "homeworld", name };
    } else if (/^Backgrounds\/Occupations\/[^/]+\/[^/]+_Occupation$/.test(bp.p)) {
      backgrounds[id] = { kind: "origin", name };
    } else if (bp.t === "BlueprintCareerPath" && bp.p.startsWith("Classes/")) {
      backgrounds[id] = { kind: "career", name };
    }
  }

  const convictions: Partial<Record<SoulDirection, string>> = {};
  for (const [id, bp] of all) {
    const dir = /^SoulMarks\/(Faith|Hope|Corruption)SoulMark_Base$/.exec(bp.p)?.[1];
    if (dir) convictions[dir as SoulDirection] = id;
  }

  const companionList = companions(all, L);
  const tests = flagTests(
    all.filter(([, bp]) => !EXCLUDED.test(bp.p)),
    new Set(ofType("BlueprintUnlockableFlag").map(([id]) => id)),
  );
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

  const categories: Category[] = CATEGORIES.map(({ id, name }) => ({ id, name }));
  const index: AtlasIndex = {
    gameVersion: cache.source.gameVersion,
    builtAt: new Date().toISOString(),
    locale,
    groups,
    categories,
    quests,
    dialogs: entries,
    flags,
    areas,
    backgrounds,
    achievements: achievements.entries(achievementLinks, questAchievements),
    convictions,
  };
  // Read after everything above, so it holds every entry the shipped text links to.
  const glossary: Glossary = Object.fromEntries(
    [...L.linkedGlossary].map((id) => [
      id,
      {
        title: L.text(L.data(id).Title) || L.label(id),
        text: L.richText(L.data(id).Description, false),
      },
    ]),
  );
  return {
    index,
    dialogs,
    search: searchCorpus(dialogs, quests, questDetails),
    glossary,
    questDetails: quests.map((q) => [q.id, questDetails.get(q.id)!] as const),
    flagLinks,
  };
}
