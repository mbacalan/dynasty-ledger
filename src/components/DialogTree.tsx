import { createContext, use, useState } from "react";
import type { Block, Branch, Outline, Step } from "../data/outline.ts";
import { href } from "../routing.ts";
import type { SaveState } from "../save/parseSave.ts";
import { useFillText, useSave } from "../save/saveStore.ts";
import { childIds } from "../shared/graph.ts";
import { stripLinks } from "../shared/text.ts";
import type {
  AnswerNode,
  CheckNode,
  CueNode,
  DialogData,
  DialogNode,
  PageNode,
} from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { EffectList, Marks, Requirements, SoulSeal, Speaker, Tag } from "./Annotations.tsx";
import styles from "./DialogTree.module.css";
import page from "./Page.module.css";
import { GameText } from "./GameText.tsx";
import { ConversationLink, Joined } from "./Links.tsx";
import { perConversation } from "../data/links.ts";

interface TreeEnv {
  data: DialogData;
  focus?: string;
  /** Branches enclosing the focused node; they open so a link target is never hidden. */
  forcedOpen: Set<number>;
  defaultOpen: boolean;
}

const TreeContext = createContext<TreeEnv | null>(null);

function useTree(): TreeEnv {
  const env = use(TreeContext);
  if (!env) throw new Error("Dialog tree components must render inside <DialogTree>");
  return env;
}

/**
 * Cues and picked answers are recorded in the save directly. Everything else
 * counts as seen once the node leading to it was seen, so the options of a
 * shown answer list are seen even if they weren't picked.
 */
function isSeen(node: DialogNode, previousSeen: boolean, save: SaveState | null): boolean {
  if (!save) return false;
  switch (node.kind) {
    case "cue":
      return save.cues.has(node.id);
    case "answer":
      return save.answers.has(node.id) || previousSeen;
    case "list":
      return save.answerLists.has(node.id) || previousSeen;
    default:
      return previousSeen;
  }
}

function firstText(data: DialogData, id: string): { id: string; text: string } | undefined {
  const seen = new Set<string>();
  let current: string | undefined = id;
  while (current && !seen.has(current)) {
    seen.add(current);
    const node: DialogNode | undefined = data.nodes[current];
    if (!node) return undefined;
    if ((node.kind === "cue" || node.kind === "answer") && node.text)
      return { id: current, text: node.text };
    current = childIds(node)[0];
  }
  return undefined;
}

function excerpt(plain: string, max = 80): string {
  return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain;
}

interface DialogTreeProps {
  data: DialogData;
  outline: Outline;
  focus?: string;
  defaultOpen: boolean;
}

