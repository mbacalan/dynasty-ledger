import { humanize, plainVariants, quoted } from "../shared/text.ts";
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

/** Drops undefined keys, and empty effect lists, so the JSON stays small. Changes `o`. */
export function compact<T extends object>(o: T): T {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || (Array.isArray(v) && v.length === 0 && k.startsWith("fx"))) {
      delete (o as Record<string, unknown>)[k];
    }
  }
  return o;
}

/** Shortens text for inline use, on one line. */
export function clip(s: string, max = 90): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Encyclopedia links: `{g|Encyclopedia:Key}label{/g}`, or `{d|…}` for decision consequences. */
const LINK = /\{([gd])\|([^}]*)\}([\s\S]*?)\{\/\1\}/g;
/** The Rogue Trader's pronouns: `{mf|his|her}` (`rt_mf` reads the same). */
const MF = /\{(?:rt_)?mf\|([^|}]*)\|([^}]*)\}/g;
const TAGS = /<\/?(?:b|i|u|br|uppercase|indent[^>]*|size[^>]*|color[^>]*)>/g;

/**
 * Plain text, for labels: links become their label, "{mf|his|her}" becomes "his/her" and
 * "{nc|one wording|another}" becomes "one wording / another".
 */
export function cleanText(s: string): string {
  return plainVariants(s)
    .replace(LINK, "$3")
    .replace(MF, "$1/$2")
    .replace(/\{br\}/g, "\n")
    .replace(TAGS, "")
    .trim();
}

/**
 * Text keys the game links to the encyclopedia ("Encyclopedia:ShockDamage") → the glossary entry
 * that explains them. Only entries with a description count; an encyclopedia page counts through
 * the glossary entry it points at. Names are matched among these types alone: other blueprints
 * share names ("Warp" is also a story flag).
 */
function glossaryIndex(
  blueprints: Record<string, RawBlueprint>,
  hasText: (key: Json | undefined) => boolean,
): Map<string, string> {
  const name = (bp: RawBlueprint) => bp.p.slice(bp.p.lastIndexOf("/") + 1).replace(/\.jbp$/, "");
  const entries = new Map<string, string>();
  const ambiguous = new Set<string>();
  const add = (key: string, id: string) => {
    if (entries.has(key) && entries.get(key) !== id) ambiguous.add(key);
    else entries.set(key, id);
  };
  const described = (id: string | undefined) =>
    !!id &&
    blueprints[id]?.t === "BlueprintEncyclopediaGlossaryEntry" &&
    hasText(obj(blueprints[id].d).Description);
  for (const [id, bp] of Object.entries(blueprints)) {
    if (described(id)) add(name(bp), id);
  }
  // A glossary entry's own name wins over a page of the same name; pages that share a name but
  // point at different entries are ambiguous, like entries.
  const entryNames = new Set(entries.keys());
  for (const bp of Object.values(blueprints)) {
    if (bp.t !== "BlueprintEncyclopediaPage" || entryNames.has(name(bp))) continue;
    const entry = refId(obj(bp.d).m_GlossaryEntry);
    if (entry && described(entry)) add(name(bp), entry);
  }
  for (const key of ambiguous) entries.delete(key);
  return entries;
}

/** The English text by key, from the text of the game's `enGB.json`. */
export function shippedStrings(localization: string): Map<string, string> {
  const { strings } = JSON.parse(localization.replace(/^\uFEFF/, "")) as {
    strings: Record<string, { Text: string }>;
  };
  return new Map(Object.entries(strings).map(([key, { Text }]) => [key, Text]));
}

export class Lookup {
  readonly blueprints: Record<string, RawBlueprint>;
  private strings: ReadonlyMap<string, string>;
  private glossary: Map<string, string>;
  /** Glossary entries that rich text links to; only these are shipped. */
  readonly linkedGlossary = new Set<string>();

  /** `strings` holds the English text by key: from `enGB.json`, or from the tar's own copies. */
  constructor(cache: ScanCache, strings: ReadonlyMap<string, string>) {
    this.blueprints = cache.blueprints;
    this.strings = strings;
    this.glossary = glossaryIndex(this.blueprints, (key) => !!this.strings.get(str(key)));
  }

  bp(id: string | undefined): RawBlueprint | undefined {
    return id ? this.blueprints[id] : undefined;
  }

  data(id: string | undefined): JsonObject {
    return obj(this.bp(id)?.d);
  }

  text(key: Json | undefined): string {
    const k = str(key);
    return k ? cleanText(this.strings.get(k) ?? "") : "";
  }

  /**
   * Text the app renders with GameText: like `text()`, but "{mf|his|her}" is kept for the
   * save's gender, and links to a described glossary entry become `{g|<entry id>}label{/g}`
   * (`{d|…}` for decision consequences). With `links` off they become their label.
   */
  richText(key: Json | undefined, links = true): string {
    const k = str(key);
    return (k ? (this.strings.get(k) ?? "") : "")
      .replace(LINK, (_, kind: string, target: string, label: string) => {
        const [prefix, name] = target.split(":");
        const entry = links && prefix === "Encyclopedia" ? this.glossary.get(name) : undefined;
        if (!entry) return label;
        this.linkedGlossary.add(entry);
        return `{${kind}|${entry}}${label}{/${kind}}`;
      })
      .replace(MF, "{mf|$1|$2}")
      .replace(/\{br\}/g, "\n")
      .replace(TAGS, "")
      .trim();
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
    return quoted(t, max);
  }
}
