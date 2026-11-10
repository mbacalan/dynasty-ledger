// The hosted site must carry no game text: players build the atlas from their own game file.
// Run after `vp build --mode hosted`; it fails when the build holds generated data, or any quest
// title from the local data (when there is local data to compare with).
//
// One deliberate exception: Steam's achievement names (steamAchievements.ts) ship with the site,
// since the game files only hold their ids. A quest title that is also one isn't counted.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { STEAM_ACHIEVEMENTS } from "../src/extract/steamAchievements.ts";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist-hosted");
const index = join(root, "src", "generated", "index.json");

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

const built = files(dist);
const problems = built.filter((file) => file.endsWith(".json")).map((f) => `data file: ${f}`);

if (existsSync(index)) {
  const steam = new Set(Object.values(STEAM_ACHIEVEMENTS).map((a) => a.name));
  const titles = (
    JSON.parse(readFileSync(index, "utf8")) as { quests: Array<{ title: string }> }
  ).quests
    .map((q) => q.title)
    .filter((title) => title.length >= 12 && !steam.has(title));
  for (const file of built) {
    const text = readFileSync(file, "latin1");
    const found = titles.find((title) => text.includes(title));
    if (found) problems.push(`game text in ${file}: "${found}"`);
  }
}

if (problems.length) {
  console.error(`The hosted build must carry no game data:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`Hosted build checked: ${built.length} files, no game data.`);
