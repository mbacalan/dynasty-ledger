import { childIds } from "../shared/graph.ts";
import type { DialogData, DialogNode } from "../shared/schema.ts";

export type Step =
  | { type: "node"; node: DialogNode }
  /** Cues a sequence plays one after another before its exit; not a choice, so no fork. */
  | { type: "sequence"; parts: Block[] }
  /** A node already rendered elsewhere; `back` means it is an ancestor, i.e. the conversation loops. */
  | { type: "jump"; id: string; back: boolean }
  /** The branch rejoins the others: the shared part follows the fork (its block's `after`). */
  | { type: "joins"; id: string }
  | { type: "missing"; id: string };

export interface Branch {
  /** Unique within the outline; `key` (the first node) can repeat when a branch is a jump. */
  id: number;
  key: string;
  label?: string;
  block: Block;
}

/**
 * A linear run of steps, optionally ending in a fork. Indentation only grows at forks. When every
 * branch of the fork leads on to the same node, that shared part is `after`, at this block's level.
 */
export interface Block {
  steps: Step[];
  branches: Branch[];
  after?: Block;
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
 * Where branches meet again: for a set of nodes, the nearest node every path from all of them
 * passes through, or undefined if they never all meet (one ends, say). Edges that loop back to a
 * node already on the way are ignored, so a hub its options return to isn't a meeting point.
 * That is the nearest common post-dominator in the conversation with its loops cut.
 */
function meetingPoints(data: DialogData): (ids: string[]) => string | undefined {
  const EXIT = "";
  const ipdom = new Map<string, string>();
  const depth = new Map<string, number>([[EXIT, 0]]);
  const state = new Map<string, "open" | "done">();

  const meet = (a: string, b: string): string => {
    while (a !== b) {
      if (depth.get(a)! >= depth.get(b)!) a = ipdom.get(a)!;
      else b = ipdom.get(b)!;
    }
    return a;
  };

  // Depth-first from the openings; children finish before their parents, so each node's
  // post-dominator is known from its children's when it finishes.
  const visit = (id: string) => {
    state.set(id, "open");
    const next: string[] = [];
    for (const child of new Set(childIds(data.nodes[id]))) {
      if (!data.nodes[child] || state.get(child) === "open") continue;
      if (!state.has(child)) visit(child);
      next.push(child);
    }
    const p = next.length ? next.reduce(meet) : EXIT;
    ipdom.set(id, p);
    depth.set(id, depth.get(p)! + 1);
    state.set(id, "done");
  };
  for (const id of data.entry) if (data.nodes[id] && !state.has(id)) visit(id);

  return (ids) => {
    const known = ids.filter((id) => depth.has(id));
    if (known.length < ids.length || !known.length) return undefined;
    return known.reduce(meet) || undefined;
  };
}

/**
 * Dialogs are graphs (hubs loop back, branches rejoin). We unfold them into a tree in DFS order:
 * each node is rendered in full the first time it's reached and every later reference becomes a
 * jump link. Where all of a fork's branches lead on to the same node, that shared part follows the
 * fork instead of sitting inside whichever branch happened to come first.
 */
export function buildOutline(data: DialogData): Outline {
  const visited = new Set<string>();
  const ancestors = new Set<string>();
  const path = new Map<string, number[]>();
  const anchor = new Map<string, string>();
  const meetingPoint = meetingPoints(data);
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

  const branch = (
    key: string,
    trail: number[],
    stops: ReadonlySet<string>,
    label?: string,
  ): Branch => {
    const id = nextId++;
    return { id, key, label, block: walk(key, [...trail, id], stops) };
  };

  // `stops` are the meeting points of the forks this walk is inside: reaching one ends the walk,
  // as that part is drawn after its fork.
  const walk = (start: string, trail: number[], stops: ReadonlySet<string>): Block => {
    const block: Block = { steps: [], branches: [] };
    const local: string[] = [];
    let current: string | undefined = start;
    while (current) {
      if (stops.has(current)) {
        block.steps.push({ type: "joins", id: current });
        break;
      }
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
        block.steps.push({ type: "sequence", parts: node.cues.map((c) => walk(c, trail, stops)) });
        current = node.exit;
        continue;
      }
      const kids: string[] = [...new Set(flattenLists(childIds(node)))];
      if (kids.length === 1) {
        current = kids[0];
        continue;
      }
      // A meeting point an enclosing fork already waits for stays with that fork.
      const meet = kids.length > 1 ? meetingPoint(kids) : undefined;
      const own = meet && !stops.has(meet) && !visited.has(meet) ? meet : undefined;
      const inner = own ? new Set([...stops, own]) : stops;
      block.branches = kids.map((k) => branch(k, trail, inner, branchLabel(node, k)));
      if (own) block.after = walk(own, trail, stops);
      break;
    }
    for (const id of local) ancestors.delete(id);
    return block;
  };

  const entries = data.entry.map((id) => branch(id, [], new Set()));
  return { entries, path, anchor };
}
