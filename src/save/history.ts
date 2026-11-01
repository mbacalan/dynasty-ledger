export type MilestoneState = "started" | "completed" | "failed";

/** `t` is the game clock in seconds (UTC-based, so day boundaries are stable). */
export type JournalEvent =
  /** `name` is the area's internal name from the log, a fallback for areas the index lacks. */
  | { t: number; kind: "area"; id: string; name: string }
  | { t: number; kind: "dialog"; id: string }
  /** `prompt` is the last cue played before the answer, i.e. the line it replies to. */
  | { t: number; kind: "answer"; id: string; prompt?: string }
  | { t: number; kind: "quest"; id: string; state: MilestoneState }
  | { t: number; kind: "objective"; id: string; state: MilestoneState }
  | { t: number; kind: "flag"; id: string; value: number | null }
  | { t: number; kind: "companion"; id: string; name: string; joined: boolean }
  | { t: number; kind: "combat" }
  /** A main-story chapter begins; `name` is its root story state, "Prologue" or "ChapterNN". */
  | { t: number; kind: "chapter"; name: string };

const LINE = /^(\d\d):(\d\d):(\d\d) (\d\d)\.(\d\d)\.(\d+) - (.*)$/;
const ENTITY = /^(.*?) \(([0-9a-f]{32})\): (.+)$/;
const MILESTONE = /^(quest|objective) (started|completed|failed)$/;
const CHAPTER = /^Etude\[(Prologue|Chapter\d\d)\]:IsPlaying\b/;

/**
 * Parses the save's `history` file: a plain-text log of everything the game did, stamped with the
 * in-game clock. It covers the whole playthrough of this save's timeline (reloaded-over branches
 * are not in it). Most lines are cutscene and condition noise; we keep what a journal needs.
 */
export function parseHistory(text: string): JournalEvent[] {
  const events: JournalEvent[] = [];
  let prompt: string | undefined;
  let area: string | undefined;
  const chapters = new Set<string>();

  for (const line of text.split(/\r?\n/)) {
    const m = LINE.exec(line);
    if (!m) continue;
    const [, hh, mm, ss, day, month, year, rest] = m;
    const t = Date.UTC(Number(year), Number(month) - 1, Number(day), +hh, +mm, +ss) / 1000;

    if (rest.startsWith("party combat started")) {
      events.push({ t, kind: "combat" });
      continue;
    }
    // Space events have story states named "Chapter02" too, but they only play while that
    // chapter does, so a name's first IsPlaying is always the chapter's own start.
    const chapter = CHAPTER.exec(rest);
    if (chapter) {
      if (!chapters.has(chapter[1])) events.push({ t, kind: "chapter", name: chapter[1] });
      chapters.add(chapter[1]);
      continue;
    }
    const e = ENTITY.exec(rest);
    if (!e) continue;
    const [, name, id, verb] = e;

    const milestone = MILESTONE.exec(verb);
    if (milestone) {
      const kind = milestone[1] === "quest" ? "quest" : "objective";
      events.push({ t, kind, id, state: milestone[2] as MilestoneState });
      continue;
    }
    switch (verb) {
      case "Started dialog":
        prompt = undefined;
        events.push({ t, kind: "dialog", id });
        break;
      case "played":
        prompt = id;
        break;
      case "Selected answer":
        // The engine's generic "end conversation" option isn't part of any dialog tree.
        if (name !== "DefaultExit") events.push({ t, kind: "answer", id, prompt });
        break;
      case "reloading area":
        // Loading a save reloads the current area too; only real moves start a new visit.
        if (id !== area) events.push({ t, kind: "area", id, name });
        area = id;
        break;
      case "locked":
        events.push({ t, kind: "flag", id, value: null });
        break;
      case "activate companion":
      case "remove companion":
        events.push({
          t,
          kind: "companion",
          id,
          name: name.replace(/Companion$/, ""),
          joined: verb === "activate companion",
        });
        break;
      default: {
        const set = /^set to (-?\d+)$/.exec(verb);
        if (set) events.push({ t, kind: "flag", id, value: Number(set[1]) });
      }
    }
  }
  return events;
}
