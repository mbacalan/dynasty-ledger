import { useAtlas, useDialogs } from "../data/atlas.ts";
import { perConversation } from "../data/links.ts";
import { href } from "../routing.ts";
import type { SaveState } from "../save/parseSave.ts";
import { useSave } from "../save/saveStore.ts";
import type {
  AnswerNode,
  Conditions,
  DialogData,
  DialogNode,
  Effect,
  Id,
  ObjectiveChange,
  ObjectiveEntry,
  QuestDetails,
  QuestEntry,
  Requirement,
} from "../shared/schema.ts";
import { isSignificantEffect, isSignificantNode } from "../shared/significance.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { EffectList, Marks, SoulSeal, Speaker, StatusMark, Tag } from "./Annotations.tsx";
import { GameText } from "./GameText.tsx";
import page from "./Page.module.css";
import styles from "./QuestStory.module.css";

type Change = ObjectiveChange | "checks" | "moves" | "indirect";

/** A conversation's part in the quest, at the line that plays it when there is one. */
interface Beat {
  dialog: Id;
  node?: Id;
  set: Change;
  /** The condition or effect behind it, in the game's words. */
  note?: string;
}

const CHANGE_TEXT: Record<Change, string> = {
  given: "Given in",
  completed: "Completed in",
  failed: "Failed in",
  checks: "Checked in",
  moves: "Moved forward in",
  indirect: "Indirectly in",
};

function requirements(cond: Conditions | undefined): Requirement[] {
  return cond?.items.flatMap((i) => ("items" in i ? requirements(i) : [i])) ?? [];
}

function nodeConditions(n: DialogNode): Requirement[] {
  return [
    ...requirements(n.req),
    ...(n.kind === "cue" || n.kind === "answer" ? requirements(n.textIf) : []),
    ...(n.kind === "answer" ? requirements(n.selectReq) : []),
  ];
}

function nodeEffects(n: DialogNode): Effect[] {
  return [
    ...(n.fx ?? []),
    ...(n.kind === "check" ? [...(n.fxSuccess ?? []), ...(n.fxFail ?? [])] : []),
  ];
}

const isAbout = (questId: Id) => (r: { ref?: Requirement["ref"] }) =>
  r.ref?.type === "quest" && r.ref.id === questId;

/**
 * Where a conversation tests the quest: the first place for each objective it checks, or for the
 * quest as a whole (no `objective`).
 */
function checksIn(data: DialogData, questId: Id): Array<{ beat: Beat; objective?: Id }> {
  const found = new Map<string, { beat: Beat; objective?: Id }>();
  const add = (r: Requirement, node?: Id) => {
    const objective = r.ref?.type === "quest" ? r.ref.objective : undefined;
    if (found.has(objective ?? "")) return;
    const note = `${r.not ? "not " : ""}${r.text}`;
    found.set(objective ?? "", { beat: { dialog: data.id, node, set: "checks", note }, objective });
  };
  for (const r of requirements(data.req).filter(isAbout(questId))) add(r);
  for (const n of Object.values(data.nodes)) {
    for (const r of nodeConditions(n).filter(isAbout(questId))) add(r, n.id);
  }
  return [...found.values()];
}

/** Where a conversation changes the quest itself rather than one of its steps. */
function questMoves(data: DialogData, questId: Id): Beat[] {
  const atStart = [...(data.startFx ?? []), ...(data.finishFx ?? [])].filter(isAbout(questId));
  const beats: Beat[] = atStart.map((e) => ({ dialog: data.id, set: "moves", note: e.text }));
  for (const n of Object.values(data.nodes)) {
    const e = nodeEffects(n).find(
      (x) => isAbout(questId)(x) && x.ref?.type === "quest" && !x.ref.objective,
    );
    if (e) beats.push({ dialog: data.id, node: n.id, set: "moves", note: e.text });
  }
  return beats.slice(0, 1);
}

const listsOfAnswer = new WeakMap<DialogData, Map<Id, Id[]>>();

function answerLists(data: DialogData): Map<Id, Id[]> {
  let lists = listsOfAnswer.get(data);
  if (!lists) {
    lists = new Map();
    for (const n of Object.values(data.nodes)) {
      if (n.kind !== "list") continue;
      for (const a of n.answers) lists.set(a, [...(lists.get(a) ?? []), n.id]);
    }
    listsOfAnswer.set(data, lists);
  }
  return lists;
}

