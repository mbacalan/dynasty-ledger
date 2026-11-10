import { lazy, Suspense } from "react";
import { useAtlas } from "../data/atlas.ts";
import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import { Page } from "./Page.tsx";
import page from "./Page.module.css";
import styles from "./HomeView.module.css";

const SAVE_FOLDER = String.raw`%USERPROFILE%\AppData\LocalLow\Owlcat Games\Warhammer 40000 Rogue Trader\Saved Games`;

// Lazy, behind the build constant written out here, so the local build drops the import.
const BuiltFromNote =
  import.meta.env.MODE === "hosted" ? lazy(() => import("../hosted/BuiltFromNote.tsx")) : null;

export function HomeView() {
  const atlas = useAtlas();
  const { save } = useSave();
  const questStates = save ? [...save.quests.values()] : [];
  // The hosted site builds from the modding template alone, which doesn't say its version.
  const version = atlas.gameVersion === "unknown" ? "" : ` ${atlas.gameVersion}`;
  const count = (s: string) => questStates.filter((q) => q === s).length;

  return (
    <Page
      heading="The Dynasty's Ledger"
      intro={
        <p className={page.lede}>
          Every quest and conversation in Rogue Trader{version}, with the choices that shift your
          conviction, sway companions or change how a quest ends. Pick a quest or conversation on
          the left.
        </p>
      }
    >
      {save ? (
        <section className={page.section}>
          <h2 className={page.sectionTitle}>{save.character}'s progress</h2>
          <dl className={page.facts}>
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
          <p className={page.muted}>
            Read the <a href={href.journal()}>journal</a> to see every conversation, choice and
            quest step in the order it happened. Companion and story counters are listed under{" "}
            <a href={href.flags()}>Companions &amp; counters</a>.
          </p>
        </section>
      ) : (
        <section className={page.section}>
          <h2 className={page.sectionTitle}>Load a save to see your path</h2>
          <p className={page.muted}>
            Use “Load save” at the top and pick a <code>.zks</code> file. It's read in your browser
            and never uploaded. Saves live in:
          </p>
          <p className={styles.folder}>{SAVE_FOLDER}</p>
          <p className={page.muted}>
            In Edge or Chrome, “Watch save folder” follows that folder instead: the atlas loads each
            new save a few seconds after the game has finished writing it. It only ever reads. The
            browser grants it read access alone, and it never opens a save the game may still be
            writing.
          </p>
          <p className={page.muted}>
            Until a save is loaded, every quest and line counts as unseen and stays blurred.
          </p>
        </section>
      )}

      <p className={page.faint}>
        {atlas.quests.length} quests, {Object.keys(atlas.dialogs).length} conversations. Data built{" "}
        {new Date(atlas.builtAt).toLocaleString()} from your game files.
      </p>
      {BuiltFromNote && (
        <Suspense fallback={null}>
          <BuiltFromNote />
        </Suspense>
      )}
    </Page>
  );
}
