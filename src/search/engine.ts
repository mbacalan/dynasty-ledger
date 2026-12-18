import type { Id, SearchCorpus } from "../shared/schema.ts";
import { fold, terms } from "./fold.ts";

export interface SearchHit {
  dialog: Id;
  node: Id;
  /** Who says it; empty when the game files don't say. Absent for the player's options. */
  speaker?: string;
  text: string;
  /** Among the lines last given to `setSeen`. */
  seen: boolean;
}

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

  /** The lines the player has met; they come first in results. */
  setSeen(nodes: Iterable<Id>): void {
    if (!this.lineOf.size) {
      const { nodes: ids } = this.corpus;
      for (let line = 0; line * ID_LENGTH < ids.length; line++) {
        this.lineOf.set(ids.substr(line * ID_LENGTH, ID_LENGTH), line);
      }
    }
    this.seen.fill(0);
    for (const id of nodes) {
      const line = this.lineOf.get(id);
      if (line !== undefined) this.seen[line] = 1;
    }
  }

  search(query: string, limit: number): SearchResult {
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
    const hits: SearchHit[] = [];
    for (const lines of ranked) {
      for (let i = 0; i < lines.length && hits.length < limit; i++) hits.push(this.hit(lines[i]));
    }
    const seenTotal = ranked[0].length + ranked[1].length;
    return { total: seenTotal + ranked[2].length + ranked[3].length, seenTotal, hits };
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
    const { dialogs, speakers, lines, nodes, text } = this.corpus;
    const speaker = lines[line * 2 + 1];
    return {
      dialog: dialogs[lines[line * 2]],
      node: nodes.substr(line * ID_LENGTH, ID_LENGTH),
      ...(speaker >= 0 && { speaker: speakers[speaker] }),
      text: text.slice(this.starts[line], this.starts[line + 1] - 1),
      seen: this.seen[line] === 1,
    };
  }
}
