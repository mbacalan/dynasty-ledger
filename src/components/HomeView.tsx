import { lazy, Suspense } from "react";
import { UNOFFICIAL } from "../about.ts";
import { type Atlas, useAtlas } from "../data/atlas.ts";
import { REMEMBRANCER } from "../features.ts";
import { href } from "../routing.ts";
import type { SaveState } from "../save/parseSave.ts";
import { useSave } from "../save/saveStore.ts";
import type { DialogEntry, QuestEntry } from "../shared/schema.ts";
import { QuestLink } from "./Links.tsx";
import { Page } from "./Page.tsx";
import page from "./Page.module.css";
import styles from "./HomeView.module.css";
import { TreeSpecimen } from "./TreeSpecimen.tsx";

const SAVE_FOLDER = String.raw`%USERPROFILE%\AppData\LocalLow\Owlcat Games\Warhammer 40000 Rogue Trader\Saved Games`;
/** How many quests in progress the overview names before pointing at the list. */
const QUESTS_SHOWN = 5;

// Lazy, behind the build constant written out here, so the local build drops the import.
const BuiltFromNote =
  import.meta.env.MODE === "hosted" ? lazy(() => import("../hosted/BuiltFromNote.tsx")) : null;

/** The conversation the save had last, from its journal. */
function lastConversation(atlas: Atlas, save: SaveState): DialogEntry | undefined {
  const last = save.journal.findLast((e) => e.kind === "dialog" && atlas.dialogs[e.id]);
  return last && "id" in last ? atlas.dialogs[last.id] : undefined;
}

/** Titled quests still in progress, the most recently started first. */
function questsInProgress(atlas: Atlas, save: SaveState): QuestEntry[] {
  const open = (id: string) =>
    save.quests.get(id) === "Started" && !!atlas.questById.get(id)?.title;
  const started = save.journal
    .filter((e) => e.kind === "quest" && e.state === "started")
    .map((e) => ("id" in e ? e.id : ""))
    .reverse();
  // Saves stored before the journal existed have no order to go by; the game's own order then.
  const ids = new Set([...started, ...atlas.quests.map((q) => q.id)].filter(open));
  return [...ids].flatMap((id) => atlas.questById.get(id) ?? []);
}

function Progress({ atlas, save }: { atlas: Atlas; save: SaveState }) {
  const states = [...save.quests.values()];
  const count = (state: string) => states.filter((s) => s === state).length;
  const last = lastConversation(atlas, save);
  const open = questsInProgress(atlas, save);
  return (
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
          <dt>Conversations had</dt>
          <dd>{save.dialogs.size}</dd>
        </div>
        <div>
          <dt>Choices made</dt>
          <dd>{save.answers.size}</dd>
        </div>
      </dl>
      {last && (
        <p className={page.muted}>
          Last conversation: <a href={href.dialog(last.id)}>{last.name}</a>
        </p>
      )}
      {open.length > 0 && (
        <>
          <p className={page.muted}>Quests in progress, newest first:</p>
          <ul className={`${page.plainList} ${styles.quests}`}>
            {open.slice(0, QUESTS_SHOWN).map((q) => (
              <li key={q.id}>
                <QuestLink id={q.id} />
              </li>
            ))}
          </ul>
          {open.length > QUESTS_SHOWN && (
            <p className={page.faint}>
              And {open.length - QUESTS_SHOWN} more, marked in the list on the left.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function LoadSave() {
  return (
    <section className={page.section}>
      <h2 className={page.sectionTitle}>Load a save to see your path</h2>
      <p className={page.muted}>
        Use “Load save” at the top and pick a <code>.zks</code> file. It's read in your browser,
        never uploaded and never changed.
      </p>
      <p className={page.muted}>
        In Edge or Chrome, “Watch save folder” follows the game's save folder instead and loads each
        new save as you play.
      </p>
      <details>
        <summary>Where the game keeps saves</summary>
        <p className={`${page.callout} ${page.path}`}>{SAVE_FOLDER}</p>
      </details>
      <p className={page.faint}>
        Until a save is loaded, every quest and line counts as unseen and stays blurred. “Show
        unseen” at the top lifts the blur.
      </p>
    </section>
  );
}

interface Chapter {
  name: string;
  href: string;
  about: string;
  /** The player's own number with a save, the game's total without. */
  figure?: string;
}

function chapters(atlas: Atlas, save: SaveState | null): Chapter[] {
  const counters = Object.keys(atlas.flags);
  // The save also sets flags no conversation mentions; only the listed ones count.
  const set = counters.filter((id) => save?.flags.has(id)).length;
  const earned = atlas.achievements.filter((a) => save?.achievements.get(a.id)?.unlocked).length;
  return [
    {
      name: "Journal",
      href: href.journal(),
      about:
        "Your playthrough in the order it happened: every conversation, the choice you made and each quest step, stamped with game time.",
      figure: save ? `${save.dialogs.size} conversations` : "needs a save",
    },
    ...(REMEMBRANCER
      ? [
          {
            name: "Remembrancer",
            href: href.remembrancer(),
            about:
              "Your journal written up chapter by chapter as a recap, a captain's log or a short story, by a language model with your own API key.",
            figure: save ? undefined : "needs a save",
          },
        ]
      : []),
    {
      name: "Companions & counters",
      href: href.flags(),
      about:
        "The hidden scores the game keeps instead of an approval meter: romance, loyalty and story counters, with the values it tests them for.",
      figure: save ? `${set} of ${counters.length} set` : `${counters.length} counters`,
    },
    {
      name: "Achievements",
      href: href.achievements(),
      about: "Every Steam achievement with the conversations that unlock, advance or affect it.",
      figure: save
        ? `${earned} of ${atlas.achievements.length} earned`
        : `${atlas.achievements.length} achievements`,
    },
  ];
}

export function HomeView() {
  const atlas = useAtlas();
  const { save } = useSave();
  // The hosted site builds from the modding template alone, which doesn't say its version.
  const version = atlas.gameVersion === "unknown" ? "" : ` ${atlas.gameVersion}`;

  return (
    <Page
      heading="The Dynasty's Ledger"
      intro={
        <p className={page.lede}>
          Every quest and conversation in Rogue Trader{version}, read from your own game files, with
          the choices that shift your conviction, sway companions or change how a quest ends.
        </p>
      }
      aside={save ? <Progress atlas={atlas} save={save} /> : <LoadSave />}
    >
      <TreeSpecimen />
      <p className={`${page.muted} ${styles.start}`}>
        Pick a quest or conversation from the list on the left to begin: {atlas.quests.length}{" "}
        quests and {Object.keys(atlas.dialogs).length} conversations are in it.
      </p>

      <section className={page.section}>
        <h2 className={page.sectionTitle}>Also in the atlas</h2>
        <ul className={styles.chapters}>
          {chapters(atlas, save).map((c) => (
            <li key={c.name}>
              <a href={c.href}>{c.name}</a>
              {c.figure && <span className={styles.figure}>{c.figure}</span>}
              <p>{c.about}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className={`${page.faint} ${styles.built}`}>
        Data built {new Date(atlas.builtAt).toLocaleString()} from your game files.
      </p>
      {BuiltFromNote && (
        <Suspense fallback={null}>
          <BuiltFromNote />
        </Suspense>
      )}
      <p className={page.faint}>{UNOFFICIAL}</p>
    </Page>
  );
}