/** A line the game showed; an option counts once its list was shown, picked or not. */
function seenLine(data: DialogData, node: DialogNode, save: SaveState | null): boolean {
  if (!save) return false;
  if (node.kind === "cue") return save.cues.has(node.id);
  if (node.kind === "answer") {
    return (
      save.answers.has(node.id) ||
      (answerLists(data).get(node.id) ?? []).some((l) => save.answerLists.has(l))
    );
  }
  return save.dialogs.has(data.id);
}

/** A conversation's options with consequences, folded away. */
function Choices({ data }: { data: DialogData }) {
  const { save } = useSave();
  const answers = Object.values(data.nodes).filter(
    (n): n is AnswerNode => n.kind === "answer" && isSignificantNode(n),
  );
  if (!answers.length) return null;
  return (
    <details className={styles.choices}>
      <summary>
        {answers.length} {answers.length === 1 ? "choice" : "choices"} with consequences in this
        conversation
      </summary>
      <ul>
        {answers.map((a) => {
          const picked = !!save?.answers.has(a.id);
          return (
            <li key={a.id} data-picked={picked || undefined}>
              <a href={href.dialog(data.id, a.id)}>
                <Spoiler seen={seenLine(data, a, save)}>
                  <GameText text={a.text} links={false} />
                </Spoiler>
              </a>
              <Marks>
                {picked && <Tag tone="picked">Your choice</Tag>}
                {a.checkTag && <Tag tone="check">{a.checkTag}</Tag>}
                {a.soul && <SoulSeal shift={a.soul} />}
                {a.remembered && <Tag tone="remembered">Remembered later</Tag>}
              </Marks>
              <EffectList effects={a.fx?.filter(isSignificantEffect)} />
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function BeatView({
  beat,
  data,
  withChoices,
}: {
  beat: Beat;
  data: DialogData;
  withChoices: boolean;
}) {
  const { dialogs } = useAtlas();
  const { save } = useSave();
  const node = beat.node ? data.nodes[beat.node] : undefined;
  const line = node?.kind === "cue" || node?.kind === "answer" ? node : undefined;
  return (
    <div className={styles.beat} data-set={beat.set}>
      <p className={styles.where}>
        {CHANGE_TEXT[beat.set]}{" "}
        <a href={href.dialog(beat.dialog)}>
          <Spoiler seen={!!save?.dialogs.has(beat.dialog)}>{dialogs[beat.dialog]?.name}</Spoiler>
        </a>
        {beat.node && !line && " (a scripted step)"}
        {!beat.node && beat.note && beat.set === "checks" && " (before it starts)"}
      </p>
      {line?.text && (
        <blockquote className={styles.line}>
          <Speaker>{line.kind === "answer" ? "You" : (line.speaker ?? "Speaker")}</Speaker>
          <Spoiler seen={seenLine(data, line, save)}>
            <GameText text={line.text} />
          </Spoiler>{" "}
          <a className={styles.seeWhere} href={href.dialog(beat.dialog, beat.node)}>
            see in the conversation
          </a>
        </blockquote>
      )}
      {beat.note && (
        <p className={styles.note}>
          {beat.set === "checks" ? "Only if " : ""}
          {beat.note}
        </p>
      )}
      {withChoices && <Choices data={data} />}
    </div>
  );
}

interface StoryProps {
  /** Each step's beats, built once: `isFirst` compares beats by identity. */
  beats: Map<Id, Beat[]>;
  dialogs: Map<Id, DialogData>;
  /** Whether this beat is where its conversation first appears (its choices show there). */
  isFirst: (b: Beat) => boolean;
}

function Step({
  objective: o,
  beats: all,
  dialogs,
  isFirst,
}: StoryProps & { objective: ObjectiveEntry }) {
  const { save } = useSave();
  const progress = save?.objectives.get(o.id);
  const beats = all.get(o.id) ?? [];
  return (
    <li className={styles.step} data-addendum={o.addendum || undefined}>
      <p className={styles.objective}>
        <StatusMark state={progress?.state} />
        {o.addendum && <span className={styles.addendum}>Addendum</span>}
        <Spoiler seen={!!progress}>
          <GameText text={o.title || o.description || o.internalName || "Unnamed step"} />
        </Spoiler>
      </p>
      {beats.map((b) => (
        <BeatView
          key={`${b.set}:${b.dialog}`}
          beat={b}
          data={dialogs.get(b.dialog)!}
          withChoices={isFirst(b)}
        />
      ))}
      {!beats.length && (
        <p className={styles.none}>No conversation gives or completes this step.</p>
      )}
    </li>
  );
}

const GROUPS: Array<{ set: Change; title: string; hint: string }> = [
  {
    set: "moves",
    title: "Also moves it forward",
    hint: "These change the quest itself, not one step.",
  },
  { set: "checks", title: "Reacts to the quest", hint: "These check how the quest stands." },
  {
    set: "indirect",
    title: "Indirectly linked",
    hint: "These start story events that advance it.",
  },
];

/**
 * A quest read as its story: each step in journal order, with the conversations and the exact
 * lines that give, complete, fail or check it, then the conversations that touch the quest as a
 * whole. A conversation's choices are listed where it first appears.
 */
export function QuestStory({ quest, details }: { quest: QuestEntry; details: QuestDetails }) {
  const visible = quest.objectives.filter((o) => !o.hidden);
  const hidden = quest.objectives.filter((o) => o.hidden);
  const ids = [
    ...new Set([
      ...quest.objectives.flatMap((o) => (details.links[o.id] ?? []).map((l) => l.dialog)),
      ...details.dialogs.map((d) => d.id),
    ]),
  ];
  const dialogs = useDialogs(ids);

  // Checks of one step go under that step; the rest of the quest's conversations close the story.
  const stepChecks = new Map<Id, Beat[]>();
  const closing: Beat[] = [];
  const withBeats = new Set(
    quest.objectives.flatMap((o) => (details.links[o.id] ?? []).map((l) => l.dialog)),
  );
  for (const { id, rel } of details.dialogs) {
    const data = dialogs.get(id)!;
    if (rel === "mentions") {
      const checks = checksIn(data, quest.id);
      // A few test the quest somewhere a line can't show (inside an effect's condition, say).
      if (!checks.length) closing.push({ dialog: id, set: "checks" });
      for (const { beat, objective } of checks) {
        if (objective) stepChecks.set(objective, [...(stepChecks.get(objective) ?? []), beat]);
        else closing.push(beat);
      }
    } else if (rel === "indirect") {
      closing.push({ dialog: id, set: "indirect" });
    } else if (!withBeats.has(id)) {
      const moves = questMoves(data, quest.id);
      closing.push(...(moves.length ? moves : [{ dialog: id, set: "moves" as const }]));
    }
  }

  const beats = new Map(
    quest.objectives.map((o): [Id, Beat[]] => [
      o.id,
      [
        ...(["given", "completed", "failed"] as const).flatMap((set) =>
          perConversation(details.links[o.id]?.filter((l) => l.set === set)).map((l) => ({
            ...l,
            set,
          })),
        ),
        ...(stepChecks.get(o.id) ?? []),
      ],
    ]),
  );

  // Render order: visible steps, hidden steps, then the closing groups.
  const order = [...visible, ...hidden].flatMap((o) => beats.get(o.id) ?? []);
  for (const g of GROUPS) order.push(...closing.filter((b) => b.set === g.set));
  const first = new Map<Id, Beat>();
  for (const b of order) if (!first.has(b.dialog)) first.set(b.dialog, b);
  const props: StoryProps = { beats, dialogs, isFirst: (b) => first.get(b.dialog) === b };

  return (
    <>
      <ol className={styles.story}>
        {visible.map((o) => (
          <Step key={o.id} objective={o} {...props} />
        ))}
      </ol>

      {hidden.length > 0 && (
        <details className={styles.hidden}>
          <summary>Hidden from the in-game journal ({hidden.length})</summary>
          <ol className={styles.story}>
            {hidden.map((o) => (
              <Step key={o.id} objective={o} {...props} />
            ))}
          </ol>
        </details>
      )}

      {GROUPS.map(({ set, title, hint }) => {
        const beats = closing.filter((b) => b.set === set);
        if (!beats.length) return null;
        return (
          <div key={set} className={styles.closing}>
            <h3 className={page.subTitle}>{title}</h3>
            <p className={styles.none}>{hint}</p>
            {beats.map((b) => (
              <BeatView
                key={`${b.dialog}:${b.node ?? ""}`}
                beat={b}
                data={dialogs.get(b.dialog)!}
                withChoices={props.isFirst(b)}
              />
            ))}
          </div>
        );
      })}
    </>
  );
}
