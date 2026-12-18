import type { DialogData, QuestDetails, QuestEntry, SearchCorpus } from "../shared/schema.ts";
import { SEARCH_KIND } from "../shared/schema.ts";
import { plainVariants, stripLinks } from "../shared/text.ts";

/** A line as the search reads it: links as their label, no narration marks, on one row. */
function searchable(text: string): string {
  return plainVariants(stripLinks(text))
    .replace(/\{\/?n\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Everything the search reads. Quests come first, so that among equal matches a quest's own
 * title is found before the lines that mention it: each titled quest's title and description,
 * and its steps' titles and descriptions. Then every line and option with text, once each: a
 * node several conversations reach is filed under the first, as links to it are.
 */
export function searchCorpus(
  dialogs: DialogData[],
  quests: QuestEntry[],
  details: Map<string, QuestDetails>,
): SearchCorpus {
  const speakers = [""];
  const speakerIndex = new Map([["", 0]]);
  const lines: number[] = [];
  const ids: string[] = [];
  const text: string[] = [];
  const add = (where: number, who: number, id: string, raw: string) => {
    const line = searchable(raw);
    if (!line) return;
    lines.push(where, who);
    ids.push(id);
    text.push(line);
  };

  // The journal lists titled quests only; the rest are the game's own bookkeeping.
  const titled = quests.filter((q) => q.title);
  titled.forEach((quest, q) => {
    add(q, SEARCH_KIND.quest, quest.id, quest.title);
    add(q, SEARCH_KIND.quest, quest.id, details.get(quest.id)?.description ?? "");
    for (const objective of quest.objectives) {
      add(q, SEARCH_KIND.objective, objective.id, objective.title);
      add(q, SEARCH_KIND.objective, objective.id, objective.description);
    }
  });

  const seen = new Set<string>();
  dialogs.forEach((dialog, d) => {
    for (const node of Object.values(dialog.nodes)) {
      if ((node.kind !== "cue" && node.kind !== "answer") || seen.has(node.id)) continue;
      seen.add(node.id);
      let who: number = SEARCH_KIND.option;
      if (node.kind === "cue") {
        const name = node.speaker ?? "";
        who = speakerIndex.get(name) ?? speakers.push(name) - 1;
        speakerIndex.set(name, who);
      }
      add(d, who, node.id, node.text);
    }
  });
  return {
    dialogs: dialogs.map((d) => d.id),
    quests: titled.map((q) => q.id),
    speakers,
    lines,
    nodes: ids.join(""),
    text: text.join("\n"),
  };
}
