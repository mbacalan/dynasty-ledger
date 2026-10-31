import { perConversation } from "../data/links.ts";
import { useSave } from "../save/saveStore.ts";
import type { ObjectiveChange, ObjectiveEntry } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { StatusMark, Tag } from "./Annotations.tsx";
import { GameText } from "./GameText.tsx";
import { ConversationLink, Joined } from "./Links.tsx";
import styles from "./Views.module.css";

const OBJECTIVE_CHANGE: Record<ObjectiveChange, string> = {
  given: "Given in",
  completed: "Completed in",
  failed: "Failed in",
};

/** Where in the conversations an objective is given, completed or failed. */
function ObjectiveLinks({ objective }: { objective: ObjectiveEntry }) {
  const changes = (["given", "completed", "failed"] as const)
    .map((set) => ({ set, links: perConversation(objective.links?.filter((l) => l.set === set)) }))
    .filter((c) => c.links.length > 0);
  if (!changes.length) return null;
  return changes.map(({ set, links }) => (
    <p key={set} className={styles.faint}>
      {OBJECTIVE_CHANGE[set]} <Joined items={links} render={(l) => <ConversationLink link={l} />} />
    </p>
  ));
}

function formatGameTime(t?: string): string | undefined {
  const m = t && /^(?:(\d+)\.)?(\d+):(\d+)/.exec(t);
  if (!m) return undefined;
  const days = Number(m[1] ?? 0);
  return `${days ? `day ${days + 1}, ` : ""}${m[2]}:${m[3]}`;
}

interface ItemProps {
  objective: ObjectiveEntry;
  focus?: string;
  /** The quest's only visible step. */
  only?: boolean;
  notes?: ObjectiveEntry[];
}

function ObjectiveItem({ objective: o, focus, only, notes }: ItemProps) {
  const { save } = useSave();
  const progress = save?.objectives.get(o.id);
  const seen = !!progress;
  const givenAt = formatGameTime(progress?.startedAt);
  // Untitled objectives with a description read as that description, as addendums do in-game.
  const text = o.title || o.description;

  return (
    <li id={`objective-${o.id}`} data-focus={o.id === focus || undefined}>
      <StatusMark state={progress?.state} />
      <div>
        <p>
          {text ? (
            <Spoiler seen={seen}>
              <GameText text={text} />
            </Spoiler>
          ) : o.internalName ? (
            <>
              <Spoiler seen={seen}>
                <span className={styles.untitled}>{o.internalName}</span>
              </Spoiler>
              <Tag title="No title or description in the game files. This is its file name.">
                file name
              </Tag>
            </>
          ) : (
            <span className={styles.untitled} title="No title or description in the game files">
              {only ? "Single step" : "Unnamed step"}
            </span>
          )}
        </p>
        {o.title && o.description && (
          <p className={styles.muted}>
            <Spoiler seen={seen}>
              <GameText text={o.description} />
            </Spoiler>
          </p>
        )}
        <ObjectiveLinks objective={o} />
        {givenAt && <p className={styles.faint}>Given at {givenAt} game time</p>}
        {notes && (
          <ul className={styles.notes}>
            {notes.map((n) => (
              <ObjectiveItem key={n.id} objective={n} focus={focus} />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/**
 * A quest's objectives as the journal arranges them: steps in order, addendums as notes under the
 * step that lists them, and objectives the journal never shows tucked away at the end.
 */
export function QuestObjectives({
  objectives,
  focus,
}: {
  objectives: ObjectiveEntry[];
  focus?: string;
}) {
  const visible = objectives.filter((o) => !o.hidden);
  const visibleIds = new Set(visible.map((o) => o.id));
  const isNote = (o: ObjectiveEntry) => !!o.parent && visibleIds.has(o.parent);
  const notes = Map.groupBy(visible.filter(isNote), (o) => o.parent);
  const steps = visible.filter((o) => !isNote(o));
  const hidden = objectives.filter((o) => o.hidden);

  return (
    <>
      {steps.length > 0 && (
        <ol className={styles.objectives}>
          {steps.map((o) => (
            <ObjectiveItem
              key={o.id}
              objective={o}
              focus={focus}
              only={steps.length === 1}
              notes={notes.get(o.id)}
            />
          ))}
        </ol>
      )}
      {hidden.length > 0 && (
        <details
          className={styles.hiddenSteps}
          open={hidden.some((o) => o.id === focus) || undefined}
        >
          <summary>Hidden from the in-game journal ({hidden.length})</summary>
          <ol className={styles.objectives}>
            {hidden.map((o) => (
              <ObjectiveItem key={o.id} objective={o} focus={focus} />
            ))}
          </ol>
        </details>
      )}
    </>
  );
}