export function DialogTree({ data, outline, focus, defaultOpen }: DialogTreeProps) {
  const forcedOpen = new Set((focus && outline.path.get(focus)) || []);
  const { entries } = outline;
  return (
    <TreeContext value={{ data, focus, forcedOpen, defaultOpen }}>
      <div className={styles.tree}>
        {entries.map((entry, i) => (
          <section key={entry.id} className={styles.entry}>
            {entries.length > 1 && (
              <h3 className={styles.entryLabel}>
                Opening {i + 1}
                {i > 0 && <span> (used when the earlier openings' conditions fail)</span>}
              </h3>
            )}
            <BlockView block={entry.block} parentSeen={false} />
          </section>
        ))}
      </div>
    </TreeContext>
  );
}

function BlockView({
  block,
  parentSeen,
  collapsed = false,
}: {
  block: Block;
  parentSeen: boolean;
  collapsed?: boolean;
}) {
  const { save } = useSave();
  const steps = collapsed ? block.steps.slice(0, 1) : block.steps;
  const rendered = [];
  let seen = parentSeen;
  for (const [i, step] of steps.entries()) {
    switch (step.type) {
      case "node":
        seen = isSeen(step.node, seen, save);
        rendered.push(<NodeStep key={step.node.id} node={step.node} seen={seen} />);
        break;
      case "sequence":
        rendered.push(
          ...step.parts.map((part, p) => (
            <BlockView key={`sequence-${i}-${p}`} block={part} parentSeen={seen} />
          )),
        );
        break;
      case "joins":
        rendered.push(
          <p key={`joins-${step.id}`} className={styles.joins}>
            Continues below
          </p>,
        );
        break;
      default:
        rendered.push(<JumpStep key={`${step.type}-${step.id}`} step={step} />);
    }
  }

  return (
    <>
      {rendered}
      {!collapsed && block.branches.length > 0 && (
        <ul className={styles.branches}>
          {block.branches.map((branch) => (
            <li key={branch.id}>
              <BranchView branch={branch} parentSeen={seen} />
            </li>
          ))}
        </ul>
      )}
      {!collapsed && block.after && (
        <>
          <p className={styles.then}>Then</p>
          <BlockView block={block.after} parentSeen={seen} />
        </>
      )}
    </>
  );
}

function BranchView({ branch, parentSeen }: { branch: Branch; parentSeen: boolean }) {
  const { defaultOpen, forcedOpen, focus } = useTree();
  const mustOpen = forcedOpen.has(branch.id);
  const [open, setOpen] = useState(defaultOpen || mustOpen);
  const [openedFor, setOpenedFor] = useState(focus);
  // Following a link to a node inside this branch expands it, even if the reader collapsed it.
  if (openedFor !== focus) {
    setOpenedFor(focus);
    if (mustOpen) setOpen(true);
  }
  const expandable =
    branch.block.steps.length > 1 || branch.block.branches.length > 0 || !!branch.block.after;
  return (
    <div className={styles.branch}>
      {expandable && (
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-label={open ? "Collapse this branch" : "Expand this branch"}
          onClick={() => setOpen((o) => !o)}
        />
      )}
      {branch.label && <p className={styles.branchLabel}>{branch.label}</p>}
      <BlockView block={branch.block} parentSeen={parentSeen} collapsed={!open} />
    </div>
  );
}

const FOCUS_LABEL: Record<DialogNode["kind"], string> = {
  cue: "Linked line",
  answer: "Linked option",
  check: "Linked check",
  page: "Linked page",
  list: "Linked options",
  sequence: "Linked step",
  exit: "Linked step",
};

function NodeStep({ node, seen }: { node: DialogNode; seen: boolean }) {
  const { focus } = useTree();
  const focused = focus === node.id;
  const content = (() => {
    switch (node.kind) {
      case "cue":
        return <CueStep node={node} seen={seen} />;
      case "answer":
        return <AnswerStep node={node} seen={seen} />;
      case "check":
        return <CheckStep node={node} />;
      case "page":
        return <PageStep node={node} />;
      case "list":
        return node.req || node.fx ? (
          <>
            <Requirements cond={node.req} label="These options appear only if" />
            <EffectList effects={node.fx} />
          </>
        ) : null;
      case "sequence":
      case "exit":
        return node.req || node.fx ? (
          <>
            <Requirements cond={node.req} />
            <EffectList effects={node.fx} />
          </>
        ) : null;
    }
  })();
  // Structural nodes render nothing, but links can still point at them.
  if (!content) return <span id={`node-${node.id}`} className={styles.anchor} />;
  return (
    <div
      id={`node-${node.id}`}
      className={`${styles.step} ${page.linked}`}
      data-kind={node.kind}
      data-focus={focused || undefined}
      aria-current={focused ? "location" : undefined}
    >
      {focused && <span className={page.linkedTag}>{FOCUS_LABEL[node.kind]}</span>}
      {content}
    </div>
  );
}

function CueStep({ node, seen }: { node: CueNode; seen: boolean }) {
  return (
    <>
      <p className={styles.line}>
        <Speaker
          unknown={!node.speaker}
          title={
            node.speaker
              ? undefined
              : "Whoever this conversation is with. The game sets them in the map, which the game files don't include."
          }
        >
          {node.speaker ?? "Speaker"}
        </Speaker>
        <Spoiler seen={seen}>
          <GameText text={node.text} />
        </Spoiler>
      </p>
      {(node.soul || node.soulReq || node.random) && (
        <Marks>
          {node.soul && <SoulSeal shift={node.soul} />}
          {node.soulReq && <SoulSeal shift={node.soulReq} required />}
          {node.random && <Tag>random follow-up</Tag>}
        </Marks>
      )}
      <Requirements cond={node.req} />
      <Requirements cond={node.textIf} label={WORDING} />
      <EffectList effects={node.fx} />
    </>
  );
}

/** For a line with two wordings (GameText draws them "first / second"). */
const WORDING = "Worded the first way only if";

function AnswerStep({ node, seen }: { node: AnswerNode; seen: boolean }) {
  const { save } = useSave();
  const picked = save?.answers.has(node.id) ?? false;
  // "affects" links are too indirect for a headline badge; they still show in the effects.
  const towardAchievement = node.fx?.some(
    (e) => e.ref?.type === "achievement" && e.ref.link !== "affects",
  );
  const usedUp = picked && !!node.showOnce;
  const hasBadges =
    picked || node.checkTag || node.soul || node.soulReq || node.remembered || towardAchievement;
  return (
    <div className={styles.answer} data-picked={picked || undefined}>
      <p className={styles.option}>
        <Spoiler seen={seen}>
          <GameText text={node.text} />
        </Spoiler>
      </p>
      {hasBadges && (
        <Marks>
          {picked && <Tag tone="picked">Your choice</Tag>}
          {usedUp && (
            <Tag tone="unmet" title="The game offers this option until it has been picked once.">
              Not offered again
            </Tag>
          )}
          {node.checkTag && <Tag tone="check">{node.checkTag}</Tag>}
          {node.soul && <SoulSeal shift={node.soul} />}
          {node.soulReq && <SoulSeal shift={node.soulReq} required />}
          {node.remembered && <Remembered node={node} />}
          {towardAchievement && <Tag tone="achievement">Achievement</Tag>}
        </Marks>
      )}
      <Requirements cond={node.req} />
      <Requirements cond={node.textIf} label={WORDING} />
      <Requirements cond={node.selectReq} label="Can be picked only if" />
      <EffectList effects={node.fx} />
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Where the game later checks whether this answer was picked; story events have no page. */
function Remembered({ node }: { node: AnswerNode }) {
  const { data } = useTree();
  const lines = perConversation(node.rememberedIn);
  const events = (node.remembered ?? 0) - (node.rememberedIn?.length ?? 0);
  if (!lines.length) {
    return (
      <Tag tone="remembered" title={`Checked by ${plural(events, "story event")}`}>
        Remembered later
      </Tag>
    );
  }
  return (
    <details className={styles.remembered}>
      <summary title="Show where this choice is checked">
        <Tag tone="remembered">Remembered later</Tag>
      </summary>
      <p className={styles.rememberedIn}>
        Checked in{" "}
        <Joined
          items={lines}
          render={(l) =>
            l.dialog === data.id ? (
              <a href={href.dialog(l.dialog, l.node)}>another part of this conversation</a>
            ) : (
              <ConversationLink link={l} />
            )
          }
        />
        {events > 0 && `, and by ${plural(events, "story event")}`}.
      </p>
    </details>
  );
}

function CheckStep({ node }: { node: CheckNode }) {
  return (
    <>
      <p className={styles.check}>
        <span className={styles.checkSkill}>{node.skill}</span> check
        {node.dc > 0 ? `, DC ${node.dc}` : ""} ({node.difficulty.toLowerCase()})
        {node.hidden && ", rolled silently"}
      </p>
      <Requirements cond={node.req} />
      <EffectList effects={node.fx} />
      <EffectList effects={node.fxSuccess} label="On success" />
      <EffectList effects={node.fxFail} label="On failure" />
    </>
  );
}

function PageStep({ node }: { node: PageNode }) {
  return (
    <>
      <p className={styles.page}>Book page{node.title ? `: ${node.title}` : ""}</p>
      <Requirements cond={node.req} />
      <EffectList effects={node.fx} />
    </>
  );
}

function JumpStep({ step }: { step: Extract<Step, { type: "jump" | "missing" }> }) {
  const { data } = useTree();
  const { save } = useSave();
  const fill = useFillText();
  if (step.type === "missing")
    return <p className={styles.jump}>Continues outside this conversation</p>;
  const target = firstText(data, step.id);
  const seen = !!target && !!save && (save.cues.has(target.id) || save.answers.has(target.id));
  return (
    <p className={styles.jump}>
      <a href={href.dialog(data.id, step.id)}>
        {step.back ? "Loops back to " : "Continues as above at "}
        {target ? (
          <Spoiler seen={seen}>“{excerpt(fill(stripLinks(target.text)))}”</Spoiler>
        ) : (
          "an earlier point"
        )}
      </a>
    </p>
  );
}
