import { obj, refId, str } from "./lookup.ts";
import type { Json, JsonObject, RawBlueprint } from "./scan.ts";

/** Dialog types the game shows without a speaking character: book pages, system events, epilogues. */
const NARRATED_TYPES = new Set(["Book", "StarSystemEvent", "Epilog"]);

export const isNarrated = (dialog: JsonObject) =>
  dialog.IsNarratorText === true || NARRATED_TYPES.has(str(dialog.Type));

/** A conversation's owner: a unit blueprint, or the player character. */
export type DialogOwner = { unit: string } | "player";

/**
 * Owners of conversations, where the files name one. A cue without a speaker is spoken by the
 * conversation's owner, usually the unit clicked in the map, which lives in scene data we don't
 * have. Exact sources only: StartDialog actions naming a companion or the player as owner, and
 * only when every StartDialog for that conversation agrees.
 */
export function dialogOwners(blueprints: Array<[string, RawBlueprint]>): Map<string, DialogOwner> {
  const owners = new Map<string, Set<string>>();
  const visit = (v: Json | undefined): void => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === "object") {
      const dialog = v.$type === "StartDialog" && refId(v.m_Dialogue);
      if (dialog) {
        const owner = obj(v.DialogueOwner);
        // "?" marks an owner we can't name (a scene spawner, the clicked unit, none at all).
        const key =
          owner.$type === "CompanionInParty"
            ? (refId(owner.m_Companion) ?? "?")
            : owner.$type === "PlayerCharacter"
              ? "player"
              : "?";
        let keys = owners.get(dialog);
        if (!keys) owners.set(dialog, (keys = new Set()));
        keys.add(key);
      }
      Object.values(v).forEach(visit);
    }
  };
  for (const [, bp] of blueprints) visit(bp.d);

  const result = new Map<string, DialogOwner>();
  for (const [dialog, keys] of owners) {
    const [key] = keys;
    if (keys.size === 1 && key !== "?")
      result.set(dialog, key === "player" ? "player" : { unit: key });
  }
  return result;
}
