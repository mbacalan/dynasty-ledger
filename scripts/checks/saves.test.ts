// Holds the save parser to the save's own log: what it reads as the state of each quest and step
// has to be the last thing the `history` log says happened to it.
//
// Runs on every save in fixtures/; skipped without one, as on a fresh clone.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { parseSaveFile } from "../../src/save/parseSave.ts";

const fixtures = join(import.meta.dirname, "..", "..", "fixtures");
const saves = existsSync(fixtures)
  ? readdirSync(fixtures).filter((name) => name.toLowerCase().endsWith(".zks"))
  : [];

describe.skipIf(!saves.length)("quest states, against the save's log", () => {
  it.each(saves)("agree in %s", async (name) => {
    const save = await parseSaveFile(new File([readFileSync(join(fixtures, name))], name));
    const logged = { quest: new Map<string, string>(), objective: new Map<string, string>() };
    for (const e of save.journal) {
      if (e.kind === "quest" || e.kind === "objective") logged[e.kind].set(e.id, e.state);
    }
    expect(logged.quest.size).toBeGreaterThan(0);

    const wrong: string[] = [];
    for (const [id, state] of logged.quest) {
      const read = save.quests.get(id)?.toLowerCase();
      if (read !== state) wrong.push(`quest ${id}: logged ${state}, read ${read}`);
    }
    for (const [id, state] of logged.objective) {
      const read = save.objectives.get(id)?.state.toLowerCase();
      if (read !== state) wrong.push(`step ${id}: logged ${state}, read ${read}`);
    }
    // Colony contracts were once read as steps: a quest among the steps is a misread one.
    for (const id of logged.quest.keys()) {
      if (save.objectives.has(id)) wrong.push(`quest ${id} read as a step`);
    }
    expect(wrong).toEqual([]);
  });
});
