// Invariants of the generated data, for after a game patch or an extractor change: every link
// lands somewhere, nothing is listed twice, every tree can be drawn. Skipped until `npm run
// data` has been run, since the data stays out of the repository.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { buildOutline } from "../../src/data/outline.ts";
import type {
  AtlasIndex,
  DialogData,
  FlagLinks,
  Glossary,
  QuestDetails,
  Ref,
  SearchCorpus,
} from "../../src/shared/schema.ts";
import { VARIANT } from "../../src/shared/text.ts";
import { config } from "../extract/config.ts";

const file = (...path: string[]) => join(config.outDir, ...path);
const read = <T>(...path: string[]) => JSON.parse(readFileSync(file(...path), "utf8")) as T;
const ids = (folder: string) => readdirSync(file(folder)).map((name) => name.replace(".json", ""));

describe.skipIf(!existsSync(file("index.json")))("generated data", () => {
  const index = read<AtlasIndex>("index.json");
  const dialogs = new Map(
    ids("dialogs").map((id) => [id, read<DialogData>("dialogs", `${id}.json`)]),
  );
  const details = new Map(
    ids("quests").map((id) => [id, read<QuestDetails>("quests", `${id}.json`)]),
  );
  const quests = new Map(index.quests.map((q) => [q.id, q]));
  const achievements = new Set(index.achievements.map((a) => a.id));

  const broken = (ref: Ref): string | undefined => {
    switch (ref.type) {
      case "dialog": {
        const dialog = dialogs.get(ref.id);
        if (!dialog) return `conversation ${ref.id}`;
        return ref.node && !dialog.nodes[ref.node] ? `line ${ref.node} of ${ref.id}` : undefined;
      }
      case "quest": {
        const quest = quests.get(ref.id);
        if (!quest) return `quest ${ref.id}`;
        return ref.objective && !quest.objectives.some((o) => o.id === ref.objective)
          ? `step ${ref.objective} of ${ref.id}`
          : undefined;
      }
      case "flag":
        return index.flags[ref.id] ? undefined : `counter ${ref.id}`;
      case "achievement":
        return achievements.has(ref.id) ? undefined : `achievement ${ref.id}`;
    }
  };

  /** Every `ref`, and every `{ dialog, node }` pair, anywhere inside a value. */
  const brokenIn = (value: unknown, out: string[] = []): string[] => {
    if (Array.isArray(value)) value.forEach((v) => brokenIn(v, out));
    else if (value && typeof value === "object") {
      const o = value as { ref?: Ref; dialog?: unknown; node?: unknown };
      const refs = [
        o.ref,
        typeof o.dialog === "string" && typeof o.node === "string"
          ? ({ type: "dialog", id: o.dialog, node: o.node } as const)
          : undefined,
      ];
      for (const ref of refs) {
        const problem = ref && broken(ref);
        if (problem) out.push(problem);
      }
      Object.values(value).forEach((v) => brokenIn(v, out));
    }
    return out;
  };

  it("has a file for every conversation and quest listed, and no others", () => {
    expect([...dialogs.keys()].sort()).toEqual(Object.keys(index.dialogs).sort());
    expect([...details.keys()].sort()).toEqual(index.quests.map((q) => q.id).sort());
  });

  it("names no two conversations alike", () => {
    const names = Object.values(index.dialogs).map((d) => d.name);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it("links only to what exists", () => {
    expect(brokenIn(index)).toEqual([]);
    expect(brokenIn([...dialogs.values()])).toEqual([]);
    expect(brokenIn([...details.values()])).toEqual([]);
    expect(brokenIn(read<FlagLinks>("flag-links.json"))).toEqual([]);
  });

  it("lists conversations and quests under each other consistently", () => {
    const categories = new Set(index.categories.map((c) => c.id));
    const groups = new Set(index.groups.map((g) => g.id));
    const problems: string[] = [];
    for (const dialog of Object.values(index.dialogs)) {
      if (!categories.has(dialog.category)) problems.push(`category of ${dialog.name}`);
      for (const q of dialog.quests)
        if (!quests.has(q.id)) problems.push(`quest of ${dialog.name}`);
    }
    for (const [id, quest] of details) {
      for (const d of quest.dialogs) if (!dialogs.has(d.id)) problems.push(`conversation of ${id}`);
    }
    for (const quest of index.quests) {
      if (quest.title && !groups.has(quest.group)) problems.push(`group of ${quest.title}`);
      const steps = new Set(quest.objectives.map((o) => o.id));
      for (const o of quest.objectives) {
        if (o.parent && !steps.has(o.parent)) problems.push(`parent of a step of ${quest.title}`);
      }
      for (const r of quest.related ?? []) if (!quests.has(r.id)) problems.push(`related quest`);
      for (const a of quest.achievements ?? []) {
        if (!achievements.has(a.id)) problems.push(`achievement of ${quest.title}`);
      }
    }
    for (const a of index.achievements) {
      for (const q of a.quests) if (!quests.has(q.id)) problems.push(`quest of ${a.name}`);
    }
    for (const flag of Object.values(index.flags)) {
      for (const t of flag.tests ?? []) {
        if (t.kind === "versus" && !index.flags[t.flag]) problems.push(`rival of ${flag.name}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("gives every conversation a line with text, and a tree that draws", () => {
    const problems: string[] = [];
    for (const [id, dialog] of dialogs) {
      const lines = Object.values(dialog.nodes);
      if (!lines.some((n) => (n.kind === "cue" || n.kind === "answer") && n.text)) {
        problems.push(`${index.dialogs[id]?.name} has no text`);
      }
      for (const entry of dialog.entry) if (!dialog.nodes[entry]) problems.push(`opening of ${id}`);
      buildOutline(dialog);
    }
    expect(problems).toEqual([]);
  });

  it("leaves no markup in text that the app doesn't know", () => {
    const known = new Set(["n", "g", "d", "mf", "name", "rt_name", "petname", "nc"]);
    const unknown = new Set<string>();
    for (const dialog of dialogs.values()) {
      for (const node of Object.values(dialog.nodes)) {
        if (node.kind !== "cue" && node.kind !== "answer") continue;
        for (const [, tag] of node.text.matchAll(/\{\/?([a-zA-Z_]+)[|}]/g)) {
          if (!known.has(tag)) unknown.add(tag);
        }
      }
    }
    expect([...unknown]).toEqual([]);
  });

  it("holds no two-wording passage the app can't split", () => {
    // The app reads `{nc|first|second}` only when neither wording holds markup of its own.
    const odd: string[] = [];
    for (const dialog of dialogs.values()) {
      for (const node of Object.values(dialog.nodes)) {
        if (node.kind !== "cue" && node.kind !== "answer") continue;
        const marks = node.text.split("{nc|").length - 1;
        if (marks !== [...node.text.matchAll(VARIANT)].length) odd.push(node.id);
      }
    }
    expect(odd).toEqual([]);
  });

  it("packs the search rows consistently", () => {
    const corpus = read<SearchCorpus>("search.json");
    const rows = corpus.lines.length / 2;
    expect(corpus.nodes).toHaveLength(rows * 32);
    expect(corpus.text.split("\n")).toHaveLength(rows);
    const problems: string[] = [];
    for (let row = 0; row < rows; row++) {
      const where = corpus.lines[row * 2];
      const who = corpus.lines[row * 2 + 1];
      const id = corpus.nodes.substr(row * 32, 32);
      if (who <= -2) {
        if (!quests.has(corpus.quests[where])) problems.push(`quest of row ${row}`);
      } else if (!dialogs.get(corpus.dialogs[where])?.nodes[id])
        problems.push(`line of row ${row}`);
      else if (who >= corpus.speakers.length) problems.push(`speaker of row ${row}`);
    }
    expect(problems).toEqual([]);
  });

  it("knows the conviction facts, and links glossary terms it holds", () => {
    expect(Object.keys(index.convictions).sort()).toEqual(["Corruption", "Faith", "Hope"]);
    const glossary = read<Glossary>("glossary.json");
    const missing = new Set<string>();
    for (const dialog of dialogs.values()) {
      for (const node of Object.values(dialog.nodes)) {
        if (node.kind !== "cue" && node.kind !== "answer") continue;
        for (const [, id] of node.text.matchAll(/\{[gd]\|([^}]+)\}/g)) {
          if (!glossary[id]) missing.add(id);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });
});
