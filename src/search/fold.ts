const QUOTES = /[‘’“”–—]/g;
const PLAIN: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
};

/**
 * Text as the search compares it: lower case, with the game's typographic quotes and dashes as
 * the ones a keyboard types. The result is exactly as long as the input, so a position found
 * in it is the same position in the original.
 */
export function fold(s: string): string {
  const lower = s.toLowerCase();
  // A few letters change length when lowered ("İ"); lower those one at a time and keep the
  // original where that happens.
  const same =
    lower.length === s.length
      ? lower
      : Array.from(s, (c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join("");
  return same.replace(QUOTES, (c) => PLAIN[c]);
}

/**
 * What a query asks for: every word, in any order, anywhere in a line; words in double quotes
 * stay together as a phrase. Folded like the text, without repeats.
 */
export function terms(query: string): string[] {
  const found = new Set<string>();
  for (const m of fold(query).matchAll(/"([^"]+)"?|(\S+)/g)) {
    const term = (m[1] ?? m[2]).replace(/\s+/g, " ").trim();
    if (term && term !== '"') found.add(term);
  }
  return [...found];
}
