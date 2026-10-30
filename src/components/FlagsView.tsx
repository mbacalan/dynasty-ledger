import { useEffect } from "react";
import { useAtlas } from "../data/atlas.ts";
import { useSave } from "../save/saveStore.ts";
import type { FlagEntry } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import styles from "./Views.module.css";

function FlagTable({ flags, focus }: { flags: FlagEntry[]; focus?: string }) {
  const { save } = useSave();
  return (
    <table className={styles.flagTable}>
      <tbody>
        {flags.map((f) => {
          const value = save?.flags.get(f.id);
          return (
            <tr key={f.id} id={`flag-${f.id}`} data-focus={focus === f.id || undefined}>
              <th scope="row">
                <Spoiler seen={value !== undefined}>{f.name}</Spoiler>
              </th>
              <td>{value ?? (save ? "not set" : "")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function FlagsView({ focus }: { focus?: string }) {
  const atlas = useAtlas();
  const { save } = useSave();

  useEffect(() => {
    if (focus) document.getElementById(`flag-${focus}`)?.scrollIntoView({ block: "center" });
  }, [focus]);

  const flags = Object.values(atlas.flags).sort((a, b) => a.name.localeCompare(b.name));
  const companions = [...new Set(flags.flatMap((f) => f.companion ?? []))].sort();
  const others = flags.filter((f) => !f.companion);
  const focusIsOther = others.some((f) => f.id === focus);

  return (
    <article className={styles.article}>
      <title>Companions &amp; counters – Rogue Trader Atlas</title>
      <header className={styles.header}>
        <h1 className={styles.title}>Companions &amp; counters</h1>
        <p className={styles.lede}>
          Rogue Trader has no approval meter. Companion relationships, romances and many story
          outcomes are tracked by hidden counters that conversations raise, lower or set. The
          companion grouping is guessed from each counter's name.
        </p>
        {!save && <p className={styles.muted}>Load a save to see the current values.</p>}
      </header>

      {companions.map((name) => (
        <section key={name} className={styles.section}>
          <h2 className={styles.sectionTitle}>{name}</h2>
          <FlagTable flags={flags.filter((f) => f.companion === name)} focus={focus} />
        </section>
      ))}

      <section className={styles.section}>
        <details open={focusIsOther || undefined}>
          <summary className={styles.sectionTitle}>Other story counters ({others.length})</summary>
          <FlagTable flags={others} focus={focus} />
        </details>
      </section>
    </article>
  );
}
