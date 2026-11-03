import type { ReactNode } from "react";
import styles from "./Prose.module.css";

// Model output, rendered from the small Markdown subset the prompt allows: paragraphs, "##"
// headings, "- " lists, *italics* and **bold**. Everything becomes React text, never HTML, so a
// stray tag in the output shows as text instead of running.

type Block =
  | { kind: "heading"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "paragraph"; text: string };

function blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const chunk of text.split(/\n\s*\n/)) {
    const lines = chunk.split("\n").filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines.every((l) => /^\s*[-*] /.test(l))) {
      out.push({ kind: "list", items: lines.map((l) => l.replace(/^\s*[-*] /, "")) });
      continue;
    }
    for (const [i, line] of lines.entries()) {
      const heading = /^#{1,6}\s+(.*)$/.exec(line);
      if (heading) out.push({ kind: "heading", text: heading[1] });
      else {
        // Lines after a heading in the same chunk form one paragraph.
        const rest = lines.slice(i).join(" ");
        out.push({ kind: "paragraph", text: rest });
        break;
      }
    }
  }
  return out;
}

const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_/g;

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    nodes.push(text.slice(last, match.index));
    const [, bold, em, underscored] = match;
    nodes.push(
      bold !== undefined ? (
        <strong key={match.index}>{bold}</strong>
      ) : (
        <em key={match.index}>{em ?? underscored}</em>
      ),
    );
    last = match.index + match[0].length;
  }
  nodes.push(text.slice(last));
  return nodes;
}

export function Prose({ text }: { text: string }) {
  return (
    <div className={styles.prose}>
      {blocks(text).map((block, i) => {
        switch (block.kind) {
          case "heading":
            return <h4 key={i}>{inline(block.text)}</h4>;
          case "list":
            return (
              <ul key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>{inline(item)}</li>
                ))}
              </ul>
            );
          case "paragraph":
            return <p key={i}>{inline(block.text)}</p>;
        }
      })}
    </div>
  );
}
