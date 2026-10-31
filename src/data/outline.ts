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
  /** Unique within the outline; `key` (the first node) can repeat when a branch is a jump. */
  id: number;
  key: string;
  label?: string;
  block: Block;
}

/** A linear run of steps, optionally ending in a fork. Indentation only grows at forks. */
export interface Block {
  steps: Step[];
  branches: Branch[];
}

export interface Outline {
  entries: Branch[];
  /** The branches enclosing each rendered node, outermost first, for expanding to a link target. */
  path: Map<string, number[]>;
  /** Nodes that get no element of their own (spliced answer lists), mapped to where to scroll. */
  anchor: Map<string, string>;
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
export function buildOutline(data: DialogData): Outline {
  const visited = new Set<string>();
  const ancestors = new Set<string>();
  const path = new Map<string, number[]>();
  const anchor = new Map<string, string>();
  let nextId = 0;

  // A cue can fork into an answer list *and* other nodes. An unconditional list
  // renders nothing, so as a branch head it would leave an empty fork; splice
  // its answers into the fork instead.
  const flattenLists = (ids: string[]): string[] =>
    ids.flatMap((id) => {
      const node = data.nodes[id];
      const splice = ids.length > 1 && node?.kind === "list" && !node.req && !visited.has(id);
      // An empty list stays a (blank) branch so links to it still have somewhere to land.
      if (!splice || !node.answers.length) return [id];
      visited.add(id);
      anchor.set(id, node.answers[0]);
      return node.answers;
    });

  const branch = (key: string, trail: number[], label?: string): Branch => {
    const id = nextId++;
    return { id, key, label, block: walk(key, [...trail, id]) };
  };

  const walk = (start: string, trail: number[]): Block => {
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
      path.set(current, trail);
      block.steps.push({ type: "node", node });
      if (node.kind === "sequence") {
        block.steps.push({ type: "sequence", parts: node.cues.map((c) => walk(c, trail)) });
        current = node.exit;
        continue;
      }
      const kids: string[] = [...new Set(flattenLists(childIds(node)))];
      if (kids.length === 1) {
        current = kids[0];
        continue;
      }
      block.branches = kids.map((k) => branch(k, trail, branchLabel(node, k)));
      break;
    }
    for (const id of local) ancestors.delete(id);
    return block;
  };

  const entries = data.entry.map((id) => branch(id, []));
  return { entries, path, anchor };
}
