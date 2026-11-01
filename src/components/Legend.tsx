import { SoulSeal, Tag } from "./Annotations.tsx";
import styles from "./Legend.module.css";

export function Legend() {
  return (
    <details className={styles.legend}>
      <summary>How to read this</summary>
      <dl>
        <div>
          <dt>
            <SoulSeal shift={{ dir: "Faith", value: 3 }} />{" "}
            <SoulSeal shift={{ dir: "Hope", value: 3 }} />{" "}
            <SoulSeal shift={{ dir: "Corruption", value: 3 }} />
          </dt>
          <dd>Conviction gained by picking the option.</dd>
        </div>
        <div>
          <dt>
            <Tag tone="picked">Your choice</Tag>
          </dt>
          <dd>Picked in the loaded save.</dd>
        </div>
        <div>
          <dt>
            <Tag tone="remembered">Remembered later</Tag>
          </dt>
          <dd>Another conversation or event checks whether you picked this.</dd>
        </div>
        <div>
          <dt>
            <Tag tone="achievement">Achievement</Tag>
          </dt>
          <dd>
            The option unlocks an achievement, adds to its counter, or starts the story event that
            unlocks it. Purple effects name the achievement; “affects” means its trigger checks
            something the option does.
          </dd>
        </div>
        <div>
          <dt>
            <Tag tone="check">Coercion</Tag>
          </dt>
          <dd>The option leads to a skill check.</dd>
        </div>
        <div>
          <dt>Green effects</dt>
          <dd>
            Hidden companion and story counters, such as romance or loyalty. The game shows no
            approval meter, so these are how it keeps score.
          </dd>
        </div>
        <div>
          <dt>Blurred text</dt>
          <dd>
            Not seen in your save yet. Click it to reveal, or turn on “Show unseen” at the top.
          </dd>
        </div>
      </dl>
    </details>
  );
}
