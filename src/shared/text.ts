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
