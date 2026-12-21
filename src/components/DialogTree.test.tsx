import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { buildOutline } from "../data/outline.ts";
import type { SaveState } from "../save/parseSave.ts";
import { SaveContext, useSave } from "../save/saveStore.ts";
import type { Conditions, DialogData } from "../shared/schema.ts";
import { DialogTree } from "./DialogTree.tsx";

// The real one reads the atlas, which is fetched.
vi.mock("../data/standing.ts", () => ({
  useStanding: () => {
    const { save } = useSave();
    return save ? { save, convictions: {} } : undefined;
  },
}));

const chapter = (is: number): Conditions => ({
  op: "and",
  items: [{ text: `in chapter ${is}`, test: { on: "chapter", is } }],
});
const data: DialogData = {
  id: "talk",
  path: "",
  entry: ["late", "hello"],
  nodes: {
    late: {
      kind: "cue",
      id: "late",
      text: "Late.",
      answers: ["x", "y"],
      continue: [],
      req: chapter(5),
    },
    x: { kind: "answer", id: "x", text: "Brother?", next: [], req: chapter(2) },
    y: { kind: "answer", id: "y", text: "Farewell.", next: [] },
    hello: { kind: "cue", id: "hello", text: "Hello.", answers: ["once", "z"], continue: [] },
    once: { kind: "answer", id: "once", text: "Who are you?", next: ["more"], showOnce: true },
    z: { kind: "answer", id: "z", text: "Leave.", next: [] },
    more: { kind: "cue", id: "more", text: "Nobody.", answers: ["p", "q"], continue: [] },
    p: { kind: "answer", id: "p", text: "Liar.", next: [] },
    q: { kind: "answer", id: "q", text: "Fine.", next: [] },
  },
};
const loaded = {
  answers: new Set(["once", "p"]),
  cues: new Set(["hello", "more"]),
  answerLists: new Set(),
  chapter: 2,
} as unknown as SaveState;

const render = (save: SaveState | null) =>
  renderToStaticMarkup(
    <SaveContext value={{ save, setSave: () => {} }}>
      <DialogTree data={data} outline={buildOutline(data)} defaultOpen />
    </SaveContext>,
  );
const faded = (html: string) =>
  [...html.matchAll(/id="node-(\w+)"[^>]*data-closed="true"/g)].map((m) => m[1]);
const count = (html: string, text: string) => html.split(text).length - 1;

describe("DialogTree, closed parts", () => {
  const html = render(loaded);

  it("fades what the save can't get to, but not what the player went through", () => {
    expect(faded(html)).toEqual(["late", "x", "y", "q"]);
  });

  it("doesn't call a closed option's condition simply met", () => {
    expect(count(html, "Met, but closed to you right now")).toBe(1);
    expect(count(html, "Met in your save")).toBe(0);
  });

  it("says so once for a closed fork, and not where a condition already tells", () => {
    expect(count(html, ">Closed to you right now<")).toBe(1);
    expect(html.indexOf(">Closed to you right now<")).toBeGreaterThan(html.indexOf("Nobody."));
  });

  it("closes nothing without a save", () => {
    const none = render(null);
    expect(faded(none)).toEqual([]);
    expect(none).not.toContain("closed to you");
  });
});
