// Holds the condition evaluator (src/data/available.ts) to the game's own verdicts.
//
// A save's `history` log notes, for every option the game considered, "answer shown" or
// "conditions failed", and for every line it held back, "condtions failed" (sic). Replaying the
// log rebuilds what the game knew at each of those moments; the evaluator is then asked the
// same question. Any change to its rules, or to how conditions are extracted, has to keep
// agreeing with the game here.
//
// Runs on every save in fixtures/. Needs one, the built data and the scan cache (for story states'
// names); skipped when any is missing, as on a fresh clone.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { conditionsMet, type Standing } from "../../src/data/available.ts";
import { closedNodes } from "../../src/data/reach.ts";
import type { ScanCache } from "../../src/extract/scan.ts";
import {
  type EtudeProgress,
  type FactState,
  parseSaveFile,
  type SaveState,
} from "../../src/save/parseSave.ts";
import { readZipEntries } from "../../src/save/zip.ts";
import type { AtlasIndex, Conditions, DialogData, DialogNode } from "../../src/shared/schema.ts";
import { config } from "../extract/config.ts";

const fixtures = join(import.meta.dirname, "..", "..", "fixtures");
const saves = existsSync(fixtures)
  ? readdirSync(fixtures).filter((name) => name.toLowerCase().endsWith(".zks"))
  : [];
const indexFile = join(config.outDir, "index.json");
const ready = saves.length > 0 && [indexFile, config.cacheFile].every((path) => existsSync(path));

const ETUDE_EVENTS: Record<string, EtudeProgress> = {
  IsPlaying: "Playing",
  stoping: "Started",
  CompletionInProgress: "Completing",
  IsCompleted: "Completed",
};
const capital = (word: string) => (word[0].toUpperCase() + word.slice(1)) as FactState;

/** The ids of every etude a condition tests, however deep. */
function etudesIn(cond: Conditions, out: string[] = []): string[] {
  for (const item of cond.items) {
    if ("items" in item) etudesIn(item, out);
    else if (item.test?.on === "etude") out.push(item.test.id);
  }
  return out;
}

