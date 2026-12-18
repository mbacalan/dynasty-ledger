import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "../../src/extract/build.ts";
import { Lookup, shippedStrings } from "../../src/extract/lookup.ts";
import { loadOrScan } from "./cache.ts";
import { config } from "./config.ts";

const started = performance.now();
const cache = await loadOrScan(process.argv.includes("--rescan"));
const lookup = new Lookup(cache, shippedStrings(readFileSync(config.localizationFile, "utf8")));
const { index, dialogs, search, glossary, questDetails, flagLinks } = build(
  cache,
  lookup,
  config.locale,
);

rmSync(config.outDir, { recursive: true, force: true });
mkdirSync(join(config.outDir, "dialogs"), { recursive: true });
mkdirSync(join(config.outDir, "quests"), { recursive: true });
writeFileSync(join(config.outDir, "index.json"), JSON.stringify(index));
writeFileSync(join(config.outDir, "glossary.json"), JSON.stringify(glossary));
writeFileSync(join(config.outDir, "flag-links.json"), JSON.stringify(flagLinks));
writeFileSync(join(config.outDir, "search.json"), JSON.stringify(search));
let questBytes = 0;
for (const [id, details] of questDetails) {
  const json = JSON.stringify(details);
  questBytes += json.length;
  writeFileSync(join(config.outDir, "quests", `${id}.json`), json);
}
let bytes = 0;
for (const dialog of dialogs) {
  const json = JSON.stringify(dialog);
  bytes += json.length;
  writeFileSync(join(config.outDir, "dialogs", `${dialog.id}.json`), json);
}

const linked = Object.values(index.dialogs).filter((d) => d.quests.length).length;
console.log(
  [
    `Game ${index.gameVersion}, locale ${index.locale}`,
    `${index.quests.length} quests, ${dialogs.length} dialogs (${linked} linked to quests)`,
    `${Object.keys(index.flags).length} flags referenced`,
    `${Object.keys(glossary).length} glossary entries linked (${(JSON.stringify(glossary).length / 1024).toFixed(0)} kB)`,
    `dialogs: ${(bytes / 1048576).toFixed(1)} MB, index: ${(JSON.stringify(index).length / 1024).toFixed(0)} kB, ` +
      `quest pages: ${(questBytes / 1024).toFixed(0)} kB, counter links: ${(JSON.stringify(flagLinks).length / 1024).toFixed(0)} kB, ` +
      `search: ${(JSON.stringify(search).length / 1048576).toFixed(1)} MB`,
    `done in ${((performance.now() - started) / 1000).toFixed(1)}s`,
  ].join("\n"),
);
