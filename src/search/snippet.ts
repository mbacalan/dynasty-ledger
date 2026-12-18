import { fold } from "./fold.ts";

export interface Piece {
  text: string;
  match: boolean;
}

const BEFORE = 60;
const LENGTH = 240;

/**
 * The part of a line around its first match, cut at word ends, with every match marked. Lines
 * run to a thousand characters; a result shows enough to recognise one.
 */
export function snippet(text: string, terms: string[]): Piece[] {
  const folded = fold(text);
  const spans: Array<[number, number]> = [];
  for (const term of terms) {
    if (!term) continue;
    for (let at = folded.indexOf(term); at !== -1; at = folded.indexOf(term, at + term.length)) {
      spans.push([at, at + term.length]);
    }
  }
  spans.sort((a, b) => a[0] - b[0]);

  let start = Math.max(0, (spans[0]?.[0] ?? 0) - BEFORE);
  if (start > 0) start = text.indexOf(" ", start) + 1 || start;
  let end = Math.min(text.length, start + LENGTH);
  if (end < text.length) end = Math.max(text.lastIndexOf(" ", end), start + 1);

  const pieces: Piece[] = [];
  const add = (from: number, to: number, match: boolean) => {
    if (to > from) pieces.push({ text: text.slice(from, to), match });
  };
  if (start > 0) pieces.push({ text: "… ", match: false });
  let at = start;
  for (const [from, to] of spans) {
    // Terms can overlap ("warp" and "war"); the earlier, already drawn, wins.
    if (to <= at || from >= end) continue;
    add(at, Math.max(from, at), false);
    add(Math.max(from, at), Math.min(to, end), true);
    at = Math.min(to, end);
  }
  add(at, end, false);
  if (end < text.length) pieces.push({ text: " …", match: false });
  return pieces;
}
