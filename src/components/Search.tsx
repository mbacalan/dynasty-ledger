import { type KeyboardEvent, Suspense, useEffect, useRef, useState } from "react";
import { useAtlas } from "../data/atlas.ts";
import { href } from "../routing.ts";
import { useFillText, useSave } from "../save/saveStore.ts";
import { searchLines, setSeenLines, warmSearch } from "../search/client.ts";
import type { SearchHit, SearchResult } from "../search/engine.ts";
import { terms } from "../search/fold.ts";
import { snippet } from "../search/snippet.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { readStored, writeStored } from "../storage.ts";
import { Speaker, Tag } from "./Annotations.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import page from "./Page.module.css";
import styles from "./Search.module.css";

/** How many results are drawn at first, and how many more each "Show more" adds. */
const PAGE = 50;
const MET_ONLY_KEY = "rt-atlas:search-met";

interface Found {
  query: string;
  limit: number;
  metOnly: boolean;
  result: SearchResult;
}

const typingElsewhere = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

function hitHref(hit: SearchHit): string {
  switch (hit.kind) {
    case "quest":
      return href.quest(hit.quest);
    case "objective":
      return href.quest(hit.quest, hit.objective);
    default:
      return href.dialog(hit.dialog, hit.node);
  }
}

/** What a result is: who says a line, or that it's an option, a quest or one of its steps. */
function Kind({ hit }: { hit: SearchHit }) {
  if (hit.kind === "line") {
    return <Speaker unknown={!hit.speaker}>{hit.speaker || "Speaker"}</Speaker>;
  }
  const label = { option: "Option", quest: "Quest", objective: "Quest step" }[hit.kind];
  return (
    <span className={styles.kind}>
      <Tag tone={hit.kind === "option" ? undefined : "check"}>{label}</Tag>
    </span>
  );
}

/** Where a result is found: its conversation, its quest, or for a quest its journal group. */
function Where({ hit }: { hit: SearchHit }) {
  const atlas = useAtlas();
  const { save } = useSave();
  if (hit.kind === "line" || hit.kind === "option") {
    return (
      <Spoiler seen={!!save?.dialogs.has(hit.dialog)}>
        {atlas.dialogs[hit.dialog]?.name ?? "A conversation"}
      </Spoiler>
    );
  }
  const quest = atlas.questById.get(hit.quest);
  if (hit.kind === "quest") return atlas.groups.find((g) => g.id === quest?.group)?.name ?? "Quest";
  return <Spoiler seen={!!save?.quests.has(hit.quest)}>{quest?.title ?? "A quest"}</Spoiler>;
}

function Hit({ hit, words, active }: { hit: SearchHit; words: string[]; active: boolean }) {
  const fill = useFillText();
  return (
    <li className={styles.result} data-active={active || undefined}>
      <a href={hitHref(hit)}>
        <span className={styles.line}>
          <Kind hit={hit} />
          <Spoiler seen={hit.seen}>
            {snippet(fill(hit.text), words).map((piece, i) =>
              piece.match ? <mark key={i}>{piece.text}</mark> : piece.text,
            )}
          </Spoiler>
        </span>
        <span className={styles.where}>
          <Where hit={hit} />
        </span>
      </a>
    </li>
  );
}

function Results({ found, active, onMore }: { found: Found; active: number; onMore: () => void }) {
  const { save } = useSave();
  const { total, seenTotal, hits } = found.result;
  const words = terms(found.query);
  if (!total) {
    return (
      <p className={styles.note}>
        Nothing {found.metOnly ? "you've met " : ""}has “{found.query.trim()}”.
      </p>
    );
  }
  return (
    <>
      <p className={styles.note} aria-live="polite">
        {total.toLocaleString()} {total === 1 ? "result" : "results"}
        {found.metOnly
          ? " in what you've met"
          : save && seenTotal > 0 && seenTotal < total
            ? `. The ${seenTotal.toLocaleString()} you've met come first.`
            : ""}
      </p>
      <ol className={styles.results}>
        {hits.map((hit, i) => (
          // A quest's title and description are two results with one address.
          <Hit key={`${hitHref(hit)} ${i}`} hit={hit} words={words} active={i === active} />
        ))}
      </ol>
      {hits.length < total && (
        <button type="button" className={page.button} onClick={onMore}>
          Show more
        </button>
      )}
    </>
  );
}

