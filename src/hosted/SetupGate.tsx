import { type ReactNode, useEffect, useState } from "react";
import { UNOFFICIAL } from "../about.ts";
import page from "../components/Page.module.css";
import styles from "./SetupGate.module.css";
import { current, storedStamp } from "./dataStore.ts";
import { checkTemplate, type ExtractProgress, extractAtlas, TEMPLATE } from "./extract.ts";
import { askRebuild, rebuildAsked } from "./rebuild.ts";

type Gate =
  | { step: "checking" }
  /** `kept`: an atlas this version can read is stored, so the player may keep it instead. */
  | { step: "choose"; why: "first" | "outdated" | "asked"; kept: boolean; problem?: string }
  | { step: "extracting"; progress: ExtractProgress }
  | { step: "ready" };

function describe(progress: ExtractProgress): string {
  switch (progress.phase) {
    case "reading":
      return `Reading the game's blueprints… ${progress.blueprints.toLocaleString()} so far`;
    case "building":
      return "Building the atlas…";
    case "saving":
      return "Putting it away…";
  }
}

const LEDE = {
  first:
    "The atlas is built from your own copy of Warhammer 40,000: Rogue Trader. Choose the game's modding template, which ships with the game:",
  outdated:
    "The atlas has changed since yours was built, so it needs building again. Choose the game's modding template:",
  asked:
    "To build the atlas again, for instance after a game patch, choose the game's modding template:",
};

/**
 * The hosted site's first screen: the player chooses the game's modding template once, and the
 * atlas is built from it in their browser. Everything else waits here.
 *
 * A plain file input rather than a folder picker: Chromium refuses folders under Program Files,
 * where Steam installs by default, and other browsers have no folder picker at all.
 */
export function SetupGate({ children }: { children: ReactNode }) {
  const [gate, setGate] = useState<Gate>({ step: "checking" });

  useEffect(() => {
    let stale = false;
    void storedStamp().then((stamp) => {
      if (stale) return;
      const kept = current(stamp);
      if (kept && !rebuildAsked()) setGate({ step: "ready" });
      else setGate({ step: "choose", kept, why: kept ? "asked" : stamp ? "outdated" : "first" });
    });
    return () => {
      stale = true;
    };
  }, []);

  if (gate.step === "ready") return children;

  const build = async (file: File, from: Extract<Gate, { step: "choose" }>) => {
    try {
      const problem = await checkTemplate(file);
      if (problem) {
        setGate({ ...from, problem });
        return;
      }
      setGate({ step: "extracting", progress: { phase: "reading", fraction: 0, blueprints: 0 } });
      await extractAtlas(file, (progress) => setGate({ step: "extracting", progress }));
      askRebuild(false);
      setGate({ step: "ready" });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setGate({ ...from, problem: `The atlas couldn't be built from ${file.name}: ${message}` });
    }
  };

  const keep = () => {
    askRebuild(false);
    setGate({ step: "ready" });
  };

  return (
    <main className={styles.gate}>
      <h1 className={styles.brand}>Rogue Trader Atlas</h1>
      {gate.step === "checking" && <p className={styles.muted}>Opening the atlas…</p>}

      {gate.step === "choose" && (
        <>
          <p className={styles.lede}>{LEDE[gate.why]}</p>
          <p className={`${page.callout} ${page.path}`}>{TEMPLATE}</p>
          <p className={styles.muted}>
            It's in the folder the game is installed in. The file is read in your browser, which
            takes about a minute, and what's built from it stays on this computer. Nothing is
            uploaded, and a web page can't change the file.
          </p>
          {gate.problem && (
            <p role="alert" className={page.callout} data-tone="error">
              {gate.problem}
            </p>
          )}
          <div className={styles.actions}>
            <label className={page.primary}>
              Choose the game file
              <input
                type="file"
                accept=".tar"
                className={page.fileInput}
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  // Reset so choosing the same file again after a problem still fires a change.
                  e.currentTarget.value = "";
                  if (file) void build(file, gate);
                }}
              />
            </label>
            {gate.kept && (
              <button type="button" className={page.button} onClick={keep}>
                Keep the current atlas
              </button>
            )}
          </div>
          <p className={page.faint}>{UNOFFICIAL}</p>
        </>
      )}

      {gate.step === "extracting" && (
        <>
          <p className={styles.lede}>
            Building the atlas from your game file. Keep this tab open; it takes about a minute.
          </p>
          <progress
            className={styles.progress}
            value={gate.progress.phase === "reading" ? gate.progress.fraction : undefined}
            aria-label="Building the atlas"
          />
          <p className={styles.muted} aria-live="polite">
            {describe(gate.progress)}
          </p>
        </>
      )}
    </main>
  );
}
