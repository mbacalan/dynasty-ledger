import type { DialogNode } from "./schema.ts";

export function childIds(node: DialogNode): string[] {
  switch (node.kind) {
    case "cue":
      return [...node.answers, ...node.continue];
    case "answer":
      return node.next;
    case "list":
      return node.answers;
    case "sequence":
      return node.exit ? [...node.cues, node.exit] : node.cues;
    case "exit":
      return [...node.answers, ...node.continue];
    case "check":
      return [node.success, node.fail].filter((id): id is string => !!id);
    case "page":
      return [...node.cues, ...node.answers];
  }
}
