/** Turns `Heinrix_Romance_Closeness` / `NewFactotum_dialogue` into something readable. */
export function humanize(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}
