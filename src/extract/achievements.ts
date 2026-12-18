import type { AchievementEntry, AchievementLink } from "../shared/schema.ts";
import { type Lookup, num, obj, refId, str } from "./lookup.ts";
import type { Json, RawBlueprint } from "./scan.ts";
import { STEAM_ACHIEVEMENTS } from "./steamAchievements.ts";

const UNLOCK_ACTIONS = new Set(["ActionAchievementUnlock", "ActionAchievementIncrementCounter"]);

/** Strongest first; shared so every achievement link is ranked the same way. */
export const LINK_RANK: Record<AchievementLink, number> = {
  unlocks: 0,
  advances: 1,
  leads: 2,
  affects: 3,
};

type Fired = Map<string, "unlocks" | "advances">;

/** Achievements unlocked or advanced by any action under `v`, including nested Conditional branches. */
function unlockedBy(v: Json | undefined, out: Fired = new Map()): Fired {
  if (Array.isArray(v)) v.forEach((x) => unlockedBy(x, out));
  else if (v && typeof v === "object") {
    const id = UNLOCK_ACTIONS.has(str(v.$type)) ? refId(v.m_Achievement) : undefined;
    if (id && out.get(id) !== "unlocks") {
      out.set(id, v.$type === "ActionAchievementUnlock" ? "unlocks" : "advances");
    }
    Object.values(v).forEach((x) => unlockedBy(x, out));
  }
  return out;
}

function startedEtudes(v: Json | undefined, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => startedEtudes(x, out));
  else if (v && typeof v === "object") {
    const etude = v.$type === "StartEtude" ? refId(v.Etude) : undefined;
    if (etude) out.push(etude);
    Object.values(v).forEach((x) => startedEtudes(x, out));
  }
  return out;
}

