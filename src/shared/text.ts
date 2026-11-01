/** Turns `Heinrix_Romance_Closeness` / `NewFactotum_dialogue` into something readable. */
export function humanize(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

/** An element id from a display name: "Chapter 2" → "chapter-2". */
export function slug(prefix: string, name: string): string {
  return `${prefix}-${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

/** The Rogue Trader's pronoun gender, from the save. */
export type Gender = "Male" | "Female";

const MF = /\{mf\|([^|}]*)\|([^}]*)\}/g;
const LINK = /\{([gd])\|[^}]*\}([\s\S]*?)\{\/\1\}/g;

/**
 * Fills in the save's details: `{name}`, and `{mf|his|her}` by gender ("his/her" when unknown).
 * Stray narration marks go; whole `{n}…{/n}` spans are the caller's to style.
 */
export function fillText(s: string, name: string, gender?: Gender): string {
  return s
    .replace(/\{name\}/g, name)
    .replace(/\{petname\}/g, "your pet")
    .replace(MF, (_, his: string, her: string) =>
      gender === "Male" ? his : gender === "Female" ? her : `${his}/${her}`,
    )
    .replace(/\{\/?n\}/g, "");
}

/** Encyclopedia links become their label, `{g|…}label{/g}` → "label". */
export function stripLinks(s: string): string {
  return s.replace(LINK, "$2");
}
