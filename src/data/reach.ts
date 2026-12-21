import { childIds } from "../shared/graph.ts";
import type { Conditions, DialogData, DialogNode, Id, Operand, Test } from "../shared/schema.ts";
import type { SaveState } from "../save/parseSave.ts";
import { judge, requirementMet, type Standing } from "./available.ts";

/** What a conversation changes while it runs. */
interface Changes {
  flags: Set<Id>;
  /** Quests and their steps. */
  quests: Set<Id>;
  /** It runs story events, which can change more than the files spell out. */
  story: boolean;
}

function changesIn(dialog: DialogData): Changes {
  const changes: Changes = { flags: new Set(), quests: new Set(), story: false };
  const effects = [
    dialog.startFx,
    dialog.finishFx,
    ...Object.values(dialog.nodes).flatMap((node) =>
      node.kind === "check" ? [node.fx, node.fxSuccess, node.fxFail] : [node.fx],
    ),
  ].flatMap((list) => list ?? []);
  for (const { kind, ref } of effects) {
    if (ref?.type === "flag") changes.flags.add(ref.id);
    if (ref?.type === "quest") {
      changes.quests.add(ref.id);
      if (ref.objective) changes.quests.add(ref.objective);
    }
    if (kind === "story" || kind === "other") changes.story = true;
  }
  return changes;
}

/**
 * Whether a test's outcome could differ once the player is at that point of the conversation:
 * the conversation can bring it about itself, or the player can by where they go and whom they
 * take along. Failing now, such a test shuts nothing.
 */
function canChange(test: Test, dialog: DialogData, changes: Changes, standing: Standing): boolean {
  // A story event can count things too: four conversations test a counter that theirs change.
  const flag = (id: Id) => changes.story || changes.flags.has(id);
  const operand = (o: Operand) => typeof o === "object" && flag(o.flag);
  switch (test.on) {
    case "answer":
    case "cue":
    case "list":
      return !!dialog.nodes[test.id];
    case "dialog":
      return test.id === dialog.id;
    case "flag":
    case "range":
      return flag(test.id);
    case "compare":
      return operand(test.left) || operand(test.right);
    case "quest":
    case "objective":
      return changes.story || changes.quests.has(test.id);
    case "etude":
      return changes.story || changes.quests.size > 0 || changes.flags.size > 0;
    case "companion": {
      // One on the ship can join before the conversation, and one in the party can stay behind.
      const status = standing.save.companions?.get(test.id);
      return changes.story || (!!status?.place && status.place !== "ExCompanion" && !status.dead);
    }
    case "area":
      return !test.visited;
    case "conviction":
      return true;
    case "chapter":
    case "gender":
    case "fact":
    case "never":
      return false;
  }
}

/** Shown once, and it has been. */
const usedUp = (node: DialogNode, { save }: Standing) =>
  !!node.showOnce &&
  ((node.kind === "answer" && save.answers.has(node.id)) ||
    (node.kind === "cue" && save.cues.has(node.id)));

/**
 * The parts of a conversation the save can't get to as it stands: every way there passes a
 * condition it fails for certain, or something the game shows only once and has shown. What
 * can't be told never closes anything, so a part that isn't listed may still be out of reach.
 */
export function closedNodes(dialog: DialogData, standing: Standing): Set<Id> {
  const changes = changesIn(dialog);
  const fails = (cond: Conditions | undefined) =>
    !!cond &&
    judge(cond, (req) =>
      req.test && canChange(req.test, dialog, changes, standing)
        ? undefined
        : requirementMet(req, standing),
    ) === false;

  const closed = new Set(Object.keys(dialog.nodes));
  const next = [...dialog.entry];
  while (next.length) {
    const node = dialog.nodes[next.pop()!];
    if (!node || !closed.has(node.id) || fails(node.req) || usedUp(node, standing)) continue;
    closed.delete(node.id);
    // An option can show and still refuse to be picked: it is open, what follows isn't.
    if (node.kind === "answer" && fails(node.selectReq)) continue;
    next.push(...childIds(node));
  }
  return closed;
}

/**
 * How a part of a conversation stands to a save: `closed` when it can't be got to, `past` when it
 * can't but the player has been through it.
 */
export type Reach = "open" | "closed" | "past";

export const CLOSED_TITLE =
  "Every way here passes a condition your save doesn't meet, or something the game shows only once.";

/**
 * Whether the player has been through a part, which stays theirs even if it has closed since. A
 * save records lines, options picked and lists shown; for the rest, what follows tells.
 */
export function beenThrough(node: DialogNode, dialog: DialogData, save: SaveState): boolean {
  const recorded = (n: DialogNode | undefined) =>
    (n?.kind === "cue" && save.cues.has(n.id)) ||
    (n?.kind === "answer" && save.answers.has(n.id)) ||
    (n?.kind === "list" && save.answerLists.has(n.id));
  if (node.kind === "cue" || node.kind === "answer" || node.kind === "list") return recorded(node);
  return childIds(node).some((id) => recorded(dialog.nodes[id]));
}