function allRefs(v: Json | undefined, out: Set<string>) {
  if (typeof v === "string") {
    const id = refId(v);
    if (id) out.add(id);
  } else if (Array.isArray(v)) v.forEach((x) => allRefs(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => allRefs(x, out));
}

/**
 * Most achievements aren't unlocked by dialog nodes themselves but by story events (etudes)
 * that fire when they start, or by quest objectives reaching a state. This index answers
 * "what does starting X / setting objective Y to state Z unlock" and "which achievements does
 * X feed into", so the dialog build can follow one hop from each node.
 */
export class AchievementIndex {
  /** Only achievements Steam knows; dev tests and the console-only platinum trophy are left out. */
  private known = new Map<string, { apiName: string; target: number }>();
  private onEtudeStart = new Map<string, string[]>();
  private onObjectiveState = new Map<string, string[]>();
  private inputs = new Map<string, Set<string>>();
  private dlcOf = new Map<string, Set<string>>();
  private objectiveLinks = new Map<string, Map<string, AchievementLink>>();

  constructor(blueprints: Record<string, RawBlueprint>, lookup: Lookup) {
    for (const [id, bp] of Object.entries(blueprints)) {
      const apiName = str(obj(bp.d).SteamId);
      if (bp.t === "AchievementData" && STEAM_ACHIEVEMENTS[apiName]) {
        this.known.set(id, { apiName, target: num(obj(bp.d).EventsCountForUnlock) });
      }
    }
    const dlcNames = new Map<string, string>();
    for (const [id, bp] of Object.entries(blueprints)) {
      const dlc = /^DLC\/(DLC\d)\//.exec(bp.p)?.[1];
      if (bp.t === "BlueprintDlc" && dlc) dlcNames.set(dlc, lookup.label(id));
    }

    for (const [id, bp] of Object.entries(blueprints)) {
      if (!bp.d || bp.t === "AchievementData") continue;
      const unlocked = [...unlockedBy(bp.d).keys()].filter((a) => this.known.has(a));
      if (!unlocked.length) continue;

      // DLC content lives under DLC/DLCn/ or an etude folder named DLCn_<Name>.
      const dlc = /DLC(\d)/.exec(bp.p)?.[1];
      for (const a of unlocked) {
        const set = this.dlcOf.get(a) ?? new Set();
        set.add(dlc ? (dlcNames.get(`DLC${dlc}`) ?? `DLC ${dlc}`) : "");
        this.dlcOf.set(a, set);
      }
      // A deleted trigger no longer unlocks anything, but its folder still says which DLC the
      // achievement came with: in 1.7.2, one from DLC 4 has no other trigger in these files.
      if (bp.del) continue;

      const components = obj(bp.d).Components;
      for (const component of Array.isArray(components) ? components : []) {
        const c = obj(component);
        const fired = [...unlockedBy(c.Actions).keys()].filter((a) => this.known.has(a));
        if (!fired.length) continue;
        if (bp.t === "BlueprintEtude" && c.$type === "EtudePlayTrigger") {
          this.onEtudeStart.set(id, [...(this.onEtudeStart.get(id) ?? []), ...fired]);
          const checked = new Set<string>();
          allRefs(c.Conditions, checked);
          allRefs(obj(bp.d).ActivationCondition, checked);
          for (const input of checked) {
            const set = this.inputs.get(input) ?? new Set();
            fired.forEach((a) => set.add(a));
            this.inputs.set(input, set);
          }
        }
        if (bp.t === "BlueprintQuestObjective" && c.$type === "ObjectiveStatusTrigger") {
          const key = `${id}:${str(c.objectiveState)}`;
          this.onObjectiveState.set(key, [...(this.onObjectiveState.get(key) ?? []), ...fired]);
        }
      }
    }

    // Needs every unlocking etude known first, hence a second pass.
    for (const [id, bp] of Object.entries(blueprints)) {
      if (bp.t !== "BlueprintQuestObjective" || !bp.d || bp.del) continue;
      const links = new Map<string, AchievementLink>();
      const components = obj(bp.d).Components;
      for (const component of Array.isArray(components) ? components : []) {
        const actions = obj(component).Actions;
        for (const [a, kind] of unlockedBy(actions)) {
          const prev = links.get(a);
          // Several trigger components can touch the same achievement; keep the strongest link.
          if (this.known.has(a) && (!prev || LINK_RANK[kind] < LINK_RANK[prev])) links.set(a, kind);
        }
        for (const etude of startedEtudes(actions)) {
          for (const a of this.startingEtude(etude)) if (!links.has(a)) links.set(a, "leads");
        }
      }
      if (links.size) this.objectiveLinks.set(id, links);
    }
  }

  isKnown(id: string | undefined): id is string {
    return !!id && this.known.has(id);
  }

  name(id: string | undefined): string {
    const apiName = id && this.known.get(id)?.apiName;
    return apiName ? STEAM_ACHIEVEMENTS[apiName].name : "an achievement";
  }

  startingEtude(etude: string | undefined): string[] {
    return (etude && this.onEtudeStart.get(etude)) || [];
  }

  /** `state` uses the objective's own vocabulary: Started, Completed or Failed. */
  settingObjective(objective: string | undefined, state: string): string[] {
    return (objective && this.onObjectiveState.get(`${objective}:${state}`)) || [];
  }

  /** What an objective's own triggers do: unlock, advance, or start the event that unlocks. */
  forObjective(objective: string): Map<string, AchievementLink> {
    return this.objectiveLinks.get(objective) ?? new Map();
  }

  /** Achievements whose trigger conditions check `id` (a line, answer, flag, etude, quest…). */
  checking(id: string): string[] {
    return [...(this.inputs.get(id) ?? [])];
  }

  entries(
    links: Map<string, Map<string, { node: string; link: AchievementLink }>>,
    questLinks: Map<string, Map<string, AchievementLink>>,
  ): AchievementEntry[] {
    const byApiName = new Map([...this.known].map(([id, k]) => [k.apiName, { id, ...k }]));
    return Object.entries(STEAM_ACHIEVEMENTS).flatMap(([apiName, steam]) => {
      const known = byApiName.get(apiName);
      if (!known) return [];
      const dlcs = this.dlcOf.get(known.id) ?? new Set();
      // Base-game achievements that DLC content also advances stay base-game.
      const dlc = dlcs.size && !dlcs.has("") ? [...dlcs][0] : undefined;
      const dialogs = [...(links.get(known.id) ?? [])]
        .map(([dialog, l]) => ({ id: dialog, ...l }))
        .sort((a, b) => LINK_RANK[a.link] - LINK_RANK[b.link]);
      const quests = [...questLinks]
        .flatMap(([quest, byAchievement]) => {
          const link = byAchievement.get(known.id);
          return link ? [{ id: quest, link }] : [];
        })
        .sort((a, b) => LINK_RANK[a.link] - LINK_RANK[b.link]);
      return [
        {
          id: known.id,
          name: steam.name,
          description: steam.description,
          hidden: steam.hidden,
          target: known.target,
          ...(dlc && { dlc }),
          dialogs,
          quests,
        },
      ];
    });
  }

  static stronger(a: AchievementLink, b: AchievementLink): boolean {
    return LINK_RANK[a] < LINK_RANK[b];
  }
}
