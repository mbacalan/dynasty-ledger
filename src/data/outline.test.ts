import { describe, expect, it } from "vite-plus/test";
import type { DialogData } from "../shared/schema.ts";
import { type Block, buildOutline, type Step } from "./outline.ts";

// Just the fields the outline reads; texts make failures readable.
const cue = (id: string, next: string[] = [], answers: string[] = []) => ({
  kind: "cue",
  id,
  text: id,
  continue: next,
  answers,
});
const answer = (id: string, next: string[] = []) => ({ kind: "answer", id, text: id, next });
const list = (id: string, answers: string[]) => ({ kind: "list", id, answers });
const check = (id: string, success: string, fail: string) => ({ kind: "check", id, success, fail });

function dialog(entry: string, ...nodes: Array<{ id: string }>): DialogData {
  return {
    id: "d",
    path: "test",
    entry: [entry],
    nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
  } as unknown as DialogData;
}

const shown = (steps: Step[]) =>
  steps.map((s) =>
    s.type === "node"
      ? s.node.id
      : s.type === "joins"
        ? `joins ${s.id}`
        : `${s.type} ${"id" in s ? s.id : ""}`,
  );

/** Every node drawn in full, anywhere in the outline. */
function drawn(block: Block): string[] {
  return [
    ...block.steps.flatMap((s) =>
      s.type === "node" ? [s.node.id] : s.type === "sequence" ? s.parts.flatMap(drawn) : [],
    ),
    ...block.branches.flatMap((b) => drawn(b.block)),
    ...(block.after ? drawn(block.after) : []),
  ];
}

describe("buildOutline: branches that meet again", () => {
  it("draws the part every option leads to once, after the options", () => {
    const outline = buildOutline(
      dialog(
        "Q",
        cue("Q", [], ["L"]),
        list("L", ["A1", "A2"]),
        answer("A1", ["R1"]),
        answer("A2", ["R2"]),
        cue("R1", ["M"]),
        cue("R2", ["M"]),
        cue("M"),
      ),
    );
    const root = outline.entries[0].block;
    // The list follows Q alone, so it stays a step (one that draws nothing) rather than spliced.
    expect(shown(root.steps)).toEqual(["Q", "L"]);
    expect(root.branches.map((b) => shown(b.block.steps))).toEqual([
      ["A1", "R1", "joins M"],
      ["A2", "R2", "joins M"],
    ]);
    expect(shown(root.after!.steps)).toEqual(["M"]);
  });

  it("leaves a hub its options loop back to where it is", () => {
    const outline = buildOutline(
      dialog(
        "H",
        cue("H", [], ["L"]),
        list("L", ["X", "Y"]),
        answer("X", ["X1"]),
        cue("X1", ["H"]),
        answer("Y", ["Y1"]),
        cue("Y1"),
      ),
    );
    const root = outline.entries[0].block;
    expect(root.after).toBeUndefined();
    expect(shown(root.branches[0].block.steps)).toEqual(["X", "X1", "jump H"]);
  });

  it("joins a check's success and failure where they meet", () => {
    const outline = buildOutline(
      dialog("C", check("C", "M", "F"), cue("F", ["M"]), cue("M", ["N"]), cue("N")),
    );
    const root = outline.entries[0].block;
    expect(root.branches.map((b) => [b.label, ...shown(b.block.steps)])).toEqual([
      ["On success", "joins M"],
      ["On failure", "F", "joins M"],
    ]);
    expect(shown(root.after!.steps)).toEqual(["M", "N"]);
  });

  it("draws a meeting point shared by nested forks once, at the outer fork", () => {
    const outline = buildOutline(
      dialog(
        "Q",
        cue("Q", [], ["L"]),
        list("L", ["A1", "A2"]),
        answer("A1", ["R1"]),
        cue("R1", [], ["L2"]),
        list("L2", ["B1", "B2"]),
        answer("B1", ["M"]),
        answer("B2", ["M"]),
        answer("A2", ["M"]),
        cue("M"),
      ),
    );
    const root = outline.entries[0].block;
    expect(drawn(root).filter((id) => id === "M")).toHaveLength(1);
    expect(shown(root.after!.steps)).toEqual(["M"]);
    const inner = root.branches[0].block;
    expect(inner.after).toBeUndefined();
    expect(inner.branches.map((b) => shown(b.block.steps))).toEqual([
      ["B1", "joins M"],
      ["B2", "joins M"],
    ]);
  });

  it("keeps the old layout when only some branches meet", () => {
    const outline = buildOutline(
      dialog(
        "Q",
        cue("Q", [], ["L"]),
        list("L", ["A1", "A2", "A3"]),
        answer("A1", ["M"]),
        answer("A2", ["M"]),
        answer("A3", ["End"]),
        cue("M"),
        cue("End"),
      ),
    );
    const root = outline.entries[0].block;
    expect(root.after).toBeUndefined();
    expect(root.branches.map((b) => shown(b.block.steps))).toEqual([
      ["A1", "M"],
      ["A2", "jump M"],
      ["A3", "End"],
    ]);
  });
});
