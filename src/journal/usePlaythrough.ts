import { useMemo } from "react";
import { useAtlas, useDialogs } from "../data/atlas.ts";
import type { SaveState } from "../save/parseSave.ts";
import { buildJournal, type Journal } from "./buildJournal.ts";
import { characterIntro } from "./intro.ts";

/** The save's journal and the opening lines about its Rogue Trader. Suspends for dialog data. */
export function usePlaythrough(save: SaveState): { journal: Journal; intro: string[] } {
  const atlas = useAtlas();
  const dialogIds = [
    ...new Set(
      save.journal.flatMap((e) => (e.kind === "dialog" && atlas.dialogs[e.id] ? [e.id] : [])),
    ),
  ];
  const dialogs = useDialogs(dialogIds);
  // Walks every event of the playthrough; only redo it when the save or data changes.
  const journal = useMemo(() => buildJournal(save.journal, atlas, dialogs), [save, atlas, dialogs]);
  const intro = useMemo(
    () =>
      characterIntro({
        name: save.character,
        rank: save.rank,
        backgrounds: save.facts.flatMap((f) => atlas.backgrounds[f] ?? []),
        conviction: journal.conviction,
      }),
    [save, atlas, journal],
  );
  return { journal, intro };
}
