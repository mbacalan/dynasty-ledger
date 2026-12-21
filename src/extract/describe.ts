import type {
  AchievementLink,
  CompanionPlace,
  Conditions,
  Effect,
  EtudeFlag,
  FactStatus,
  ObjectiveChange,
  Operand,
  Ref,
  Requirement,
  SoulDirection,
  SoulShift,
  Test,
} from "../shared/schema.ts";
import type { AchievementIndex } from "./achievements.ts";
import { humanize } from "../shared/text.ts";
import { clip, type Lookup, num, obj, refId, refIds, str } from "./lookup.ts";
import { objectiveInternalName } from "./names.ts";
import type { Json, JsonObject } from "./scan.ts";

export const SOUL_LABEL: Record<SoulDirection, string> = {
  Faith: "Dogmatic",
  Hope: "Iconoclast",
  Corruption: "Heretic",
};

const NOISE_ACTIONS = new Set([
  "Play2DSound",
  "Play3DSound",
  "PlayAnimationOneShot",
  "SetForcedSoundState",
  "SetSoundState",
  "SpawnFx",
  "CameraToPosition",
  "UnitLookAt",
  "DialogueCueFadeOn",
  "DialogueCueFadeOff",
  "SetDialogPosition",
  "PlayCustomMusic",
  "StopCustomMusic",
  "SetMusicSoundState",
  "SetCutsceneAuraVisual",
  "GainExp",
]);

const ETUDE_STATES: EtudeFlag[] = [
  "NotStarted",
  "Started",
  "Playing",
  "CompletionInProgress",
  "Completed",
];

export function soulShift(v: Json | undefined): SoulShift | undefined {
  const o = obj(v);
  const dir = str(o.Direction);
  const value = num(o.Value);
  if (!value || !(dir in SOUL_LABEL)) return undefined;
  return { dir: dir as SoulDirection, value };
}

export function skillName(type: string): string {
  const s = type.replace(/^(Skill|Warhammer|Check)/, "");
  return s.startsWith("Lore") ? `Lore (${s.slice(4)})` : humanize(s);
}

const COMPANION_PLACES: Array<[string, CompanionPlace]> = [
  ["MatchWhenActive", "InParty"],
  ["MatchWhenDetached", "InPartyDetached"],
  ["MatchWhenRemote", "Remote"],
  ["MatchWhenEx", "ExCompanion"],
];

const FACT_STATES = new Set<string>(["None", "Started", "Completed", "Failed"]);

/** "None" is the game's word for a quest or objective that hasn't been given. */
const factState = (state: Json | undefined) =>
  str(state) === "None" ? "not started" : str(state).toLowerCase();

function status(
  on: "quest" | "objective",
  id: string | undefined,
  state: Json | undefined,
): Test | undefined {
  return id && FACT_STATES.has(str(state))
    ? { on, id, state: str(state) as FactStatus }
    : undefined;
}

function seen(
  on: "answer" | "cue" | "list" | "dialog",
  id: string | undefined,
  c: JsonObject,
): Test | undefined {
  return id ? { on, id, ...(c.CurrentDialog === true && { local: true as const }) } : undefined;
}

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

function actionList(v: Json | undefined): Json[] {
  if (Array.isArray(v)) return v;
  const actions = obj(v).Actions;
  return Array.isArray(actions) ? actions : [];
}

export function conditionsText(c: Conditions): string {
  const parts = c.items.map((i) =>
    "items" in i ? `(${conditionsText(i)})` : `${i.not ? "not " : ""}${i.text}`,
  );
  const joined = parts.join(c.op === "or" ? " or " : " and ");
  return c.not ? `not (${joined})` : joined;
}

export class Describer {
  private lookup: Lookup;
  /** Which dialog a node was first reached from, for linking conditions to their source. */
  private nodeDialog: Map<string, string>;
  private dialogName: (id: string) => string | undefined;
  private achievements: AchievementIndex;

  constructor(
    lookup: Lookup,
    nodeDialog: Map<string, string>,
    dialogName: (id: string) => string | undefined,
    achievements: AchievementIndex,
  ) {
    this.lookup = lookup;
    this.nodeDialog = nodeDialog;
    this.dialogName = dialogName;
    this.achievements = achievements;
  }

  /** The name is left out of the text: the UI resolves it so hidden achievements can stay blurred. */
  private achievementEffects(ids: string[], link: AchievementLink): Effect[] {
    const verb = {
      unlocks: "unlocks",
      advances: "advances",
      leads: "leads to",
      affects: "affects",
    };
    return ids.map((id) => ({
      kind: "achievement",
      text: `${verb[link]} achievement`,
      ref: { type: "achievement", id, link },
    }));
  }

