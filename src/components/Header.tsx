import { startTransition, useActionState, useLayoutEffect, useRef } from "react";
import { NAME } from "../about.ts";
import { REMEMBRANCER } from "../features.ts";
import { href, type Route, useNavigationPending, useRoute } from "../routing.ts";
import { isOutdated, parseSaveFile } from "../save/parseSave.ts";
import { useSaveFolder } from "../save/saveFolderStore.ts";
import { useSave } from "../save/saveStore.ts";
import { useSpoilers } from "../spoilers/spoilerStore.ts";
import styles from "./Header.module.css";
import { Legend } from "./Legend.tsx";
import page from "./Page.module.css";
import { Search } from "./Search.tsx";

function formatPlaytime(t: string): string {
  const m = /^(?:(\d+)\.)?(\d+):(\d+)/.exec(t);
  if (!m) return t;
  const hours = Number(m[1] ?? 0) * 24 + Number(m[2]);
  return `${hours} h ${Number(m[3])} min played`;
}

const time = (t: number) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Following the Saved Games folder: start, resume or stop, and how it's going. */
function FolderControls() {
  const { supported, state, watch, resume, switchToOther, stop } = useSaveFolder();
  if (!supported) return null;
  const problem =
    state.problem ??
    (state.kind === "watching" && state.empty
      ? `No saves in “${state.folder}”. Pick the game's Saved Games folder.`
      : undefined);
  const other = state.kind === "watching" ? state.other : undefined;
  return (
    <>
      {state.kind === "watching" && (
        <span
          className={styles.live}
          data-updating={state.updating || undefined}
          title={
            state.file && state.readAt
              ? `Following “${state.folder}”. Read ${state.file} at ${time(state.readAt)}.`
              : other
                ? `Following “${state.folder}”. Waiting for a save from this playthrough.`
                : `Following “${state.folder}”. Waiting for the newest save to settle.`
          }
        >
          {state.updating ? "Updating" : "Live"}
        </span>
      )}
      {state.kind === "off" && (
        <button
          type="button"
          className={styles.quiet}
          title="Pick the game's Saved Games folder to load each new save as you play. The atlas only ever reads it."
          onClick={() => void watch()}
        >
          Watch save folder
        </button>
      )}
      {state.kind === "paused" && (
        <button type="button" className={styles.quiet} onClick={() => void resume()}>
          Resume watching
        </button>
      )}
      {state.kind !== "off" && (
        <button type="button" className={styles.quiet} onClick={stop}>
          Stop watching
        </button>
      )}
      {other && (
        <p className={styles.notice} role="status">
          The newest save, “{other.saveName}” ({other.character}, {formatPlaytime(other.playtime)}),
          is from another playthrough, so it wasn't loaded.{" "}
          <button type="button" className={page.button} onClick={switchToOther}>
            Switch to it
          </button>
        </p>
      )}
      {problem && (
        <p className={styles.error} role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

function SaveControls() {
  const { save, setSave } = useSave();
  const folder = useSaveFolder();
  const [error, importSave, pending] = useActionState(
    async (_previous: string | null, file: File) => {
      try {
        setSave(await parseSaveFile(file));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    null,
  );

  return (
    <div className={styles.save}>
      {save && (
        <p
          className={styles.saveInfo}
          title={`${save.saveName} (${save.fileName}), saved ${new Date(save.savedAt).toLocaleString()}`}
        >
          {save.rank !== undefined && (
            <span className={styles.rank} title={`Rank ${save.rank}`}>
              {save.rank}
            </span>
          )}
          <span className={styles.nameplate}>
            <strong>{save.character}</strong>
            <span>{formatPlaytime(save.playtime)}</span>
          </span>
        </p>
      )}
      <label className={page.primary} data-busy={pending || undefined}>
        {pending ? "Reading save…" : save ? "Load another" : "Load save"}
        <input
          type="file"
          accept=".zks"
          className={page.fileInput}
          disabled={pending}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            // Reset so picking the same file again (after playing on) still fires a change.
            e.currentTarget.value = "";
            if (file) startTransition(() => importSave(file));
          }}
        />
      </label>
      {save && (
        <button
          type="button"
          className={styles.quiet}
          onClick={() => {
            setSave(null);
            // Otherwise the next save the game writes would load right back.
            if (folder.state.kind !== "off") folder.stop();
          }}
        >
          Forget save
        </button>
      )}
      <FolderControls />
      {save && isOutdated(save) && !pending && (
        <p className={styles.notice} role="status">
          The atlas reads more from a save than when “{save.fileName}” was loaded. Load it again to
          see whether you meet each condition.
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function SpoilerToggle() {
  const { mode, setMode } = useSpoilers();
  return (
    <label className={styles.toggle}>
      <input
        type="checkbox"
        checked={mode === "show"}
        onChange={(e) => setMode(e.target.checked ? "show" : "blur")}
      />
      Show unseen
    </label>
  );
}

const SECTIONS: Array<{ view: Route["view"]; href: string; label: string }> = [
  { view: "home", href: href.home(), label: "Overview" },
  { view: "journal", href: href.journal(), label: "Journal" },
  ...(REMEMBRANCER
    ? [{ view: "remembrancer" as const, href: href.remembrancer(), label: "Remembrancer" }]
    : []),
  // The page is "Companions & counters"; the plate names it by half, to keep the bar to one row.
  { view: "flags", href: href.flags(), label: "Companions" },
  { view: "achievements", href: href.achievements(), label: "Achievements" },
];

function Sections() {
  const { view } = useRoute();
  return (
    <nav className={styles.nav} aria-label="Sections">
      {SECTIONS.map((s) => (
        <a key={s.view} href={s.href} aria-current={s.view === view ? "page" : undefined}>
          {s.label}
        </a>
      ))}
    </nav>
  );
}

export function Header() {
  const pending = useNavigationPending();
  const { state } = useSaveFolder();
  const activity = pending
    ? "Opening the page"
    : state.kind === "watching" && state.updating
      ? "Loading the new save"
      : undefined;
  // The sidebar, side columns and scroll offsets sit below the header, which grows when its
  // controls wrap onto a second row. CSS can't read another element's height, so it's measured.
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = ref.current;
    const shell = header?.parentElement;
    if (!header || !shell) return;
    const observer = new ResizeObserver(() =>
      shell.style.setProperty("--header-height", `${header.offsetHeight}px`),
    );
    observer.observe(header);
    return () => {
      observer.disconnect();
      shell.style.removeProperty("--header-height");
    };
  }, []);
  return (
    <header ref={ref} className={styles.header}>
      <a href={href.home()} className={styles.brand}>
        {NAME}
      </a>
      <Sections />
      <Search />
      <div className={styles.tools}>
        <SaveControls />
        <SpoilerToggle />
        <Legend />
      </div>
      {activity && (
        <span className={styles.progress} role="progressbar" aria-label={activity}>
          <span className={styles.lines} />
        </span>
      )}
    </header>
  );
}
