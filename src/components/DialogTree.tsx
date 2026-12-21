import { createContext, use, useState } from "react";
import { conditionsMet, type Standing } from "../data/available.ts";
import type { Block, Branch, Outline, Step } from "../data/outline.ts";
import { beenThrough, CLOSED_TITLE, closedNodes, type Reach } from "../data/reach.ts";
import { useStanding } from "../data/standing.ts";
import { href } from "../routing.ts";
import type { SaveState } from "../save/parseSave.ts";
import { useFillText, useSave } from "../save/saveStore.ts";
import { childIds } from "../shared/graph.ts";
import { quoted, stripLinks } from "../shared/text.ts";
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
  /** What the save is checked by; undefined without one, and then nothing is closed. */
  standing?: Standing;
  /** The nodes the save can't get to as it stands. */
  closed: Set<string>;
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

interface DialogTreeProps {
  data: DialogData;
  outline: Outline;
  focus?: string;
  defaultOpen: boolean;
}

export function DialogTree({ data, outline, focus, defaultOpen }: DialogTreeProps) {
  const forcedOpen = new Set((focus && outline.path.get(focus)) || []);
  const { entries } = outline;
  const standing = useStanding();
  const closed = standing ? closedNodes(data, standing) : new Set<string>();
  return (
    <TreeContext value={{ data, focus, forcedOpen, defaultOpen, standing, closed }}>
      <div className={styles.tree}>
        {entries.map((entry, i) => (
          <section key={entry.id} className={styles.entry}>
            {entries.length > 1 && (
              <h3 className={styles.entryLabel}>
                Opening {i + 1}
                {i > 0 && <span> (used when the earlier openings' conditions fail)</span>}
              </h3>
            )}
            <BlockView block={entry.block} parentSeen={false} parentTold={false} />
          </section>
        ))}
      </div>
    </TreeContext>
  );
}

/** How a node stands to the loaded save; without one, everything is open. */
function useReach(): (id: string) => Reach {
  const { save } = useSave();
  const { data, closed } = useTree();
  return (id) => {
    const node = data.nodes[id];
    if (!save || !node || !closed.has(id)) return "open";
    return beenThrough(node, data, save) ? "past" : "closed";
  };
}

/** What a block opens on, by the node or the link it starts with. */
function headReach({ steps: [first] }: Block, reachOf: (id: string) => Reach): Reach {
  if (first?.type === "node") return reachOf(first.node.id);
  return first?.type === "jump" ? reachOf(first.id) : "open";
}

/** `parentTold`: a closed stretch is under way, and the tree has already said so. */
function BlockView({
  block,
  parentSeen,
  parentTold,
  collapsed = false,
}: {
  block: Block;
  parentSeen: boolean;
  parentTold: boolean;
  collapsed?: boolean;
}) {
  const { save } = useSave();
  const { standing } = useTree();
  const reachOf = useReach();
  const steps = collapsed ? block.steps.slice(0, 1) : block.steps;
  const rendered = [];
  let seen = parentSeen;
  let told = parentTold;
  for (const [i, step] of steps.entries()) {
    switch (step.type) {
      case "node": {
        const { node } = step;
        seen = isSeen(node, seen, save);
        const reach = reachOf(node.id);
        if (reach === "open") told = false;
        else if (reach === "closed" && !told && isDrawn(node)) {
          // Its own condition may already tell, met or not.
          const explained = standing && node.req && conditionsMet(node.req, standing) !== undefined;
          if (!explained) {
            rendered.push(
              <p key={`closed-${node.id}`} className={styles.closed} title={CLOSED_TITLE}>
                Closed to you right now
              </p>,
            );
          }
          told = true;
        }
        rendered.push(<NodeStep key={node.id} node={node} seen={seen} reach={reach} />);
        break;
      }
      case "sequence":
        for (const [p, part] of step.parts.entries()) {
          rendered.push(
            <BlockView
              key={`sequence-${i}-${p}`}
              block={part}
              parentSeen={seen}
              parentTold={told}
            />,
          );
          // The next line plays on from this one, so what was said of it still holds.
          const reach = headReach(part, reachOf);
          if (reach !== "past") told = reach === "closed";
        }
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

  // Said on the first closed branch of a fork; its closed neighbours show it by their rail.
  let toldHere = told;
  const branches = [];
  for (const branch of block.branches) {
    const shut = headReach(branch.block, reachOf) === "closed";
    branches.push({ branch, shut, told: shut ? toldHere : told });
    if (shut) toldHere = true;
  }

  return (
    <>
      {rendered}
      {!collapsed && branches.length > 0 && (
        <ul className={styles.branches}>
          {branches.map(({ branch, shut, told }) => (
            <li key={branch.id} data-closed={shut || undefined}>
              <BranchView branch={branch} parentSeen={seen} parentTold={told} />
            </li>
          ))}
        </ul>
      )}
      {!collapsed && block.after && (
        <>
          <p className={styles.then}>Then</p>
          <BlockView block={block.after} parentSeen={seen} parentTold={toldHere} />
        </>
      )}
    </>
  );
}

function BranchView({
  branch,
  parentSeen,
  parentTold,
}: {
  branch: Branch;
  parentSeen: boolean;
  parentTold: boolean;
}) {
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
      <BlockView
        block={branch.block}
        parentSeen={parentSeen}
        parentTold={parentTold}
        collapsed={!open}
      />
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

/** Lists, sequences and their exits only show when they have something to say. */
const isDrawn = (node: DialogNode) =>
  (node.kind !== "list" && node.kind !== "sequence" && node.kind !== "exit") ||
  !!node.req ||
  !!node.fx;

function NodeStep({ node, seen, reach }: { node: DialogNode; seen: boolean; reach: Reach }) {
  const { focus } = useTree();
  const focused = focus === node.id;
  const content = (() => {
    switch (node.kind) {
      case "cue":
        return <CueStep node={node} seen={seen} reach={reach} />;
      case "answer":
        return <AnswerStep node={node} seen={seen} reach={reach} />;
      case "check":
        return <CheckStep node={node} reach={reach} />;
      case "page":
        return <PageStep node={node} reach={reach} />;
      case "list":
        return (
          <>
            <Requirements cond={node.req} label="These options appear only if" reach={reach} />
            <EffectList effects={node.fx} />
          </>
        );
      case "sequence":
      case "exit":
        return (
          <>
            <Requirements cond={node.req} reach={reach} />
            <EffectList effects={node.fx} />
          </>
        );
    }
  })();
  // Structural nodes render nothing, but links can still point at them.
  if (!isDrawn(node)) return <span id={`node-${node.id}`} className={styles.anchor} />;
  return (
    <div
      id={`node-${node.id}`}
      className={`${styles.step} ${page.linked}`}
      data-kind={node.kind}
      data-focus={focused || undefined}
      data-closed={reach === "closed" || undefined}
      aria-current={focused ? "location" : undefined}
    >
      {focused && <span className={page.linkedTag}>{FOCUS_LABEL[node.kind]}</span>}
      {content}
    </div>
  );
}

function CueStep({ node, seen, reach }: { node: CueNode; seen: boolean; reach: Reach }) {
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
      <Requirements cond={node.req} reach={reach} />
      <Requirements cond={node.textIf} label={WORDING} />
      <EffectList effects={node.fx} />
    </>
  );
}

/** For a line with two wordings (GameText draws them "first / second"). */
const WORDING = "Worded the first way only if";

function AnswerStep({ node, seen, reach }: { node: AnswerNode; seen: boolean; reach: Reach }) {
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
      <Requirements cond={node.req} reach={reach} />
      <Requirements cond={node.textIf} label={WORDING} />
      <Requirements cond={node.selectReq} label="Can be picked only if" reach={reach} />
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

function CheckStep({ node, reach }: { node: CheckNode; reach: Reach }) {
  return (
    <>
      <p className={styles.check}>
        <span className={styles.checkSkill}>{node.skill}</span> check
        {node.dc > 0 ? `, DC ${node.dc}` : ""} ({node.difficulty.toLowerCase()})
        {node.hidden && ", rolled silently"}
      </p>
      <Requirements cond={node.req} reach={reach} />
      <EffectList effects={node.fx} />
      <EffectList effects={node.fxSuccess} label="On success" />
      <EffectList effects={node.fxFail} label="On failure" />
    </>
  );
}

function PageStep({ node, reach }: { node: PageNode; reach: Reach }) {
  return (
    <>
      <p className={styles.page}>Book page{node.title ? `: ${node.title}` : ""}</p>
      <Requirements cond={node.req} reach={reach} />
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
          <Spoiler seen={seen}>{quoted(fill(stripLinks(target.text)), 80)}</Spoiler>
        ) : (
          "an earlier point"
        )}
      </a>
    </p>
  );
}
