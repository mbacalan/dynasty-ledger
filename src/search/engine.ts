import { type Id, SEARCH_KIND, type SearchCorpus } from "../shared/schema.ts";
import { fold, terms } from "./fold.ts";

interface HitBase {
  text: string;
  /** Among the ids last given to `setSeen`. */
  seen: boolean;
}

export type SearchHit = HitBase &
  /** `speaker` is empty when the game files don't say who speaks. */
  (
    | { kind: "line"; dialog: Id; node: Id; speaker: string }
    | { kind: "option"; dialog: Id; node: Id }
    /** A quest's title or description, or one of its steps'. */
    | { kind: "quest"; quest: Id }
    | { kind: "objective"; quest: Id; objective: Id }
  );

export interface SearchResult {
  /** How many lines match, of which `hits` holds the first `limit`. */
  total: number;
  seenTotal: number;
  hits: SearchHit[];
}

const NONE: SearchResult = { total: 0, seenTotal: 0, hits: [] };
/** A one-letter query matches nearly every line and tells nothing. */
const MIN_LENGTH = 2;
const ID_LENGTH = 32;

const isWordChar = (code: number) =>
  (code >= 97 && code <= 122) || (code >= 48 && code <= 57) || code > 127;

/**
 * Search without an index: the lines sit in one folded string and a query is found by scanning
 * it. `indexOf` over the few megabytes of the game's dialogue takes a millisecond or two, which
 * an index would not beat by enough to pay for building and shipping one, and it matches parts
 * of words and whole phrases as typed.
 */
export class SearchEngine {
  private corpus: SearchCorpus;
  private folded: string;
  /** Where each line starts in the text, plus one past the end. */
  private starts: Uint32Array;
  private lineOf = new Map<Id, number>();
  private seen: Uint8Array;

  constructor(corpus: SearchCorpus) {
    this.corpus = corpus;
    this.folded = fold(corpus.text);
    const count = corpus.lines.length / 2;
    this.starts = new Uint32Array(count + 1);
    let at = 0;
    for (let line = 0; line < count; line++) {
      this.starts[line] = at;
      const end = corpus.text.indexOf("\n", at);
      at = end === -1 ? corpus.text.length + 1 : end + 1;
    }
    this.starts[count] = at;
    this.seen = new Uint8Array(count);
  }

  private idOf(line: number): Id {
    return this.corpus.nodes.substr(line * ID_LENGTH, ID_LENGTH);
  }

  /** What the player has met (lines, options, quests, steps); it comes first in results. */
  setSeen(ids: Iterable<Id>): void {
    const count = this.seen.length;
    if (!this.lineOf.size) {
      // An id's rows sit together (a title and its description); the first is noted.
      for (let line = count - 1; line >= 0; line--) this.lineOf.set(this.idOf(line), line);
    }
    this.seen.fill(0);
    for (const id of ids) {
      let line = this.lineOf.get(id);
      if (line === undefined) continue;
      do this.seen[line++] = 1;
      while (line < count && this.idOf(line) === id);
    }
  }

  search(query: string, limit: number, seenOnly = false): SearchResult {
    const wanted = terms(query).sort((a, b) => b.length - a.length);
    if (!wanted.length || wanted[0].length < MIN_LENGTH) return NONE;
    // The longest term is the rarest as a rule: scan for it, and test the others only in the
    // lines it turns up.
    const [driver, ...others] = wanted;
    const { folded, starts, seen } = this;
    // Seen lines first, and within each, lines where the term starts a word.
    const ranked: number[][] = [[], [], [], []];
    let line = 0;
    let at = folded.indexOf(driver);
    while (at !== -1) {
      line = this.lineAt(at, line);
      const start = starts[line];
      const end = starts[line + 1] - 1;
      const rest = others.length ? folded.slice(start, end) : "";
      if (others.every((term) => rest.includes(term))) {
        const wordStart = at === start || !isWordChar(folded.charCodeAt(at - 1));
        ranked[(seen[line] ? 0 : 2) + (wordStart ? 0 : 1)].push(line);
      }
      at = folded.indexOf(driver, end + 1);
    }
    if (seenOnly) ranked.length = 2;
    const hits: SearchHit[] = [];
    for (const lines of ranked) {
      for (let i = 0; i < lines.length && hits.length < limit; i++) hits.push(this.hit(lines[i]));
    }
    const seenTotal = ranked[0].length + ranked[1].length;
    const unseen = seenOnly ? 0 : ranked[2].length + ranked[3].length;
    return { total: seenTotal + unseen, seenTotal, hits };
  }

  /** The line holding a position at or after line `from`'s start. */
  private lineAt(position: number, from: number): number {
    let low = from;
    let high = this.starts.length - 2;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.starts[middle] <= position) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  private hit(line: number): SearchHit {
    const { dialogs, quests, speakers, lines, text } = this.corpus;
    const where = lines[line * 2];
    const who = lines[line * 2 + 1];
    const base = {
      text: text.slice(this.starts[line], this.starts[line + 1] - 1),
      seen: this.seen[line] === 1,
    };
    if (who === SEARCH_KIND.quest) return { ...base, kind: "quest", quest: quests[where] };
    if (who === SEARCH_KIND.objective) {
      return { ...base, kind: "objective", quest: quests[where], objective: this.idOf(line) };
    }
    const node = this.idOf(line);
    return who === SEARCH_KIND.option
      ? { ...base, kind: "option", dialog: dialogs[where], node }
      : { ...base, kind: "line", dialog: dialogs[where], node, speaker: speakers[who] };
  }
}