  /**
   * A conversation by name, linked when it has a page: tests, empty shells and cut drafts are
   * referenced too, and have none.
   */
  private dialog(id: string | undefined): { name: string; ref?: Ref } {
    const name = id && this.dialogName(id);
    if (name) return { name, ref: { type: "dialog", id: id! } };
    return { name: id ? humanize(this.lookup.basename(id)) : "?" };
  }

  private nodeRef(id: string | undefined): Ref | undefined {
    const dialog = id && this.nodeDialog.get(id);
    return dialog ? { type: "dialog", id: dialog, node: id } : undefined;
  }

  private questOfObjective(id: string | undefined): string | undefined {
    return refId(this.lookup.data(id).m_Quest);
  }

  private objectiveText(
    id: string | undefined,
    set?: ObjectiveChange,
  ): { text: string; noun: "objective" | "addendum"; ref?: Ref } {
    const quest = this.questOfObjective(id);
    const where = quest && this.lookup.label(quest);
    // As the quest pages show it: title, else description (addenda), else a readable file name.
    const data = this.lookup.data(id);
    const name =
      this.lookup.text(data.Title) ||
      clip(this.lookup.text(data.Description)) ||
      objectiveInternalName(this.lookup.basename(id));
    return {
      noun: str(data.m_Type) === "Addendum" ? "addendum" : "objective",
      text: name
        ? `“${name}”${where ? ` (${where})` : ""}`
        : `(unnamed step${where ? ` of ${where}` : ""})`,
      ref: quest ? { type: "quest", id: quest, objective: id, ...(set && { set }) } : undefined,
    };
  }

  private flagName(id: string | undefined): string {
    return humanize(this.lookup.basename(id));
  }

  private evaluator(v: Json | undefined): { text: string; ref?: Ref; operand?: Operand } {
    const e = obj(v);
    switch (str(e.$type)) {
      case "IntConstant":
        return { text: String(num(e.Value)), operand: num(e.Value) };
      case "FlagValue": {
        const id = refId(e.m_Flag);
        return {
          text: this.flagName(id),
          ref: id ? { type: "flag", id } : undefined,
          operand: id ? { flag: id } : undefined,
        };
      }
      case "ItemsCount":
        return { text: `number of ${this.lookup.label(refId(e.m_Item))}` };
      case "CurrentPartySize":
        return { text: "party size" };
      case "SoulMarkRank":
        return { text: `${SOUL_LABEL[str(e.SoulMark) as SoulDirection] ?? str(e.SoulMark)} rank` };
      default:
        return { text: humanize(str(e.$type)) || "?" };
    }
  }

  conditions(checker: Json | undefined, not = false): Conditions | undefined {
    const c = obj(checker);
    const list = Array.isArray(c.Conditions) ? c.Conditions : [];
    if (!list.length) return undefined;
    return {
      op: str(c.Operation) === "Or" ? "or" : "and",
      ...(not && { not: true }),
      items: list.map((x) => this.condition(obj(x))),
    };
  }

  /** Holders can hold holders; none in 1.7.2 loops, but a file could. */
  private holders = new Set<string>();

  private condition(c: JsonObject): Requirement | Conditions {
    const not = c.Not === true;
    if (str(c.$type) === "OrAndLogic") {
      return this.conditions(c.ConditionsChecker, not) ?? { text: "always", not };
    }
    // Conditions kept in a blueprint of their own, to share between nodes: shown in place.
    const holder = str(c.$type) === "CheckConditionsHolder" ? refId(c.ConditionsHolder) : undefined;
    if (holder && !this.holders.has(holder) && this.lookup.bp(holder)?.d) {
      this.holders.add(holder);
      const held = this.conditions(this.lookup.data(holder).Conditions, not);
      this.holders.delete(holder);
      return held ?? { text: "always", not };
    }
    const r = this.requirement(c);
    return not ? { ...r, not: true } : r;
  }