/**
 * Search over every line of dialogue and every quest: a header button (also "/" or Ctrl+K)
 * opening a dialog whose results follow the typing. The search itself runs in a worker
 * (`search/`); each keystroke asks again and only the latest answer is shown.
 */
export function Search() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const latest = useRef(0);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [metOnly, setMetOnly] = useState(
    () => readStored(MET_ONLY_KEY, (raw) => raw === "on") ?? false,
  );
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const { save } = useSave();
  // Without a save nothing is met, and the filter would only ever empty the list.
  const filtering = metOnly && !!save;

  useEffect(() => {
    setSeenLines(
      save ? [...save.cues, ...save.answers, ...save.quests.keys(), ...save.objectives.keys()] : [],
    );
  }, [save]);

  const show = () => {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    input.current?.select();
    setOpen(true);
    // Fetch the text while the first word is being typed.
    warmSearch().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  const close = () => dialog.current?.close();

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const shortcut =
        (e.key === "/" && !typingElsewhere(e.target)) ||
        (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey));
      if (!shortcut || e.altKey) return;
      e.preventDefault();
      show();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = (text: string, limit: number, met: boolean) => {
    const request = ++latest.current;
    searchLines(text, limit, met).then(
      (result) => {
        if (request !== latest.current) return;
        setFound({ query: text, limit, metOnly: met, result });
        setError(null);
      },
      (e: unknown) => {
        if (request === latest.current) setError(e instanceof Error ? e.message : String(e));
      },
    );
  };

  const restart = (text: string, met: boolean) => {
    setActive(0);
    if (body.current) body.current.scrollTop = 0;
    run(text, PAGE, met);
  };

  const move = (to: number) => {
    setActive(to);
    body.current?.querySelectorAll("li")[to]?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const hits = found?.result.hits ?? [];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (hits.length) {
        move((active + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
      }
    } else if (e.key === "Enter" && hits[active]) {
      e.preventDefault();
      window.location.hash = hitHref(hits[active]);
      close();
    }
  };

  const tooShort = query.trim().length < 2;
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        title="Search dialogue and quests (/)"
        onClick={show}
        // Reaching for the button is notice enough to start fetching the text.
        onPointerEnter={() => void warmSearch().catch(() => {})}
      >
        Search <kbd className={styles.key}>/</kbd>
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label="Search dialogue and quests"
        onClose={() => setOpen(false)}
        // The dialog itself is only hit outside its panel: on the backdrop.
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className={styles.panel}>
          <div className={styles.field}>
            <input
              ref={input}
              type="search"
              className={styles.input}
              placeholder="Search dialogue and quests"
              aria-label="Search dialogue and quests"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                restart(e.target.value, filtering);
              }}
              onKeyDown={onKeyDown}
            />
            <button type="button" className={page.button} onClick={close}>
              Close
            </button>
          </div>
          {save && (
            <label className={`${page.filter} ${styles.filter}`}>
              <input
                type="checkbox"
                checked={metOnly}
                onChange={(e) => {
                  setMetOnly(e.target.checked);
                  writeStored(MET_ONLY_KEY, e.target.checked ? "on" : "off");
                  restart(query, e.target.checked);
                  input.current?.focus();
                }}
              />
              Only what I've met
            </label>
          )}
          {/* A click on a result follows its link; the dialog only has to get out of the way. */}
          <div
            ref={body}
            className={styles.body}
            onClick={(e) => {
              if (e.target instanceof Element && e.target.closest("a") && !e.defaultPrevented) {
                close();
              }
            }}
          >
            {error ? (
              <p className={page.callout} data-tone="error" role="alert">
                The text could not be loaded: {error}
              </p>
            ) : tooShort || !found ? (
              <p className={styles.note}>
                {tooShort
                  ? 'Type two letters or more. A result must hold every word you type, in any order; put a phrase in "quotes" to keep it together.'
                  : "Reading the text…"}
              </p>
            ) : (
              open && (
                <ErrorBoundary
                  fallback={(e) => <p className={styles.note}>Search failed: {e.message}</p>}
                >
                  <Suspense fallback={null}>
                    <Results
                      found={found}
                      active={active}
                      onMore={() => run(found.query, found.limit + PAGE * 2, found.metOnly)}
                    />
                  </Suspense>
                </ErrorBoundary>
              )
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
