import type { QuestDetails, QuestEntry } from "../shared/schema.ts";
import { humanize } from "../shared/text.ts";
import type { AchievementIndex } from "./achievements.ts";
import { type BuiltDialogs, RELATION_RANK } from "./dialogs.ts";
import {
  type Backlinks,
  QUEST_TYPES,
  questDrivers,
  questToAchievement,
  questToQuest,
} from "./links.ts";
import type { Entry, Live } from "./live.ts";
import { type Lookup, num, obj, refId, refIds, str } from "./lookup.ts";
import { objectiveInternalName } from "./names.ts";

/** Which quest a quest or objective blueprint belongs to (a quest to itself). */
export function questOwners(all: Entry[]): Map<string, string> {
  const questOf = new Map<string, string>();
  for (const [id, bp] of all) {
    if (QUEST_TYPES.has(bp.t)) questOf.set(id, id);
    if (bp.t === "BlueprintQuestObjective") {
      const q = refId(obj(bp.d).m_Quest);
      if (q) questOf.set(id, q);
    }
  }
  return questOf;
}

/**
 * The journal: its groups, and every quest and contract with its steps. `questDetails` holds
 * what only a quest's own page shows. Conversations' quest lists (`entries`) are trimmed here to
 * quests that have a page.
 */
export function buildQuests(
  { all, shipped, ofType }: Live,
  L: Lookup,
  { entries, questDialogs }: Pick<BuiltDialogs, "entries" | "questDialogs">,
  reverse: Backlinks,
  achievements: AchievementIndex,
  questOf: Map<string, string>,
) {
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
            RELATION_RANK[a.rel] - RELATION_RANK[b.rel] ||
            entries[a.id].name.localeCompare(entries[b.id].name),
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
  const drivers = questDrivers(shipped, questOf, withoutConversations, (id) => L.label(id));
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

  return { groups, quests, questDetails, questAchievements };
}