  private requirement(c: JsonObject): Requirement {
    const L = this.lookup;
    const type = str(c.$type);
    switch (type) {
      case "AnswerSelected": {
        const id = refId(c.m_Answer);
        const scope = c.CurrentDialog ? " in this conversation" : "";
        return {
          text: `picked ${L.quote(id)}${scope}`,
          ref: this.nodeRef(id),
          test: seen("answer", id, c),
        };
      }
      case "CueSeen": {
        const id = refId(c.m_Cue);
        const scope = c.CurrentDialog ? " in this conversation" : "";
        return {
          text: `heard ${L.quote(id)}${scope}`,
          ref: this.nodeRef(id),
          test: seen("cue", id, c),
        };
      }
      case "AnswerListShown": {
        const id = refId(c.m_AnswersList);
        return {
          text: "saw this set of options before",
          ref: this.nodeRef(id),
          test: seen("list", id, c),
        };
      }
      case "DialogSeen": {
        const id = refId(c.m_Dialog);
        const { name, ref } = this.dialog(id);
        return { text: `had the conversation “${name}”`, ref, test: seen("dialog", id, c) };
      }
      case "CheckPassed":
      case "CheckFailed": {
        const id = refId(c.m_Check);
        const check = L.data(id);
        const verb = type === "CheckPassed" ? "passed" : "failed";
        return {
          text: `${verb} ${skillName(str(check.Type))} check (DC ${num(check.DC)})`,
          ref: this.nodeRef(id),
        };
      }
      case "CompanionInParty": {
        const id = refId(c.m_companion);
        const places = COMPANION_PLACES.filter(([field]) => c[field] === true).map(([, p]) => p);
        return {
          text: `${L.label(id)} in party`,
          test: !id
            ? undefined
            : {
                on: "companion",
                id,
                with: places,
                ...(c.IncludeDead === true && { dead: true as const }),
              },
        };
      }
      case "CompanionIsDead":
        return { text: `${L.label(refId(c.m_companion))} is dead` };
      case "EtudeStatus": {
        const states = ETUDE_STATES.filter((s) => c[s] === true).map((s) =>
          humanize(s).toLowerCase(),
        );
        const id = refId(c.m_Etude);
        return {
          text: `story state “${humanize(L.basename(id))}” is ${states.join("/")}`,
          test: !id
            ? undefined
            : { on: "etude", id, states: ETUDE_STATES.filter((s) => c[s] === true) },
        };
      }
      case "ObjectiveStatus": {
        const id = refId(c.m_QuestObjective);
        const o = this.objectiveText(id);
        return {
          text: `${o.noun} ${o.text} is ${factState(c.State)}`,
          ref: o.ref,
          test: status("objective", id, c.State),
        };
      }
      case "QuestStatus": {
        const id = refId(c.m_Quest);
        return {
          text: `quest “${L.label(id)}” is ${factState(c.State)}`,
          ref: id ? { type: "quest", id } : undefined,
          test: status("quest", id, c.State),
        };
      }
      case "FlagUnlocked": {
        const id = refId(c.m_ConditionFlag);
        const values = Array.isArray(c.SpecifiedValues)
          ? c.SpecifiedValues.filter((v) => typeof v === "number")
          : [];
        const except = c.ExceptSpecifiedValues === true;
        const suffix = values.length ? ` (${except ? "not " : ""}${values.join(", ")})` : "";
        return {
          text: `${this.flagName(id)} is set${suffix}`,
          ref: id ? { type: "flag", id } : undefined,
          test: !id
            ? undefined
            : {
                on: "flag",
                id,
                ...(values.length > 0 && { values, ...(except && { except: true as const }) }),
              },
        };
      }
      case "FlagInRange": {
        const id = refId(c.m_Flag);
        const min = num(c.MinValue);
        const max = num(c.MaxValue);
        return {
          text: `${this.flagName(id)} ${min === max ? `= ${min}` : `between ${min} and ${max}`}`,
          ref: id ? { type: "flag", id } : undefined,
          test: !id ? undefined : { on: "range", id, min, max },
        };
      }
      case "GreaterThan":
      case "LessThan":
      case "EqualTo": {
        const left = this.evaluator(c.Value);
        const right = this.evaluator(c.MinValue ?? c.MaxValue);
        const op =
          type === "EqualTo"
            ? "="
            : type === "GreaterThan"
              ? c.OrEqualTo
                ? "≥"
                : ">"
              : c.OrEqualTo
                ? "≤"
                : "<";
        return {
          text: `${left.text} ${op} ${right.text}`,
          ref: left.ref ?? right.ref,
          test:
            left.operand !== undefined && right.operand !== undefined && c.FloatValues !== true
              ? { on: "compare", op, left: left.operand, right: right.operand }
              : undefined,
        };
      }
      case "CheckIsPlayerDominantSoulmark": {
        const dir = str(c.m_Direction);
        return {
          text: `dominant conviction is ${SOUL_LABEL[dir as SoulDirection] ?? dir}`,
          test: dir in SOUL_LABEL ? { on: "conviction", is: dir as SoulDirection } : undefined,
        };
      }
      case "PcMale":
      case "PcFemale":
        return {
          text: `Rogue Trader is ${type === "PcMale" ? "male" : "female"}`,
          test: { on: "gender", is: type === "PcMale" ? "Male" : "Female" },
        };
      case "False":
        return { text: "never", test: { on: "never" } };
      case "ItemsEnough":
        return {
          text: c.Money
            ? "has enough money"
            : `has ${L.label(refId(c.m_ItemToCheck))} ×${num(c.Quantity)}`,
        };
      case "HasFact":
      case "ContextConditionPlayerHasFact":
      case "ContextConditionHasFact": {
        const id = refId(c.m_Fact);
        // Only the Rogue Trader's own features are in what the app reads of a save.
        const own =
          type === "ContextConditionPlayerHasFact" ||
          (type === "HasFact" && str(obj(c.Unit).$type) === "PlayerCharacter");
        return { text: `has “${L.label(id)}”`, test: own && id ? { on: "fact", id } : undefined };
      }
      case "CurrentChapter":
        return { text: `chapter ${num(c.Chapter)}`, test: { on: "chapter", is: num(c.Chapter) } };
      case "FactionReputationLevelReached":
        return {
          text: `${humanize(str(c.m_Faction))} reputation level ≥ ${num(c.m_ReputationLvl)}`,
        };
      case "CurrentAreaIs": {
        const id = refId(c.m_Area);
        return { text: `in ${L.label(id)}`, test: !id ? undefined : { on: "area", id } };
      }
      case "AreaVisited": {
        const id = refId(c.m_Area);
        return {
          text: `visited ${L.label(id)}`,
          test: !id ? undefined : { on: "area", id, visited: true },
        };
      }
      case "IsAchievementUnlocked":
        return {
          text: `achievement “${this.achievements.name(refId(c.m_AchievementDataReference))}” earned`,
        };
      default: {
        const firstRef = Object.values(c).map(refId).find(Boolean);
        return { text: humanize(type).toLowerCase() + (firstRef ? ` “${L.label(firstRef)}”` : "") };
      }
    }
  }

