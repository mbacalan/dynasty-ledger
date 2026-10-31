import { useAtlas } from "../data/atlas.ts";
import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import { Legend } from "./Legend.tsx";
import styles from "./Views.module.css";

const SAVE_FOLDER = String.raw`%USERPROFILE%\AppData\LocalLow\Owlcat Games\Warhammer 40000 Rogue Trader\Saved Games`;

export function HomeView() {
  const atlas = useAtlas();
  const { save } = useSave();
  const questStates = save ? [...save.quests.values()] : [];
  const count = (s: string) => questStates.filter((q) => q === s).length;

  return (
    <article className={styles.article}>
      <title>Rogue Trader Atlas</title>
      <header className={styles.header}>
        <h1 className={styles.title}>The Dynasty's Ledger</h1>
        <p className={styles.lede}>
          Every quest and conversation in Rogue Trader {atlas.gameVersion}, with the choices that
          shift your conviction, sway companions or change how a quest ends. Pick a quest or
          conversation on the left.
        </p>
      </header>

      {save ? (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{save.character}'s progress</h2>
          <dl className={styles.facts}>
            <div>
              <dt>Quests completed</dt>
              <dd>{count("Completed")}</dd>
            </div>
            <div>
              <dt>In progress</dt>
              <dd>{count("Started")}</dd>
            </div>
            <div>
              <dt>Failed</dt>
              <dd>{count("Failed")}</dd>
            </div>
            <div>
              <dt>Conversations had</dt>
              <dd>{save.dialogs.size}</dd>
            </div>
            <div>
              <dt>Options picked</dt>
              <dd>{save.answers.size}</dd>
            </div>
            <div>
              <dt>Achievements earned</dt>
              <dd>
                {atlas.achievements.filter((a) => save.achievements.get(a.id)?.unlocked).length}
              </dd>
            </div>
          </dl>
          <p className={styles.muted}>
            Read the <a href={href.journal()}>journal</a> to see every conversation, choice and
            quest step in the order it happened. Companion and story counters are listed under{" "}
            <a href={href.flags()}>Companions &amp; counters</a>.
          </p>
        </section>
      ) : (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Load a save to see your path</h2>
          <p className={styles.muted}>
            Use “Load save” at the top and pick a <code>.zks</code> file. It's read in your browser
            and never uploaded. Saves live in:
          </p>
          <p className={styles.folder}>{SAVE_FOLDER}</p>
          <p className={styles.muted}>
            Until a save is loaded, every quest and line counts as unseen and stays blurred.
          </p>
        </section>
      )}

      <section className={styles.section}>
        <Legend />
      </section>

      <p className={styles.faint}>
        {atlas.quests.length} quests, {Object.keys(atlas.dialogs).length} conversations. Data built{" "}
        {new Date(atlas.builtAt).toLocaleString()} from your game files.
      </p>
    </article>
  );
}
