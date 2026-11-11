import { perConversation } from "../data/links.ts";
import { useFocus } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import type { ObjectiveChange, ObjectiveEntry, ObjectiveLink } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { StatusMark, Tag } from "./Annotations.tsx";
import { GameText } from "./GameText.tsx";
import { ConversationLink, Joined } from "./Links.tsx";
import page from "./Page.module.css";
import styles from "./Quest.module.css";

/** An objective with the conversation lines that give, complete or fail it (from its quest's details). */
export type LinkedObjective = ObjectiveEntry & { links?: ObjectiveLink[] };

const OBJECTIVE_CHANGE: Record<ObjectiveChange, string> = {
  given: "Given in",
  completed: "Completed in",
  failed: "Failed in",
};

/** Where in the conversations an objective is given, completed or failed. */
function ObjectiveLinks({ objective }: { objective: LinkedObjective }) {
  const changes = (["given", "completed", "failed"] as const)
    .map((set) => ({ set, links: perConversation(objective.links?.filter((l) => l.set === set)) }))
    .filter((c) => c.links.length > 0);
  if (!changes.length) return null;
  return changes.map(({ set, links }) => (
    <p key={set} className={styles.meta}>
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

const Crosshair = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.25" />
    <circle cx="8" cy="8" r="1.1" fill="currentColor" />
    <path
      d="M8 .75v3.5M8 11.75v3.5M.75 8h3.5M11.75 8h3.5"
      stroke="currentColor"
      strokeWidth="1.25"
    />
  </svg>
);

interface LineProps {
  objective: LinkedObjective;
  seen: boolean;
  /** The quest's only visible step. */
  only?: boolean;
}

/** What the journal calls the objective, or the closest stand-in when it has no text. */
function ObjectiveLine({ objective: o, seen, only }: LineProps) {
  // Untitled objectives with a description read as that description, as addendums do in-game.
  const text = o.title || o.description;
  if (text) {
    return (
      <Spoiler seen={seen}>
        <GameText text={text} />
      </Spoiler>
    );
  }
  if (o.internalName) {
    return (
      <>
        <Spoiler seen={seen}>
          <span className={styles.untitled}>{o.internalName}</span>
        </Spoiler>
        <Tag title="No title or description in the game files. This is its file name.">
          file name
        </Tag>
      </>
    );
  }
  return (
    <span className={styles.untitled} title="No title or description in the game files">
      {only ? "Single step" : "Unnamed step"}
    </span>
  );
}

function ObjectiveDetails({ objective: o, seen }: { objective: LinkedObjective; seen: boolean }) {
  const { save } = useSave();
  const givenAt = formatGameTime(save?.objectives.get(o.id)?.startedAt);
  return (
    <>
      {o.title && o.description && (
        <p className={page.muted}>
          <Spoiler seen={seen}>
            <GameText text={o.description} />
          </Spoiler>
        </p>
      )}
      {o.destination && (
        <p className={styles.destination} title="Where it takes place">
          <Crosshair />
          <Spoiler seen={seen}>{o.destination}</Spoiler>
        </p>
      )}
      <ObjectiveLinks objective={o} />
      {givenAt && <p className={styles.meta}>Given at {givenAt} game time</p>}
    </>
  );
}

function Note({ objective: o }: { objective: LinkedObjective }) {
  const { save } = useSave();
  const progress = save?.objectives.get(o.id);
  const focused = useFocus() === o.id;
  return (
    <li
      id={`objective-${o.id}`}
      className={page.linked}
      data-focus={focused || undefined}
      aria-current={focused ? "location" : undefined}
    >
      {focused && <span className={page.linkedTag}>Linked addendum</span>}
      <StatusMark state={progress?.state} small />
      <div className={styles.objectiveBody}>
        <p className={styles.objectiveText}>
          <ObjectiveLine objective={o} seen={!!progress} />
        </p>
        <ObjectiveDetails objective={o} seen={!!progress} />
      </div>
    </li>
  );
}

interface StepProps extends Omit<LineProps, "seen"> {
  /** Position in the journal, shown as the in-game "//*003--" serial. */
  serial?: number;
  notes?: LinkedObjective[];
}

function Step({ objective: o, only, serial, notes }: StepProps) {
  const { save } = useSave();
  const focused = useFocus() === o.id;
  const progress = save?.objectives.get(o.id);
  const seen = !!progress;
  return (
    <li
      id={`objective-${o.id}`}
      className={`${styles.objective} ${page.bracketed}`}
      data-focus={focused || undefined}
      aria-current={focused ? "location" : undefined}
    >
      {focused && (
        <span className={`${page.linkedTag} ${styles.objectiveTag}`}>Linked objective</span>
      )}
      {serial && (
        <span className={styles.serial} aria-hidden="true">
          {`//*${String(serial).padStart(3, "0")}--`}
        </span>
      )}
      <p className={styles.objectiveHead}>
        <StatusMark state={progress?.state} />
        <span className={styles.objectiveText}>
          <ObjectiveLine objective={o} seen={seen} only={only} />
        </span>
      </p>
      <div className={styles.objectiveBody}>
        <ObjectiveDetails objective={o} seen={seen} />
        {notes && (
          <>
            <p className={styles.label}>Addenda</p>
            <ul className={styles.notes}>
              {notes.map((n) => (
                <Note key={n.id} objective={n} />
              ))}
            </ul>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * A quest's objectives as the journal arranges them: steps in order, addenda inside the step that
 * lists them, and objectives the journal never shows tucked away at the end.
 */
export function QuestObjectives({ objectives }: { objectives: LinkedObjective[] }) {
  const focus = useFocus();
  const visible = objectives.filter((o) => !o.hidden);
  const visibleIds = new Set(visible.map((o) => o.id));
  const isNote = (o: LinkedObjective) => !!o.parent && visibleIds.has(o.parent);
  const notes = Map.groupBy(visible.filter(isNote), (o) => o.parent);
  const steps = visible.filter((o) => !isNote(o));
  const hidden = objectives.filter((o) => o.hidden);

  return (
    <>
      {steps.length > 0 && (
        <ol className={styles.objectives}>
          {steps.map((o, i) => (
            <Step
              key={o.id}
              objective={o}
              only={steps.length === 1}
              serial={i + 1}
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
              <Step key={o.id} objective={o} />
            ))}
          </ol>
        </details>
      )}
    </>
  );
}
