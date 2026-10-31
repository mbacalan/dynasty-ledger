import { readFileSync } from "node:fs";
import type { Json, JsonObject, RawBlueprint, ScanCache } from "./scan.ts";

export const BP_REF = /^!bp_([0-9a-f]{32})$/;

export function refId(v: Json | undefined): string | undefined {
  return typeof v === "string" ? BP_REF.exec(v)?.[1] : undefined;
}

export function refIds(v: Json | undefined): string[] {
  return Array.isArray(v) ? v.map(refId).filter((x): x is string => !!x) : [];
}

export function obj(v: Json | undefined): JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? v : {};
}

export function str(v: Json | undefined): string {
  return typeof v === "string" ? v : "";
}

export function num(v: Json | undefined): number {
  return typeof v === "number" ? v : 0;
}

/** Turns `Heinrix_Romance_Closeness` / `NewFactotum_dialogue` into something readable. */
export function humanize(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

/** Shortens text for inline use, on one line. */
export function clip(s: string, max = 90): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export function cleanText(s: string): string {
  return s
    .replace(/\{([gd])\|[^}]*\}([\s\S]*?)\{\/\1\}/g, "$2")
    .replace(/\{(?:rt_)?mf\|([^|}]*)\|([^}]*)\}/g, "$1/$2")
    .replace(/\{br\}/g, "\n")
    .replace(/<\/?(?:b|i|u|br|uppercase|indent[^>]*|size[^>]*|color[^>]*)>/g, "")
    .trim();
}

export class Lookup {
  readonly blueprints: Record<string, RawBlueprint>;
  private strings: Record<string, { Text: string }>;

  constructor(cache: ScanCache, localizationFile: string) {
    this.blueprints = cache.blueprints;
    const raw = readFileSync(localizationFile, "utf8").replace(/^﻿/, "");
    this.strings = (JSON.parse(raw) as { strings: Record<string, { Text: string }> }).strings;
  }

  bp(id: string | undefined): RawBlueprint | undefined {
    return id ? this.blueprints[id] : undefined;
  }

  data(id: string | undefined): JsonObject {
    return obj(this.bp(id)?.d);
  }

  text(key: Json | undefined): string {
    const k = str(key);
    return k ? cleanText(this.strings[k]?.Text ?? "") : "";
  }

  basename(id: string | undefined): string {
    const p = this.bp(id)?.p ?? "";
    return p.slice(p.lastIndexOf("/") + 1);
  }

  /** Localized display name if the blueprint has one, otherwise its humanized file name. */
  label(id: string | undefined): string {
    const bp = this.bp(id);
    if (!bp) return "(unknown)";
    return this.text(bp.name) || humanize(this.basename(id));
  }

  quote(id: string | undefined, max = 90): string {
    const t = this.text(this.data(id).Text).replace(/\{\/?n\}/g, "");
    if (!t) return `(${humanize(this.basename(id))})`;
    return `“${clip(t, max)}”`;
  }
}
