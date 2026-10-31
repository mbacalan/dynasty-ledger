import { useEffect } from "react";
import { useAtlas } from "../data/atlas.ts";
import { flagTestMet, flagTestText } from "../data/flags.ts";
import { perConversation } from "../data/links.ts";
import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import type { FlagEntry, FlagTest } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { AchievementName } from "./AchievementName.tsx";
import { ConversationLink, Joined } from "./Links.tsx";
import styles from "./Views.module.css";

/** Tests shown in a collapsed row; the rest are one click away. */
const SUMMARY_TESTS = 3;

function TestChip({ flag, test, link }: { flag: FlagEntry; test: FlagTest; link?: boolean }) {
  const { flags } = useAtlas();
  const { save } = useSave();
  const met = save ? flagTestMet(test, flag.id, save.flags) : undefined;
  const times = test.count === 1 ? "Tested this way once" : `Tested this way ${test.count} times`;
  const verdict =
    met === undefined ? "" : met ? ". Your save meets it." : ". Your save doesn't meet it.";
  return (
    <span className={styles.flagTest} data-met={met} title={times + verdict}>
      {test.kind !== "versus" ? (
        flagTestText(test)
      ) : (
        <>
          {test.op}{" "}
          {link ? (
            <a href={href.flags(test.flag)}>{flags[test.flag]?.name}</a>
          ) : (
            flags[test.flag]?.name
          )}
        </>
      )}
    </span>
  );
}

function FlagRow({ flag, focused }: { flag: FlagEntry; focused: boolean }) {
  const { save } = useSave();
  const value = save?.flags.get(flag.id);
  const changed = perConversation(flag.changedIn);
  const checked = perConversation(flag.checkedIn);
  const tests = flag.tests ?? [];
  return (
    <li id={`flag-${flag.id}`} data-focus={focused || undefined}>
      <details open={focused || undefined}>
        <summary className={styles.flagSummary}>
          <span className={styles.flagName}>
            <Spoiler seen={value !== undefined}>{flag.name}</Spoiler>
          </span>
          {tests.length > 0 && (
            <span className={styles.flagTests}>
              {tests.slice(0, SUMMARY_TESTS).map((t, i) => (
                <TestChip key={i} flag={flag} test={t} />
              ))}
              {tests.length > SUMMARY_TESTS && (
                <span className={styles.faint}>+{tests.length - SUMMARY_TESTS}</span>
              )}
            </span>
          )}
          <span className={styles.flagValue}>{value ?? (save ? "not set" : "")}</span>
        </summary>
        <div className={styles.flagLinks}>
          {tests.length > 0 && (
            <p className={styles.flagTests}>
              Tested for
              {tests.map((t, i) => (
                <TestChip key={i} flag={flag} test={t} link />
              ))}
            </p>
          )}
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

function CompanionSection({
  name,
  flags,
  focus,
}: {
  name: string;
  flags: FlagEntry[];
  focus?: string;
}) {
  const named = flags.filter((f) => f.companion === name);
  const used = flags.filter((f) => f.companionByUse === name);
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{name}</h2>
      {named.length > 0 && <FlagList flags={named} focus={focus} />}
      {used.length > 0 && (
        <details
          className={styles.flagGroup}
          open={!named.length || used.some((f) => f.id === focus) || undefined}
        >
          <summary>
            Story flags only {name}'s conversations use ({used.length})
          </summary>
          <FlagList flags={used} focus={focus} />
        </details>
      )}
    </section>
  );
}

export function FlagsView({ focus }: { focus?: string }) {
  const atlas = useAtlas();
  const { save } = useSave();

  useEffect(() => {
    if (focus) document.getElementById(`flag-${focus}`)?.scrollIntoView({ block: "center" });
  }, [focus]);

  const flags = Object.values(atlas.flags).sort((a, b) => a.name.localeCompare(b.name));
  const companions = [
    ...new Set(flags.flatMap((f) => f.companion ?? f.companionByUse ?? [])),
  ].sort();
  const others = flags.filter((f) => !f.companion && !f.companionByUse);
  const focusIsOther = others.some((f) => f.id === focus);

  return (
    <article className={styles.article}>
      <title>Companions &amp; counters – Rogue Trader Atlas</title>
      <header className={styles.header}>
        <h1 className={styles.title}>Companions &amp; counters</h1>
        <p className={styles.lede}>
          Rogue Trader has no approval meter. Companion relationships, romances and many story
          outcomes are tracked by hidden counters that conversations raise, lower or set. Each
          counter lists the values the game tests it for. A counter sits under a companion when its
          name says so, or when only that companion's conversations use it.
        </p>
        <p className={styles.muted}>
          {save
            ? "Tests your save meets are in brass; dashed ones it doesn't meet yet."
            : "Load a save to see current values and which tests they meet."}
        </p>
      </header>

      {companions.map((name) => (
        <CompanionSection key={name} name={name} flags={flags} focus={focus} />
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
