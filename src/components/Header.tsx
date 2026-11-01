import { startTransition, useActionState } from "react";
import { href } from "../routing.ts";
import { parseSaveFile } from "../save/parseSave.ts";
import { useSave } from "../save/saveStore.ts";
import { useSpoilers } from "../spoilers/spoilerStore.ts";
import styles from "./Header.module.css";
import { Legend } from "./Legend.tsx";

function formatPlaytime(t: string): string {
  const m = /^(?:(\d+)\.)?(\d+):(\d+)/.exec(t);
  if (!m) return t;
  const hours = Number(m[1] ?? 0) * 24 + Number(m[2]);
  return `${hours} h ${Number(m[3])} min played`;
}

function SaveControls() {
  const { save, setSave } = useSave();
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
          <strong>{save.character}</strong>
          <span>{formatPlaytime(save.playtime)}</span>
        </p>
      )}
      <label className={styles.button} data-busy={pending || undefined}>
        {pending ? "Reading save…" : save ? "Load another save" : "Load save"}
        <input
          type="file"
          accept=".zks"
          hidden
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
        <button type="button" className={styles.quiet} onClick={() => setSave(null)}>
          Forget save
        </button>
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

export function Header() {
  return (
    <header className={styles.header}>
      <a href={href.home()} className={styles.brand}>
        Rogue Trader Atlas
      </a>
      <nav className={styles.nav} aria-label="Sections">
        <a href={href.home()}>Overview</a>
        <a href={href.journal()}>Journal</a>
        <a href={href.flags()}>Companions &amp; counters</a>
        <a href={href.achievements()}>Achievements</a>
      </nav>
      <SaveControls />
      <SpoilerToggle />
      <Legend />
    </header>
  );
}
