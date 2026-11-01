import { Fragment, type ReactNode } from "react";
import { useFillText } from "../save/saveStore.ts";
import styles from "./GameText.module.css";
import { GlossaryTerm } from "./Glossary.tsx";

const NARRATION = /(\{n\}[\s\S]*?\{\/n\})/;
const LINK = /\{([gd])\|([^}]+)\}([\s\S]*?)\{\/\1\}/g;

/**
 * Renders localized game text. `{n}…{/n}` marks narration (italic in-game); `{name}` and
 * `{mf|his|her}` are filled in from the loaded save. Encyclopedia links open the game's
 * explanation of the term, unless `links` is off: a button can't sit inside another link.
 */
export function GameText({ text, links = true }: { text: string; links?: boolean }) {
  const fill = useFillText();

  const withLinks = (s: string): ReactNode[] => {
    const nodes: ReactNode[] = [];
    let last = 0;
    for (const m of s.matchAll(LINK)) {
      nodes.push(fill(s.slice(last, m.index)));
      const label = fill(m[3]);
      nodes.push(
        links ? (
          <GlossaryTerm key={m.index} id={m[2]} decision={m[1] === "d"}>
            {label}
          </GlossaryTerm>
        ) : (
          label
        ),
      );
      last = m.index + m[0].length;
    }
    nodes.push(fill(s.slice(last)));
    return nodes;
  };

  if (!text) return <span className={styles.empty}>(no text)</span>;
  return text.split(NARRATION).map((part, i) =>
    part.startsWith("{n}") ? (
      <em key={i} className={styles.narration}>
        {withLinks(part.slice(3, -4))}
      </em>
    ) : (
      <Fragment key={i}>{withLinks(part)}</Fragment>
    ),
  );
}