  actions(list: Json | undefined, when?: string): Effect[] {
    const out: Effect[] = [];
    for (const a of actionList(list)) this.action(obj(a), when, out);
    return out;
  }

  private action(a: JsonObject, when: string | undefined, out: Effect[]) {
    const L = this.lookup;
    const type = str(a.$type);
    const push = (e: Effect) => out.push(when ? { ...e, when } : e);
    switch (type) {
      case "IncrementFlagValue": {
        const id = refId(a.m_Flag);
        const v = obj(a.Value);
        const amount =
          str(v.$type) === "IntConstant" ? signed(num(v.Value)) : `+ ${this.evaluator(v).text}`;
        push({
          kind: "flag",
          text: `${this.flagName(id)} ${amount}`,
          ref: id ? { type: "flag", id } : undefined,
        });
        return;
      }
      case "UnlockFlag": {
        const id = refId(a.m_flag);
        const value = num(a.flagValue);
        push({
          kind: "flag",
          text: `${this.flagName(id)} set${value ? ` to ${value}` : ""}`,
          ref: id ? { type: "flag", id } : undefined,
        });
        return;
      }
      case "LockFlag": {
        const id = refId(a.m_Flag);
        push({
          kind: "flag",
          text: `${this.flagName(id)} cleared`,
          ref: id ? { type: "flag", id } : undefined,
        });
        return;
      }
      case "GiveObjective": {
        const id = refId(a.m_Objective);
        const o = this.objectiveText(id, "given");
        push({ kind: "quest", text: `new ${o.noun} ${o.text}`, ref: o.ref });
        this.achievementEffects(this.achievements.settingObjective(id, "Started"), "leads").forEach(
          push,
        );
        return;
      }
      case "SetObjectiveStatus": {
        const id = refId(a.m_Objective);
        const failed = str(a.Status) === "Fail";
        const o = this.objectiveText(id, failed ? "failed" : "completed");
        push({
          kind: "quest",
          text: `${o.noun} ${failed ? "failed" : "completed"}: ${o.text}`,
          ref: o.ref,
        });
        const state = failed ? "Failed" : "Completed";
        this.achievementEffects(this.achievements.settingObjective(id, state), "leads").forEach(
          push,
        );
        return;
      }
      case "ActionAchievementUnlock":
      case "ActionAchievementIncrementCounter": {
        const id = refId(a.m_Achievement);
        const link = type === "ActionAchievementUnlock" ? "unlocks" : "advances";
        if (this.achievements.isKnown(id)) this.achievementEffects([id], link).forEach(push);
        return;
      }
      case "FailQuest": {
        const id = refId(a.m_Quest);
        push({
          kind: "quest",
          text: `quest failed: “${L.label(id)}”`,
          ref: id ? { type: "quest", id } : undefined,
        });
        return;
      }
      case "Recruit":
        for (const r of Array.isArray(a.Recruited) ? a.Recruited : []) {
          push({ kind: "companion", text: `${L.label(refId(obj(r).m_CompanionBlueprint))} joins` });
        }
        out.push(...this.actions(a.OnRecruit, when));
        return;
      case "Unrecruit":
        push({ kind: "companion", text: `${L.label(refId(a.m_CompanionBlueprint))} leaves` });
        return;
      case "UnlockCompanionStory":
        push({ kind: "companion", text: `companion story unlocked: ${L.label(refId(a.m_Story))}` });
        return;
      case "GainPF":
        push({ kind: "pf", text: `Profit Factor ${signed(num(a.Value))}` });
        return;
      case "AddItemToPlayer": {
        const q = num(a.Quantity);
        push({
          kind: "item",
          text: `receive ${L.label(refId(a.m_ItemToGive))}${q > 1 ? ` ×${q}` : ""}`,
        });
        return;
      }
      case "RemoveItemFromPlayer":
        push({
          kind: "item",
          text: a.Money ? "lose money" : `lose ${L.label(refId(a.m_ItemToRemove))}`,
        });
        return;
      case "GainFactionReputation":
      case "RewardReputation":
        push({
          kind: "reputation",
          text: `${humanize(str(a.Faction))} reputation ${signed(num(a.Reputation))}`,
        });
        return;
      case "RewardSoulMark": {
        const s = soulShift(a.SoulMarkShift);
        if (s) push({ kind: "soul", text: `${SOUL_LABEL[s.dir]} ${signed(s.value)}` });
        return;
      }
      case "StartCombat":
        push({ kind: "combat", text: "combat starts" });
        return;
      case "Kill": {
        const name = str(obj(obj(obj(a.Target).Spawner)).EntityNameInEditor);
        push({ kind: "combat", text: `kills ${name ? humanize(name) : "someone"}` });
        return;
      }
      case "SwitchFaction":
        push({ kind: "combat", text: `switches to faction ${L.label(refId(a.m_Faction))}` });
        return;
      case "StartDialog": {
        const { name, ref } = this.dialog(refId(a.m_Dialogue));
        push({ kind: "dialog", text: `starts conversation “${name}”`, ref });
        return;
      }
      case "StartEtude":
      case "CompleteEtude": {
        const etude = refId(a.Etude);
        const verb = type === "StartEtude" ? "starts" : "completes";
        push({ kind: "story", text: `${verb} story state “${humanize(L.basename(etude))}”` });
        if (type === "StartEtude") {
          this.achievementEffects(this.achievements.startingEtude(etude), "leads").forEach(push);
        }
        return;
      }
      case "Conditional": {
        const cond = this.conditions(a.ConditionsChecker);
        const text = cond ? conditionsText(cond) : "always";
        const join = (t: string) => (when ? `${when}, ${t}` : t);
        out.push(
          ...this.actions(a.IfTrue, join(`if ${text}`)),
          ...this.actions(a.IfFalse, join(`unless ${text}`)),
        );
        return;
      }
      case "RunActionHolder":
        out.push(...this.actions(L.data(refId(a.Holder)).Actions, when));
        return;
      case "ShowPartySelection":
        out.push(...this.actions(a.ActionsAfterPartySelection, when));
        return;
      default: {
        if (NOISE_ACTIONS.has(type) || !type) return;
        const kind = /Colony|Colonies/.test(type) ? "colony" : "other";
        const firstRef = Object.values(a)
          .flatMap((v) => (Array.isArray(v) ? refIds(v) : [refId(v)]))
          .find(Boolean);
        push({
          kind,
          text: humanize(type).toLowerCase() + (firstRef ? `: ${L.label(firstRef)}` : ""),
        });
      }
    }
  }
}
