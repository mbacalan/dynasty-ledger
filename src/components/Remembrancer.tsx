import { createContext, use, useMemo, useState } from "react";
import { useAtlas } from "../data/atlas.ts";
import { downloadText } from "../download.ts";
import { chapterDigests, characterSheet } from "../journal/digest.ts";
import type { Who } from "../journal/markdown.ts";
import { usePlaythrough } from "../journal/usePlaythrough.ts";
import { estimateTokens, formatTokens, modelById } from "../remembrancer/models.ts";
import {
  freshness,
  type Part,
  partsOf,
  type Piece,
  pieceKey,
  type Pieces,
  recapsNeeded,
  type Target,
} from "../remembrancer/plan.ts";
import { type Mode, MODES } from "../remembrancer/prompts.ts";
import { type Settings, useSettings } from "../remembrancer/settings.ts";
import { removePiece, stopWriting, usePieces, useRun, writePiece } from "../remembrancer/store.ts";
import type { SaveState } from "../save/parseSave.ts";
import { useSave } from "../save/saveStore.ts";
import { slug } from "../shared/text.ts";
import { Tag } from "./Annotations.tsx";
import { JumpNav } from "./JumpNav.tsx";
import { Page } from "./Page.tsx";
import page from "./Page.module.css";
import { Prose } from "./Prose.tsx";
import { RemembrancerSettings } from "./RemembrancerSettings.tsx";
import styles from "./Remembrancer.module.css";

interface Writing {
  campaign: string;
  sheet: string;
  parts: Part[];
  pieces: Pieces;
  settings: Settings;
  tweak: string;
}

const WritingContext = createContext<Writing | null>(null);

function useWriting(): Writing {
  const writing = use(WritingContext);
  if (!writing) throw new Error("Remembrancer components must render inside <WritingContext>");
  return writing;
}

const PART_MODES = ["recap", "log", "story"] as const satisfies ReadonlyArray<Mode>;

const targetLabel = (parts: Part[], target: Target) =>
  target.mode === "overview"
    ? "Overview of the journal"
    : `${MODES[target.mode].label} of ${parts[target.part].label}`;

function WriteButton({ target }: { target: Target }) {
  const { campaign, sheet, parts, pieces, settings, tweak } = useWriting();
  const { running } = useRun();
  const state = freshness(sheet, parts, target, pieces);
  const recaps = recapsNeeded(sheet, parts, target, pieces).length;
  const mode = MODES[target.mode];
  const verb = state === "missing" ? mode.label : state === "stale" ? "Update" : "Rewrite";
  const first =
    recaps > 0
      ? ` Writes ${recaps} missing or out-of-date ${recaps === 1 ? "recap" : "recaps"} first.`
      : "";
  return (
    <button
      type="button"
      className={page.button}
      data-state={state}
      disabled={!settings.apiKey || !!running}
      title={`${mode.description}.${first}`}
      onClick={() =>
        void writePiece({
          campaign,
          sheet,
          parts,
          target,
          label: targetLabel(parts, target),
          tweak,
          settings,
        })
      }
    >
      {state === "missing" ? verb : `${verb} ${mode.label.toLowerCase()}`}
    </button>
  );
}

function PieceView({ target }: { target: Target }) {
  const { campaign, sheet, parts, pieces } = useWriting();
  const { running, error } = useRun();
  const key = pieceKey(parts, target);
  const piece: Piece | undefined = pieces[key];
  const title = MODES[target.mode].label;

  if (running?.key === key) {
    return (
      <div className={styles.piece} aria-live="polite" aria-busy="true">
        <p className={styles.running}>
          Writing {running.label.charAt(0).toLowerCase() + running.label.slice(1)}
          {running.steps > 1 && ` (${running.step} of ${running.steps})`}…{" "}
          <button type="button" className={page.button} onClick={stopWriting}>
            Stop
          </button>
        </p>
        <Prose text={running.text} />
      </div>
    );
  }
  const failed = error?.key === key && (
    <p role="alert" className={`${page.callout} ${styles.error}`} data-tone="error">
      {error.message}
    </p>
  );
  if (!piece) return failed || null;

  const stale = freshness(sheet, parts, target, pieces) === "stale";
  const fileName = `${targetLabel(parts, target)}.md`;
  return (
    <details className={styles.piece} open={target.mode === "overview" || undefined}>
      <summary>
        {title}
        <span className={styles.meta}>
          {modelById(piece.model).label}, {new Date(piece.at).toLocaleDateString()},{" "}
          {formatTokens(piece.usage.input)} tokens in, {formatTokens(piece.usage.output)} out
        </span>
        {stale && (
          <Tag tone="unmet" title="The journal has moved on since this was written.">
            Out of date
          </Tag>
        )}
        {piece.finish === "length" && (
          <Tag tone="unmet" title="It reached the length limit before finishing.">
            Cut short
          </Tag>
        )}
      </summary>
      {failed}
      {piece.tweak && <p className={page.faint}>Asked for: {piece.tweak}</p>}
      <Prose text={piece.text} />
      <p className={styles.actions}>
        <button
          type="button"
          className={page.button}
          onClick={() => void navigator.clipboard.writeText(piece.text)}
        >
          Copy
        </button>
        <button
          type="button"
          className={page.button}
          onClick={() => downloadText(fileName, piece.text)}
        >
          Download
        </button>
        <button type="button" className={page.button} onClick={() => removePiece(campaign, key)}>
          Delete
        </button>
      </p>
    </details>
  );
}

