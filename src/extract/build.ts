import type {
  AtlasIndex,
  BackgroundEntry,
  Category,
  Glossary,
  SoulDirection,
} from "../shared/schema.ts";
import { AchievementIndex } from "./achievements.ts";
import { buildDialogs, CATEGORIES } from "./dialogs.ts";
import { flagEntries } from "./flags.ts";
import { backlinks } from "./links.ts";
import { type Live, liveBlueprints } from "./live.ts";
import type { Lookup } from "./lookup.ts";
import { buildQuests, questOwners } from "./quests.ts";
import type { ScanCache } from "./scan.ts";
import { searchCorpus } from "./search.ts";

// Star systems and space combat are areas too, as far as the history log is concerned.
function areaNames({ shipped }: Live, L: Lookup): Record<string, string> {
  return Object.fromEntries(
    shipped
      .filter(([, bp]) => /^Blueprint(\w*Area|StarSystemMap|GlobalMap)$/.test(bp.t))
      .map(([id]) => [id, L.label(id)]),
  );
}

/** The character-creation choices and career paths a save can list. */
function backgroundNames({ shipped }: Live, L: Lookup): Record<string, BackgroundEntry> {
  const backgrounds: Record<string, BackgroundEntry> = {};
  for (const [id, bp] of shipped) {
    const name = L.text(bp.name);
    if (!name) continue;
    if (/^Backgrounds\/Homeworlds\/[^/]+\/[^/]+_Homeworld$/.test(bp.p)) {
      backgrounds[id] = { kind: "homeworld", name };
    } else if (/^Backgrounds\/Occupations\/[^/]+\/[^/]+_Occupation$/.test(bp.p)) {
      backgrounds[id] = { kind: "origin", name };
    } else if (bp.t === "BlueprintCareerPath" && bp.p.startsWith("Classes/")) {
      backgrounds[id] = { kind: "career", name };
    }
  }
  return backgrounds;
}

function convictionFacts({ all }: Live): Partial<Record<SoulDirection, string>> {
  const convictions: Partial<Record<SoulDirection, string>> = {};
  for (const [id, bp] of all) {
    const dir = /^SoulMarks\/(Faith|Hope|Corruption)SoulMark_Base$/.exec(bp.p)?.[1];
    if (dir) convictions[dir as SoulDirection] = id;
  }
  return convictions;
}

/**
 * The atlas from a scan: conversations first, then what is derived from them (backlinks, the
 * journal's quests, counters), then the index that ties them together.
 */
export function build(cache: ScanCache, lookup: Lookup, locale: string) {
  const L = lookup;
  const live = liveBlueprints(cache);
  // Deleted blueprints included: a deleted trigger still tells an achievement's DLC.
  const achievements = new AchievementIndex(cache.blueprints, L);
  const questOf = questOwners(live.all);

  const { dialogs, entries, questDialogs, flagRefs, achievementLinks } = buildDialogs(
    live,
    L,
    achievements,
    questOf,
  );
  const reverse = backlinks(dialogs);
  for (const data of dialogs) {
    const referencedBy = reverse.referencedBy.get(data.id);
    if (referencedBy) data.referencedBy = referencedBy;
  }

  const { groups, quests, questDetails, questAchievements } = buildQuests(
    live,
    L,
    { entries, questDialogs },
    reverse,
    achievements,
    questOf,
  );
  const { flags, flagLinks } = flagEntries(live, L, flagRefs, reverse, achievements);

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
    areas: areaNames(live, L),
    backgrounds: backgroundNames(live, L),
    achievements: achievements.entries(achievementLinks, questAchievements),
    convictions: convictionFacts(live),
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
