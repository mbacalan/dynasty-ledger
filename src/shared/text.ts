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
/**
 * `{nc|first|second}`: two wordings of a passage, chosen in-game by a condition on the line
 * (`textIf` in the data). Either may be empty; neither holds other markup (checked on 1.7.2).
 */
export const VARIANT = /\{nc\|([^|{}]*)\|([^{}]*)\}/g;

/** Both wordings as plain text: "first / second", or "(the one)" when the other is empty. */
export function plainVariants(s: string): string {
  return s.replace(VARIANT, (_, first: string, second: string) =>
    first && second ? `${first} / ${second}` : `(${first || second})`,
  );
}
const LINK = /\{([gd])\|[^}]*\}([\s\S]*?)\{\/\1\}/g;

/**
 * Fills in the save's details: `{name}`, and `{mf|his|her}` by gender ("his/her" when unknown).
 * Stray narration marks go; whole `{n}…{/n}` spans are the caller's to style, and so are
 * `{nc|…}` wordings: left to this, they read "first / second".
 */
export function fillText(s: string, name: string, gender?: Gender): string {
  return plainVariants(s)
    .replace(/\{(?:rt_)?name\}/g, name)
    .replace(/\{petname\}/g, "your pet")
    .replace(MF, (_, his: string, her: string) =>
      gender === "Male" ? his : gender === "Female" ? her : `${his}/${her}`,
    )
    .replace(/\{\/?n\}/g, "");
}

/**
 * A line in quotation marks, cut to `max`. Most lines are speech with marks of their own: a line
 * that is all one speech takes ours instead, and marks inside a mixed one turn single.
 */
export function quoted(s: string, max: number): string {
  const line = s.replace(/\s+/g, " ").trim();
  const text = /^"[^"]*"$/.test(line) ? line.slice(1, -1) : line.replace(/"/g, "'");
  return `“${text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text}”`;
}

/** Encyclopedia links become their label, `{g|…}label{/g}` → "label". */
export function stripLinks(s: string): string {
  return s.replace(LINK, "$2");
}
