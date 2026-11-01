import { useId } from "react";
import { glideTo } from "../scroll.ts";
import styles from "./JumpNav.module.css";
import page from "./Page.module.css";

export interface JumpTarget {
  /** The element id of the section to scroll to. */
  id: string;
  label: string;
}

/**
 * A titled list of jumps to sections of the page, for its side column. Routes live in the hash,
 * so the links scroll instead of using #anchors.
 */
export function JumpNav({ title, targets }: { title: string; targets: JumpTarget[] }) {
  const titleId = useId();
  const jump = (id: string) => {
    const section = document.getElementById(id);
    if (section) glideTo(section);
  };
  return (
    <nav className={page.section} aria-labelledby={titleId}>
      <h2 id={titleId} className={page.sectionTitle}>
        {title}
      </h2>
      <div className={styles.targets}>
        {targets.map((t) => (
          <button key={t.id} type="button" className={page.button} onClick={() => jump(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
