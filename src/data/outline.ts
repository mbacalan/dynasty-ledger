import { childIds } from "../shared/graph.ts";
import type { DialogData, DialogNode } from "../shared/schema.ts";

export type Step =
  | { type: "node"; node: DialogNode }
  /** Cues a sequence plays one after another before its exit; not a choice, so no fork. */
  | { type: "sequence"; parts: Block[] }
  /** A node already rendered elsewhere; `back` means it is an ancestor, i.e. the conversation loops. */
  | { type: "jump"; id: string; back: boolean }
  | { type: "missing"; id: string };

export interface Branch {
  key: string;
  label?: string;
  block: Block;
}

/** A linear run of steps, optionally ending in a fork. Indentation only grows at forks. */
export interface Block {
  steps: Step[];
  branches: Branch[];
}

function branchLabel(parent: DialogNode, child: string): string | undefined {
  if (parent.kind !== "check") return undefined;
  return child === parent.success ? "On success" : "On failure";
}

/**
 * Dialogs are graphs (hubs loop back, branches rejoin). We unfold them into a
 * tree in DFS order: each node is rendered in full the first time it's reached
 * and every later reference becomes a jump link.
 */
export function buildOutline(data: DialogData): Branch[] {
  const visited = new Set<string>();
  const ancestors = new Set<string>();

  // A cue can fork into an answer list *and* other nodes. An unconditional list
  // renders nothing, so as a branch head it would leave an empty fork; splice
  // its answers into the fork instead.
  const flattenLists = (ids: string[]): string[] =>
    ids.flatMap((id) => {
      const node = data.nodes[id];
      if (ids.length === 1 || node?.kind !== "list" || node.req || visited.has(id)) return [id];
      visited.add(id);
      return node.answers;
    });

  const walk = (start: string): Block => {
    const block: Block = { steps: [], branches: [] };
    const local: string[] = [];
    let current: string | undefined = start;
    while (current) {
      if (visited.has(current)) {
        block.steps.push({ type: "jump", id: current, back: ancestors.has(current) });
        break;
      }
      const node: DialogNode | undefined = data.nodes[current];
      if (!node) {
        block.steps.push({ type: "missing", id: current });
        break;
      }
      visited.add(current);
      ancestors.add(current);
      local.push(current);
      block.steps.push({ type: "node", node });
      if (node.kind === "sequence") {
        block.steps.push({ type: "sequence", parts: node.cues.map(walk) });
        current = node.exit;
        continue;
      }
      const kids: string[] = [...new Set(flattenLists(childIds(node)))];
      if (kids.length === 1) {
        current = kids[0];
        continue;
      }
      block.branches = kids.map((k) => ({ key: k, label: branchLabel(node, k), block: walk(k) }));
      break;
    }
    for (const id of local) ancestors.delete(id);
    return block;
  };

  return data.entry.map((id) => ({ key: id, block: walk(id) }));
}
