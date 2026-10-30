import { type ReactNode, useState } from "react";
import styles from "./Spoiler.module.css";
import { useSpoilers } from "./spoilerStore.ts";

interface SpoilerProps {
  seen: boolean;
  children: ReactNode;
}

/** Blurs content the loaded save hasn't encountered yet, until clicked. */
export function Spoiler({ seen, children }: SpoilerProps) {
  const { mode } = useSpoilers();
  const [revealed, setRevealed] = useState(false);
  if (seen || revealed || mode === "show") return children;

  const reveal = () => setRevealed(true);
  return (
    <span
      className={styles.hidden}
      role="button"
      tabIndex={0}
      aria-label="Spoiler, not seen in your save yet. Press to reveal."
      title="Not seen in your save yet. Click to reveal."
      onClick={(e) => {
        // Hidden content often sits inside links; revealing must not also navigate.
        e.preventDefault();
        e.stopPropagation();
        reveal();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          reveal();
        }
      }}
    >
      <span inert>{children}</span>
    </span>
  );
}
