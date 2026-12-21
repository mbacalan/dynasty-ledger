import { type ReactNode, useId } from "react";
import type { Effect } from "../shared/schema.ts";
import { EffectList, SoulSeal, StatusMark, Tag } from "./Annotations.tsx";
import styles from "./Legend.module.css";
import page from "./Page.module.css";

const SAMPLE_EFFECTS: Effect[] = [
  { kind: "flag", text: "Cassia Romance +1" },
  { kind: "pf", text: "Profit Factor +1" },
  { kind: "quest", text: "objective completed" },
  { kind: "combat", text: "combat starts" },
];

function Entry({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt>{mark}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * The legend: a header button opening a native popover. It sits in the top layer and
 * closes on Esc or a click outside, so opening it never shifts the page.
 */
export function Legend() {
  const id = useId();
  return (
    <>
      <button type="button" className={styles.trigger} popoverTarget={id}>
        Legend
      </button>
      <div
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        className={`${page.dialog} ${page.bracketed} ${styles.panel}`}
      >
        <div className={page.dialogHead}>
          <h2 id={`${id}-title`} className={page.dialogTitle}>
            Legend
          </h2>
          <button
            type="button"
            className={page.button}
            popoverTarget={id}
            popoverTargetAction="hide"
          >
            Close
          </button>
        </div>

        <h3 className={`${page.subTitle} ${page.dialogGroup}`}>Lines and options</h3>
        <dl className={styles.entries}>
          <Entry
            mark={
              <>
                <SoulSeal shift={{ dir: "Faith", value: 3 }} />
                <SoulSeal shift={{ dir: "Hope", value: 3 }} />
                <SoulSeal shift={{ dir: "Corruption", value: 3 }} />
              </>
            }
          >
            Conviction gained by picking the option.
          </Entry>
          <Entry mark={<SoulSeal shift={{ dir: "Faith", value: 10 }} required />}>
            The option is shown, or can be picked, only with this much conviction.
          </Entry>
          <Entry mark={<Tag tone="check">Coercion</Tag>}>The option leads to a skill check.</Entry>
          <Entry mark={<Tag tone="picked">Your choice</Tag>}>Picked in the loaded save.</Entry>
          <Entry
            mark={
              <>
                <Tag tone="met">Met in your save</Tag>
                <Tag tone="unmet">Not met in your save</Tag>
              </>
            }
          >
            Whether the loaded save meets a line's or option's conditions as it stands. Where the
            save doesn't hold the answer (an item carried, a roll made during the conversation), it
            says it can't tell.
          </Entry>
          <Entry mark={<span className={styles.closed}>Closed to you right now</span>}>
            The loaded save can't get here as it stands: every way passes a condition it doesn't
            meet, or something the game shows only once. Closed parts are faded and hang from a
            dashed line, except what you've been through. A later turn of the story can open one
            again, and one the atlas can't be sure of isn't marked.
          </Entry>
          <Entry mark={<Tag tone="remembered">Remembered later</Tag>}>
            Another conversation or event checks whether you picked this. Click it to see where.
          </Entry>
          <Entry mark={<Tag tone="achievement">Achievement</Tag>}>
            The option unlocks an achievement, adds to its counter, or starts the story event that
            unlocks it. Purple effects name the achievement; “affects” means its trigger checks
            something the option does.
          </Entry>
          <Entry mark={<EffectList effects={SAMPLE_EFFECTS} />}>
            What a line or option does. Green: hidden companion and story counters, such as romance
            or loyalty; the game has no approval meter, so these keep score. Brass: items, Profit
            Factor, reputation and colonies. Rust: combat. Minor scripted events are folded into “N
            scripted events”.
          </Entry>
        </dl>

        <h3 className={`${page.subTitle} ${page.dialogGroup}`}>Lists and progress</h3>
        <dl className={styles.entries}>
          <Entry mark={<Tag>3 significant</Tag>}>
            Lines and options with consequences: a skill check, conviction, a choice remembered
            later, or an effect on companions, story counters, quests, items, Profit Factor,
            reputation, combat or achievements.
          </Entry>
          <Entry
            mark={
              <>
                <StatusMark state="Completed" />
                <StatusMark state="Started" />
                <StatusMark state="Failed" />
                <StatusMark state="None" />
              </>
            }
          >
            Quest and objective status in the loaded save: completed, in progress, failed, not
            started.
          </Entry>
          <Entry mark={<span className={styles.blurred}>Blurred text</span>}>
            Not seen in your save yet. Click it to reveal, or turn on “Show unseen”.
          </Entry>
        </dl>
      </div>
    </>
  );
}