function PartPieces({ part }: { part: number }) {
  const { parts } = useWriting();
  const multi = parts.filter((p) => p.chapter === parts[part].chapter).length > 1;
  return (
    <div className={styles.part}>
      {multi && <h3 className={`${page.subTitle} ${styles.partTitle}`}>{parts[part].label}</h3>}
      <div className={styles.buttons}>
        {PART_MODES.map((mode) => (
          <WriteButton key={mode} target={{ part, mode }} />
        ))}
      </div>
      {PART_MODES.map((mode) => (
        <PieceView key={mode} target={{ part, mode }} />
      ))}
    </div>
  );
}

function allPieces(who: Who, parts: Part[], pieces: Pieces): string {
  const overview = pieces[pieceKey(parts, { mode: "overview" })];
  return [
    `# ${who.name}: the Remembrancer's pages`,
    ...(overview ? [`## Overview\n\n${overview.text}`] : []),
    ...parts.flatMap((part, i) => {
      const written = PART_MODES.flatMap((mode) => {
        const piece = pieces[pieceKey(parts, { part: i, mode })];
        return piece ? [`### ${MODES[mode].label}\n\n${piece.text}`] : [];
      });
      return written.length ? [`## ${part.label}`, ...written] : [];
    }),
  ].join("\n\n");
}

function RemembrancerPage({ save }: { save: SaveState }) {
  const atlas = useAtlas();
  const { journal, intro } = usePlaythrough(save);
  const settings = useSettings();
  const campaign = save.gameId ?? save.character;
  const pieces = usePieces(campaign);
  const [tweak, setTweak] = useState("");
  const who: Who = useMemo(
    () => ({ name: save.character, gender: save.gender }),
    [save.character, save.gender],
  );
  const sheet = characterSheet(who, intro, journal);
  const parts = useMemo(
    () => partsOf(chapterDigests(journal, atlas, who, settings.detail)),
    [journal, atlas, who, settings.detail],
  );
  const size = parts.reduce((sum, p) => sum + estimateTokens(p.digest), 0);
  const chapters = [...new Set(parts.map((p) => p.chapter))];
  const anyWritten = Object.keys(pieces).length > 0;

  return (
    <WritingContext value={{ campaign, sheet, parts, pieces, settings, tweak }}>
      <Page
        title="Remembrancer"
        intro={
          <>
            <p className={page.lede}>
              {save.character}'s journal, written up chapter by chapter: recaps, the Rogue Trader's
              own log, or a short story.
            </p>
            <p className={page.faint}>
              It uses a language model with your own Anthropic API key. The journal of this save
              (about {Math.round(size / 1000)}k tokens at this detail) goes to Anthropic when you
              ask for a piece, and nowhere else. Nothing is sent until you press a button, and
              everything written is kept in this browser.
            </p>
            <p className={`${page.callout} ${styles.caution}`}>
              Anthropic bills each piece to your own account. The Remembrancer keeps its requests
              small, but what a piece costs is up to Anthropic, and this app can't promise it or be
              responsible for it. A spend limit on your Anthropic workspace keeps charges in check.
            </p>
          </>
        }
        aside={
          <>
            <div className={styles.controls}>
              <RemembrancerSettings />
              {anyWritten && (
                <button
                  type="button"
                  className={page.button}
                  onClick={() =>
                    downloadText(`${who.name} remembrancer.md`, allPieces(who, parts, pieces))
                  }
                >
                  Download everything
                </button>
              )}
            </div>
            <p className={page.faint}>
              {modelById(settings.model).label},{" "}
              {settings.detail === "key" ? "key choices" : "every choice"}.
            </p>
            {!settings.apiKey && (
              <p className={`${page.callout} ${styles.notice}`}>
                Add your Anthropic API key in the settings to begin.
              </p>
            )}
            <label className={styles.tweak}>
              <span className={page.faint}>
                Anything to add for the next piece? For example "tell it as Abelard's memoir".
              </span>
              <input value={tweak} onChange={(e) => setTweak(e.target.value)} maxLength={300} />
            </label>
            <p className={page.faint}>
              Logs and stories read the recaps of earlier chapters, so missing recaps are written
              first.
            </p>
            {chapters.length > 1 && (
              <JumpNav
                title="Chapters"
                targets={chapters.map((c) => ({ id: slug("chapter", c), label: c }))}
              />
            )}
          </>
        }
      >
        <section className={page.section}>
          <h2 className={page.sectionTitle}>The journal so far</h2>
          <div className={styles.buttons}>
            <WriteButton target={{ mode: "overview" }} />
          </div>
          <PieceView target={{ mode: "overview" }} />
        </section>

        {chapters.map((chapter) => (
          <section key={chapter} id={slug("chapter", chapter)} className={page.section}>
            <h2 className={page.sectionTitle}>
              {chapter}
              {parts.some((p) => p.chapter === chapter && p.current) && (
                <>
                  {" "}
                  <Tag title="You're still in this chapter; its pieces go out of date as you play.">
                    In progress
                  </Tag>
                </>
              )}
            </h2>
            {parts.flatMap((p, i) =>
              p.chapter === chapter ? [<PartPieces key={p.key} part={i} />] : [],
            )}
          </section>
        ))}
      </Page>
    </WritingContext>
  );
}

/** The journal written up by a language model, with the player's own API key. */
export function RemembrancerView() {
  const { save } = useSave();
  if (!save?.journal.length) {
    return (
      <Page
        title="Remembrancer"
        intro={
          <p className={page.lede}>
            {save
              ? "This save carries no event history to write up. Load it again, or another save."
              : "Load a save, and the Remembrancer writes up its journal chapter by chapter: recaps, the Rogue Trader's own log, or a short story, with your own Anthropic API key."}
          </p>
        }
      />
    );
  }
  return <RemembrancerPage save={save} />;
}
