import { humanize } from "../shared/text.ts";

/** Trailing file-name codes: the kind of event (book event, exploration point…) or an area. */
const TRAILING_CODE = /^(BE|EE|EEP|EP|EPP|ESO|EVE|FF|RM|RVR|[Dd]ialog(ue)?)$/;
/** Leading area codes, e.g. "LT_" for Lower Tunnels; the folders spell them out. */
const AREA_CODE = /^(?:[A-Z]{2,4}|Q\d)$/;
/** DLC 4 marks some files and folders with its number: "DLC4_PGM_GroveOfWhispers". */
const DLC_PREFIX = /^DLC\d+_/;
const LEADING_EVENT = /^(EE|SE)$/;
const GENERIC_FOLDERS = new Set(["Default", "Narrative", "Prompts", "Dialogs"]);

const TYPE_LABEL: Record<string, string> = {
  Book: "book event",
  StarSystemEvent: "system event",
  Epilog: "epilogue",
};

function words(name: string): string[] {
  return (
    humanize(name)
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      // "Noble1" reads "Noble 1", but quest codes like "Q2" stay whole.
      .replace(/([A-Za-z]{2,})(\d)/g, "$1 $2")
      .replace(/(\d)([A-Za-z]{2,})/g, "$1 $2")
      .split(" ")
  );
}

function clean(fileName: string): { name: string; strippedArea: boolean } {
  const w = words(fileName.replace(DLC_PREFIX, ""));
  while (w.length > 1 && TRAILING_CODE.test(w.at(-1)!)) w.pop();
  const strippedArea = w.length > 1 && AREA_CODE.test(w[0]);
  if (strippedArea) w.shift();
  // "DLC4_PGM_EE_Idira_prompt": after the map's code comes the kind of event.
  if (strippedArea && w.length > 1 && LEADING_EVENT.test(w[0])) w.shift();
  // Files mix "_Prompt", "_prompt" and "_promt"; most say "prompt".
  if (w.length > 1 && /^prom(p)?t$/i.test(w.at(-1)!)) w[w.length - 1] = "prompt";
  const name = w.join(" ");
  return { name: name.charAt(0).toUpperCase() + name.slice(1), strippedArea };
}

/** The nearest folder above the dialog that names a place, e.g. "Lower Tunnels". */
function area(path: string): string | undefined {
  const parts = path.split("/");
  // Most dialogs sit in a folder named after them; skip it.
  const own = clean(parts.at(-1)!).name;
  for (const folder of parts.slice(0, -1).reverse()) {
    if (AREA_CODE.test(folder) || GENERIC_FOLDERS.has(folder)) continue;
    // A folder named after its dialog ("CH_Acolytes_Dialogue/CH_Acolytes_Dialogue") places nothing.
    if (clean(folder).name === own) continue;
    const name = words(folder.replace(DLC_PREFIX, ""))
      .filter((w) => !AREA_CODE.test(w) && w !== "Default")
      .join(" ");
    if (name.length >= 3 && !own.startsWith(name)) return name;
  }
  return undefined;
}

export interface NamedDialog {
  id: string;
  path: string;
  type: string;
  category: string;
}

/**
 * Display names from file names, which are all the files have: "LT_Beggars_dialogue" becomes
 * "Beggars (Lower Tunnels)". Developer codes are dropped; a name left too generic gets its area,
 * and names that still collide get their chapter, area or event type.
 */
export function dialogNames(
  dialogs: NamedDialog[],
  categoryName: (id: string) => string,
): Map<string, string> {
  const names = new Map<string, string>();
  for (const d of dialogs) {
    const { name, strippedArea } = clean(d.path.split("/").at(-1)!);
    const place = strippedArea && !name.includes(" ") ? area(d.path) : undefined;
    names.set(d.id, place ? `${name} (${place})` : name);
  }

  const byName = new Map<string, NamedDialog[]>();
  for (const d of dialogs) {
    const name = names.get(d.id)!;
    byName.set(name, [...(byName.get(name) ?? []), d]);
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const distinct = (f: (d: NamedDialog) => string | undefined) =>
      new Set(group.map(f)).size === group.length;
    const by = [
      (d: NamedDialog) => categoryName(d.category),
      (d: NamedDialog) => area(d.path),
      (d: NamedDialog) => TYPE_LABEL[d.type],
    ].find(distinct);
    if (!by) continue;
    for (const d of group) {
      const extra = by(d);
      if (extra) names.set(d.id, `${names.get(d.id)} (${extra})`);
    }
  }
  return names;
}

const MINOR_WORDS = new Set(["a", "an", "and", "at", "for", "in", "of", "on", "the", "to", "with"]);

/**
 * A readable form of an untitled objective's file name ("Add_TalkToKibellah" → "Talk to
 * Kibellah"), or "" when the name is generic ("Objective_0001", "Add_2", "HiddenObj_0").
 */
export function objectiveInternalName(basename: string): string {
  const name = basename
    .trim()
    .replace(/^(Add(endum)?|Obj(ective)?)\d*_/i, "")
    .replace(/^\d+_?/, "")
    .replace(/_\d+$/, "")
    .replace(/[_ ]?(obj|objective)_?\d*$/i, "");
  if (/^((Add(endum)?|Obj(ective)?|HiddenObj)_?)?\d*$/i.test(name)) return "";
  if (/^(DLC\d+_?)?Contract_?\d+$/i.test(name)) return "";
  return humanize(name)
    .split(" ")
    .map((w, i) => (i > 0 && MINOR_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w))
    .join(" ")
    .replace(/^\w/, (c) => c.toUpperCase());
}
