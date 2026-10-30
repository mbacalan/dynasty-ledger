import { useCharacterName } from "../save/saveStore.ts";
import styles from "./GameText.module.css";

const NARRATION = /(\{n\}[\s\S]*?\{\/n\})/;

/**
 * Renders localized game text. `{n}…{/n}` marks narration (italic in-game);
 * `{name}` is the Rogue Trader's name, taken from the loaded save.
 */
export function GameText({ text }: { text: string }) {
  const name = useCharacterName();
  const fill = (s: string) =>
    s
      .replace(/\{name\}/g, name)
      .replace(/\{petname\}/g, "your pet")
      .replace(/\{\/?n\}/g, "");

  if (!text) return <span className={styles.empty}>(no text)</span>;
  return (
    <>
      {text.split(NARRATION).map((part, i) =>
        part.startsWith("{n}") ? (
          <em key={i} className={styles.narration}>
            {fill(part)}
          </em>
        ) : (
          fill(part)
        ),
      )}
    </>
  );
}
