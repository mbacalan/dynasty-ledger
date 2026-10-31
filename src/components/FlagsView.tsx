import { useEffect } from "react";
import { useAtlas } from "../data/atlas.ts";
import { useSave } from "../save/saveStore.ts";
import type { FlagEntry } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { href } from "../routing.ts";
import { AchievementName } from "./AchievementName.tsx";
import { ConversationLink, Joined } from "./Links.tsx";
import { perConversation } from "../data/links.ts";
import styles from "./Views.module.css";

function FlagRow({ flag, focused }: { flag: FlagEntry; focused: boolean }) {
  const { save } = useSave();
  const value = save?.flags.get(flag.id);
  const changed = perConversation(flag.changedIn);
  const checked = perConversation(flag.checkedIn);
  return (
    <li id={`flag-${flag.id}`} data-focus={focused || undefined}>
      <details open={focused || undefined}>
        <summary className={styles.flagSummary}>
          <Spoiler seen={value !== undefined}>{flag.name}</Spoiler>
          <span className={styles.flagValue}>{value ?? (save ? "not set" : "")}</span>
        </summary>
        <div className={styles.flagLinks}>
          {changed.length > 0 && (
            <p>
              Changed in <Joined items={changed} render={(l) => <ConversationLink link={l} />} />
            </p>
          )}
          {checked.length > 0 && (
            <p>
              Checked in <Joined items={checked} render={(l) => <ConversationLink link={l} />} />
            </p>
          )}
          {flag.achievements && (
            <p>
              Checked by{" "}
              <Joined
                items={flag.achievements}
                render={(id) => (
                  <a href={href.achievements(id)}>
                    <AchievementName id={id} />
                  </a>
                )}
              />
            </p>
          )}
          {!changed.length && !checked.length && !flag.achievements && (
            <p>Only story events change or check it.</p>
          )}
        </div>
      </details>
    </li>
  );
}

function FlagList({ flags, focus }: { flags: FlagEntry[]; focus?: string }) {
  return (
    <ul className={styles.flagList}>
      {flags.map((f) => (
        <FlagRow key={f.id} flag={f} focused={f.id === focus} />
      ))}
    </ul>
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
          companion grouping is guessed from each counter's name. Open a counter to see where it
          changes and where it's checked.
        </p>
        {!save && <p className={styles.muted}>Load a save to see the current values.</p>}
      </header>

      {companions.map((name) => (
        <section key={name} className={styles.section}>
          <h2 className={styles.sectionTitle}>{name}</h2>
          <FlagList flags={flags.filter((f) => f.companion === name)} focus={focus} />
        </section>
      ))}

      <section className={styles.section}>
        <details open={focusIsOther || undefined}>
          <summary className={styles.sectionTitle}>Other story counters ({others.length})</summary>
          <FlagList flags={others} focus={focus} />
        </details>
      </section>
    </article>
  );
}
