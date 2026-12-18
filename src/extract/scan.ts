import { type ByteSource, walkTar } from "./tar.ts";

/** Where blueprints sit inside the modding template's tar. */
export const BLUEPRINT_PREFIX = "WhRtModificationTemplate/Blueprints/";
/** One JSON file per text, holding it in every language the game ships. */
const STRINGS_PREFIX = "WhRtModificationTemplate/Strings/";

export interface RawBlueprint {
  /** Blueprint type, e.g. "BlueprintCue". */
  t: string;
  /** Path below Blueprints/ without extension. */
  p: string;
  /** Localization key of the blueprint's display name, when it has one. */
  name?: string;
  /** Compacted `Data`, only kept for types the build step needs. */
  d?: Json;
  /**
   * Deleted by the developers (`Meta.ShadowDeleted`): the file stays, for old saves and
   * references, but it is no longer part of the game.
   */
  del?: true;
}

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

export interface ScanCache {
  source: { tarSize: number; tarMtime: number; gameVersion: string; keep: string };
  scannedAt: string;
  blueprints: Record<string, RawBlueprint>;
}

const KEEP_DATA = new Set([
  "AchievementData",
  "BlueprintEncyclopediaGlossaryEntry",
  "BlueprintEncyclopediaPage",
  "BlueprintQuest",
  "BlueprintQuestContract",
  "BlueprintQuestObjective",
  "BlueprintQuestGroups",
  "BlueprintDialog",
  "BlueprintCue",
  "BlueprintAnswer",
  "BlueprintAnswersList",
  "BlueprintCueSequence",
  "BlueprintSequenceExit",
  "BlueprintCheck",
  "BlueprintBookPage",
  "BlueprintEtude",
  "ActionsHolder",
  "ConditionsHolder",
  // What starts quests outside conversations (see questDrivers in links.ts).
  "BlueprintColonyProject",
  "BlueprintAnomaly",
  "BlueprintScriptZone",
  "BlueprintPointOfInterestBookEvent",
  "BlueprintPointOfInterestCargo",
  "BlueprintPointOfInterestColonyTrait",
  "BlueprintPointOfInterestExpedition",
  "BlueprintPointOfInterestGroundOperation",
  "BlueprintPointOfInterestLoot",
  "BlueprintPointOfInterestResources",
  "BlueprintPointOfInterestStatCheckLoot",
]);

const NOISE_KEYS = new Set([
  "PrototypeLink",
  "m_Overrides",
  "Author",
  "Comment",
  "m_EditorComment",
]);

const NAME_FIELDS = [
  "LocalizedName",
  "m_DisplayNameText",
  "m_DisplayName",
  "AreaName",
  "Title",
  "Name",
  // Colony projects and points of interest; last so it never overrides the fields above.
  "m_Name",
];

/**
 * Changing either list changes what the cache holds, so it forces a rescan; so does the leading
 * number, to be raised when the scan records something new (2: `del`).
 */
export const KEEP_SIGNATURE = ["2", "|", ...[...KEEP_DATA].sort(), "|", ...NAME_FIELDS].join(",");

function isObject(v: Json | undefined): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Localized string fields come in two shapes; both collapse to the key used in enGB.json. */
function locKey(v: JsonObject): string | null | undefined {
  if ("m_JsonPath" in v || "m_Key" in v) {
    const shared = v.Shared;
    if (isObject(shared) && typeof shared.stringkey === "string") return shared.stringkey;
    return typeof v.m_Key === "string" && v.m_Key ? v.m_Key : null;
  }
  if ("stringkey" in v && "assetguid" in v)
    return typeof v.stringkey === "string" ? v.stringkey : null;
  return undefined;
}

function compact(v: Json): Json {
  if (Array.isArray(v)) return v.map(compact);
  if (!isObject(v)) return v;
  const key = locKey(v);
  if (key !== undefined) return key;
  const out: JsonObject = {};
  for (const [k, val] of Object.entries(v)) {
    if (NOISE_KEYS.has(k)) continue;
    if (k === "name" && typeof val === "string" && val.startsWith("$")) continue;
    if (k === "$type" && typeof val === "string") {
      out[k] = val.slice(val.indexOf(", ") + 2);
      continue;
    }
    out[k] = compact(val);
  }
  return out;
}

/** The version in `Version.info`: "<date> <time> <hash> 1.6.1.514 <branch>". */
export function gameVersionOf(versionInfo: string | undefined): string {
  return versionInfo?.split(/\s+/)[3] ?? "unknown";
}

const utf8 = new TextDecoder();

const parse = (bytes: Uint8Array) => JSON.parse(utf8.decode(bytes).replace(/^\uFEFF/, "")) as Json;

/** The text of one of the template's string files in `locale`, with its key. */
function stringOf(file: Json, locale: string): [key: string, text: string] | undefined {
  if (!isObject(file) || typeof file.key !== "string" || !Array.isArray(file.languages)) return;
  const language = file.languages.find((l) => isObject(l) && l.locale === locale);
  return isObject(language) && typeof language.text === "string"
    ? [file.key, language.text]
    : undefined;
}

/**
 * Reads every blueprint in the modding template, keeping names for all and compacted data for
 * the types the build needs. `onProgress` gets the tar offset reached, now and then.
 *
 * With `strings`, the template's own copy of the game's text is collected too (in `locale`), so
 * the tar is all that's needed: on 1.6.1.514 it matches the game's `enGB.json` text for text.
 * That reads another 700 MB, so the CLI, which has the game folder, reads `enGB.json` instead.
 */
export async function scanBlueprints(
  tar: ByteSource,
  onProgress?: (offset: number, blueprints: number) => void,
  strings?: { locale: string; into: Map<string, string> },
): Promise<Record<string, RawBlueprint>> {
  const blueprints: Record<string, RawBlueprint> = {};
  let files = 0;
  let read = 0;
  for await (const entry of walkTar(tar)) {
    if (strings && entry.path.startsWith(STRINGS_PREFIX) && entry.path.endsWith(".json")) {
      const found = stringOf(parse(await entry.read()), strings.locale);
      if (found) strings.into.set(...found);
      if (++read % 2000 === 0) onProgress?.(entry.offset, files);
      continue;
    }
    if (!entry.path.startsWith(BLUEPRINT_PREFIX) || !entry.path.endsWith(".jbp")) continue;
    const raw = parse(await entry.read());
    if (!isObject(raw)) continue;
    const data = raw.Data;
    if (typeof raw.AssetId !== "string" || !isObject(data)) continue;
    const typeField = typeof data.$type === "string" ? data.$type : "";
    const t = typeField.slice(typeField.indexOf(", ") + 2);
    const bp: RawBlueprint = { t, p: entry.path.slice(BLUEPRINT_PREFIX.length, -4) };
    for (const field of NAME_FIELDS) {
      const value = data[field];
      const key = isObject(value) ? locKey(value) : undefined;
      if (key) {
        bp.name = key;
        break;
      }
    }
    if (KEEP_DATA.has(t)) bp.d = compact(data);
    if (isObject(raw.Meta) && raw.Meta.ShadowDeleted === true) bp.del = true;
    blueprints[raw.AssetId] = bp;
    files++;
    if (++read % 2000 === 0) onProgress?.(entry.offset, files);
  }
  return blueprints;
}
