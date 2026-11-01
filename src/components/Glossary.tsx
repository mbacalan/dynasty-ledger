import { type ReactNode, Suspense, useId } from "react";
import { useGlossaryEntry } from "../data/atlas.ts";
import { useFillText } from "../save/saveStore.ts";
import { stripLinks } from "../shared/text.ts";
import styles from "./Glossary.module.css";

function Entry({ id }: { id: string }) {
  const entry = useGlossaryEntry(id);
  const fill = useFillText();
  if (entry === null) {
    return (
      <span className={styles.text}>
        The encyclopedia could not be loaded. Reload the page to try again.
      </span>
    );
  }
  if (!entry) return null;
  // Terms inside an entry stay plain: the game nests them, but one popover at a time reads better.
  const plain = (s: string) => fill(stripLinks(s));
  return (
    <>
      <span className={styles.title}>{plain(entry.title)}</span>
      <span className={styles.text}>{plain(entry.text)}</span>
    </>
  );
}

/**
 * A term the game's encyclopedia explains, underlined as in the game. Clicking it opens the entry
 * in a popover beside it; Esc or a click elsewhere closes it. `decision` marks the game's
 * "decision consequences" links, which recall an earlier choice.
 */
export function GlossaryTerm({
  id,
  decision,
  children,
}: {
  id: string;
  decision: boolean;
  children: ReactNode;
}) {
  const popoverId = useId();
  return (
    <span className={styles.anchor}>
      <button
        type="button"
        className={styles.term}
        data-decision={decision || undefined}
        popoverTarget={popoverId}
      >
        {children}
      </button>
      <span id={popoverId} popover="auto" className={styles.popover}>
        <Suspense fallback={<span className={styles.text}>Consulting the archive…</span>}>
          <Entry id={id} />
        </Suspense>
      </span>
    </span>
  );
}
