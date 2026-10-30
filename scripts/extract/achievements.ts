import type { AchievementEntry, AchievementLink } from "../../src/shared/schema.ts";
import { type Lookup, num, obj, refId, str } from "./lookup.ts";
import type { Json, RawBlueprint } from "./scan.ts";
import { STEAM_ACHIEVEMENTS } from "./steamAchievements.ts";

const UNLOCK_ACTIONS = new Set(["ActionAchievementUnlock", "ActionAchievementIncrementCounter"]);

const LINK_RANK: Record<AchievementLink, number> = {
  unlocks: 0,
  advances: 1,
  leads: 2,
  affects: 3,
};

/** Achievement ids unlocked by any action under `v`, including nested Conditional branches. */
function unlockedBy(v: Json | undefined, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => unlockedBy(x, out));
  else if (v && typeof v === "object") {
    if (UNLOCK_ACTIONS.has(str(v.$type))) {
      const id = refId(v.m_Achievement);
      if (id) out.add(id);
    }
    Object.values(v).forEach((x) => unlockedBy(x, out));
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
      const unlocked = [...unlockedBy(bp.d)].filter((a) => this.known.has(a));
      if (!unlocked.length) continue;

      // DLC content lives under DLC/DLCn/ or an etude folder named DLCn_<Name>.
      const dlc = /DLC(\d)/.exec(bp.p)?.[1];
      for (const a of unlocked) {
        const set = this.dlcOf.get(a) ?? new Set();
        set.add(dlc ? (dlcNames.get(`DLC${dlc}`) ?? `DLC ${dlc}`) : "");
        this.dlcOf.set(a, set);
      }

      const components = obj(bp.d).Components;
      for (const component of Array.isArray(components) ? components : []) {
        const c = obj(component);
        const fired = [...unlockedBy(c.Actions)].filter((a) => this.known.has(a));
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

  /** Achievements whose trigger conditions check `id` (a line, answer, flag, etude, quest…). */
  checking(id: string): string[] {
    return [...(this.inputs.get(id) ?? [])];
  }

  entries(
    links: Map<string, Map<string, { node: string; link: AchievementLink }>>,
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
      return [
        {
          id: known.id,
          name: steam.name,
          description: steam.description,
          hidden: steam.hidden,
          target: known.target,
          ...(dlc && { dlc }),
          dialogs,
        },
      ];
    });
  }

  static stronger(a: AchievementLink, b: AchievementLink): boolean {
    return LINK_RANK[a] < LINK_RANK[b];
  }
}
