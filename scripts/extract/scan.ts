import { mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { config } from "./config.ts";
import { walkTar } from "./tar.ts";

export interface RawBlueprint {
  /** Blueprint type, e.g. "BlueprintCue". */
  t: string;
  /** Path below Blueprints/ without extension. */
  p: string;
  /** Localization key of the blueprint's display name, when it has one. */
  name?: string;
  /** Compacted `Data`, only kept for types the build step needs. */
  d?: Json;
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

/** Changing either list changes what the cache holds, so it forces a rescan. */
const KEEP_SIGNATURE = [...[...KEEP_DATA].sort(), "|", ...NAME_FIELDS].join(",");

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

function gameVersion(): string {
  try {
    return readFileSync(config.versionFile, "utf8").split(/\s+/)[3] ?? "unknown";
  } catch {
    return "unknown";
  }
}

export function scan(): ScanCache {
  const started = Date.now();
  const blueprints: Record<string, RawBlueprint> = {};
  let files = 0;
  for (const entry of walkTar(config.templateTar)) {
    if (!entry.path.startsWith(config.blueprintPrefix) || !entry.path.endsWith(".jbp")) continue;
    const raw = JSON.parse(entry.read().toString("utf8").replace(/^﻿/, "")) as JsonObject;
    const data = raw.Data;
    if (typeof raw.AssetId !== "string" || !isObject(data)) continue;
    const typeField = typeof data.$type === "string" ? data.$type : "";
    const t = typeField.slice(typeField.indexOf(", ") + 2);
    const bp: RawBlueprint = { t, p: entry.path.slice(config.blueprintPrefix.length, -4) };
    for (const field of NAME_FIELDS) {
      const value = data[field];
      const key = isObject(value) ? locKey(value) : undefined;
      if (key) {
        bp.name = key;
        break;
      }
    }
    if (KEEP_DATA.has(t)) bp.d = compact(data);
    blueprints[raw.AssetId] = bp;
    if (++files % 20000 === 0) console.log(`  scanned ${files} blueprints…`);
  }
  const tar = statSync(config.templateTar);
  console.log(`  ${files} blueprints in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  return {
    source: {
      tarSize: tar.size,
      tarMtime: tar.mtimeMs,
      gameVersion: gameVersion(),
      keep: KEEP_SIGNATURE,
    },
    scannedAt: new Date().toISOString(),
    blueprints,
  };
}

/**
 * Rescans only when forced, when the game's modding template changed (e.g. after a patch), or
 * when KEEP_DATA or NAME_FIELDS changed, since the cache would lack the new data.
 */
export function loadOrScan(force: boolean): ScanCache {
  if (!force && existsSync(config.cacheFile)) {
    const cache = JSON.parse(
      gunzipSync(readFileSync(config.cacheFile)).toString("utf8"),
    ) as ScanCache;
    const tar = statSync(config.templateTar);
    const sameTar = cache.source.tarSize === tar.size && cache.source.tarMtime === tar.mtimeMs;
    if (sameTar && cache.source.keep === KEEP_SIGNATURE) return cache;
    console.log(
      sameTar
        ? "Kept blueprint data changed since last scan, rescanning."
        : "Modding template changed since last scan, rescanning.",
    );
  }
  console.log(`Scanning ${config.templateTar}`);
  const cache = scan();
  mkdirSync(dirname(config.cacheFile), { recursive: true });
  writeFileSync(config.cacheFile, gzipSync(JSON.stringify(cache)));
  return cache;
}
