import type { DialogData, SearchCorpus } from "../shared/schema.ts";
import { plainVariants, stripLinks } from "../shared/text.ts";

/** A line as the search reads it: links as their label, no narration marks, on one row. */
function searchable(text: string): string {
  return plainVariants(stripLinks(text))
    .replace(/\{\/?n\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Every line and option with text, once each: a node several conversations reach is filed under
 * the first, as links to it are.
 */
export function searchCorpus(dialogs: DialogData[]): SearchCorpus {
  const speakers = [""];
  const speakerIndex = new Map([["", 0]]);
  const lines: number[] = [];
  const nodes: string[] = [];
  const text: string[] = [];
  const seen = new Set<string>();
  dialogs.forEach((dialog, d) => {
    for (const node of Object.values(dialog.nodes)) {
      if ((node.kind !== "cue" && node.kind !== "answer") || seen.has(node.id)) continue;
      seen.add(node.id);
      const line = searchable(node.text);
      if (!line) continue;
      let speaker = -1;
      if (node.kind === "cue") {
        const name = node.speaker ?? "";
        speaker = speakerIndex.get(name) ?? speakers.push(name) - 1;
        speakerIndex.set(name, speaker);
      }
      lines.push(d, speaker);
      nodes.push(node.id);
      text.push(line);
    }
  });
  return {
    dialogs: dialogs.map((d) => d.id),
    speakers,
    lines,
    nodes: nodes.join(""),
    text: text.join("\n"),
  };
}