describe.skipIf(!ready)("conditions, against what the game showed", () => {
  it.each(saves)("agrees with every option and line shown or held back in %s", async (name) => {
    const index = JSON.parse(readFileSync(indexFile, "utf8")) as AtlasIndex;
    const dialogs = new Map<string, DialogData>();
    const nodes = new Map<string, DialogNode>();
    for (const name of readdirSync(join(config.outDir, "dialogs"))) {
      const dialog = JSON.parse(
        readFileSync(join(config.outDir, "dialogs", name), "utf8"),
      ) as DialogData;
      dialogs.set(dialog.id, dialog);
      for (const node of Object.values(dialog.nodes)) nodes.set(node.id, node);
    }

    // The log names story states by file name. Names shared by two can't be told apart: all of
    // them are moved together, and conditions on them aren't asked about.
    const { blueprints } = JSON.parse(
      gunzipSync(readFileSync(config.cacheFile)).toString("utf8"),
    ) as ScanCache;
    const untracked = new Set<string>();
    const sameName = new Map<string, string[]>();
    for (const [id, bp] of Object.entries(blueprints)) {
      if (bp.t !== "BlueprintEtude") continue;
      const name = bp.p.slice(bp.p.lastIndexOf("/") + 1);
      sameName.set(name, [...(sameName.get(name) ?? []), id]);
    }
    for (const ids of sameName.values()) {
      if (ids.length > 1) ids.forEach((id) => untracked.add(id));
    }

    const file = new File([readFileSync(join(fixtures, name))], name);
    const final = await parseSaveFile(file);
    const history = (await readZipEntries(file, ["history"])).get("history") ?? "";

    // The save as it stood at each moment of the log. What the log doesn't record changing
    // (the Rogue Trader's own features and gender) is taken from the finished save.
    const save: SaveState = {
      ...final,
      answers: new Set(),
      cues: new Set(),
      dialogs: new Set(),
      answerLists: new Set(),
      quests: new Map(),
      objectives: new Map(),
      flags: new Map(),
      etudes: new Map(),
      companions: new Map(),
      chapter: undefined,
      area: undefined,
      visitedAreas: undefined,
      soulMarks: undefined,
    };
    const standing: Standing = { save, convictions: index.convictions };

    // What each conversation closes to the save, worked out as it starts: the game must not show
    // any of it before the next one.
    let current: DialogData | undefined;
    let closed = new Set<string>();
    let closedInAll = 0;
    let reached = 0;
    const wronglyClosed: string[] = [];

    let agreed = 0;
    const disagreed: string[] = [];
    const ask = (cond: Conditions | undefined, shown: boolean, what: string) => {
      if (!cond || etudesIn(cond).some((id) => untracked.has(id))) return;
      const verdict = conditionsMet(cond, standing);
      if (verdict === undefined) return;
      if (verdict === shown) agreed++;
      else disagreed.push(`${what}: the game ${shown ? "showed" : "held back"} it`);
    };

    for (const line of history.split(/\r?\n/)) {
      const etude = /^\S+ \S+ - Etude\[(.*)\]:(\w+)$/.exec(line);
      if (etude) {
        const progress = ETUDE_EVENTS[etude[2]];
        if (progress) sameName.get(etude[1])?.forEach((id) => save.etudes!.set(id, progress));
        const chapter = /^Chapter0(\d)$/.exec(etude[1]);
        if (chapter && progress === "Playing") save.chapter = Number(chapter[1]);
        continue;
      }
      const event = /^\S+ \S+ - (.*?) \(([0-9a-f]{32})\): (.*)$/.exec(line);
      if (!event) continue;
      const [, name, id, verb] = event;
      const [first, second] = verb.split(" ");
      if (verb === "Started dialog") {
        current = dialogs.get(id);
        closed = current ? closedNodes(current, standing) : new Set();
        closedInAll += closed.size;
      } else if ((verb === "answer shown" || verb === "played") && current?.nodes[id]) {
        reached++;
        if (closed.has(id)) wronglyClosed.push(`${name} ${id}, in ${current.path}`);
      }
      if (verb === "Selected answer") save.answers.add(id);
      else if (verb === "played") save.cues.add(id);
      else if (verb === "Started dialog") save.dialogs.add(id);
      else if (verb === "answer list selected") save.answerLists.add(id);
      else if (first === "quest" && /^(started|completed|failed)$/.test(second)) {
        save.quests.set(id, capital(second));
      } else if (first === "objective" && /^(started|completed|failed)$/.test(second)) {
        save.objectives.set(id, { state: capital(second) });
      } else if (/^set to -?\d+$/.test(verb)) save.flags.set(id, Number(verb.slice(7)));
      else if (verb === "unlocked") save.flags.set(id, save.flags.get(id) ?? 0);
      else if (verb === "locked") save.flags.delete(id);
      else if (verb === "add companion" || verb === "activate companion") {
        save.companions!.set(id, { place: "InParty", dead: false });
      } else if (verb === "remove companion") {
        save.companions!.set(id, { place: "Remote", dead: false });
      } else if (verb === "answer shown" || verb === "conditions failed") {
        const node = nodes.get(id);
        if (node?.kind === "answer") ask(node.req, verb === "answer shown", `option ${name} ${id}`);
      } else if (verb === "condtions failed") {
        const node = nodes.get(id);
        if (node?.kind === "cue") ask(node.req, false, `line ${name} ${id}`);
      }
    }

    expect(disagreed).toEqual([]);
    // On the test saves 3,700 or more are decided; far fewer would mean the replay went blind.
    expect(agreed).toBeGreaterThan(3000);
    expect(wronglyClosed).toEqual([]);
    // Likewise: about 6,600 shown on the older save, and some 1,000 parts closed.
    expect(reached).toBeGreaterThan(5000);
    expect(closedInAll).toBeGreaterThan(500);
  });
});
