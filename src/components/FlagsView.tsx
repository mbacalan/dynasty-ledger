import { useAtlas, useFlagLinks } from "../data/atlas.ts";
import { flagTestMet, flagTestText } from "../data/flags.ts";
import { perConversation } from "../data/links.ts";
import { href, useFocus } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import { useScrollIntoView } from "../scroll.ts";
import type { FlagEntry, FlagTest } from "../shared/schema.ts";
import { slug } from "../shared/text.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { AchievementName } from "./AchievementName.tsx";
import { Tag } from "./Annotations.tsx";
import { JumpNav } from "./JumpNav.tsx";
import { ConversationLink, Joined } from "./Links.tsx";
import { Page } from "./Page.tsx";
import page from "./Page.module.css";
import styles from "./FlagsView.module.css";

const OTHERS_ID = "counters-other";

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
    <Tag tone={met === undefined ? undefined : met ? "met" : "unmet"} title={times + verdict}>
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
    </Tag>
  );
}

function FlagRow({ flag, focused }: { flag: FlagEntry; focused: boolean }) {
  const { save } = useSave();
  const value = save?.flags.get(flag.id);
  const links = useFlagLinks()[flag.id];
  const changed = perConversation(links?.changedIn);
  const checked = perConversation(links?.checkedIn);
  const tests = flag.tests ?? [];
  return (
    <li
      id={`flag-${flag.id}`}
      className={page.linked}
      data-focus={focused || undefined}
      aria-current={focused ? "location" : undefined}
    >
      {focused && <span className={page.linkedTag}>Linked counter</span>}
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
                <span className={page.faint}>+{tests.length - SUMMARY_TESTS}</span>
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

function FlagList({ flags }: { flags: FlagEntry[] }) {
  const focus = useFocus();
  return (
    <ul className={styles.flagList}>
      {flags.map((f) => (
        <FlagRow key={f.id} flag={f} focused={f.id === focus} />
      ))}
    </ul>
  );
}

function CompanionSection({ name, flags }: { name: string; flags: FlagEntry[] }) {
  const focus = useFocus();
  const named = flags.filter((f) => f.companion === name);
  const used = flags.filter((f) => f.companionByUse === name);
  return (
    <section id={slug("companion", name)} className={page.section}>
      <h2 className={page.sectionTitle}>{name}</h2>
      {named.length > 0 && <FlagList flags={named} />}
      {used.length > 0 && (
        <details
          className={styles.flagGroup}
          open={!named.length || used.some((f) => f.id === focus) || undefined}
        >
          <summary>
            Story flags only {name}'s conversations use ({used.length})
          </summary>
          <FlagList flags={used} />
        </details>
      )}
    </section>
  );
}

export function FlagsView() {
  const atlas = useAtlas();
  const { save } = useSave();
  const focus = useFocus();
  useScrollIntoView(focus && `flag-${focus}`);

  const flags = Object.values(atlas.flags).sort((a, b) => a.name.localeCompare(b.name));
  const companions = [
    ...new Set(flags.flatMap((f) => f.companion ?? f.companionByUse ?? [])),
  ].sort();
  const others = flags.filter((f) => !f.companion && !f.companionByUse);
  const focusIsOther = others.some((f) => f.id === focus);

  return (
    <Page
      title="Companions & counters"
      aside={
        <JumpNav
          title="Jump to"
          targets={[
            ...companions.map((name) => ({ id: slug("companion", name), label: name })),
            { id: OTHERS_ID, label: "Other story counters" },
          ]}
        />
      }
      intro={
        <>
          <p className={page.lede}>
            Rogue Trader has no approval meter. Companion relationships, romances and many story
            outcomes are tracked by hidden counters that conversations raise, lower or set. Each
            counter lists the values the game tests it for. A counter sits under a companion when
            its name says so, or when only that companion's conversations use it.
          </p>
          <p className={page.muted}>
            {save
              ? "Tests your save meets are in brass; dashed ones it doesn't meet yet."
              : "Load a save to see current values and which tests they meet."}
          </p>
        </>
      }
    >
      {companions.map((name) => (
        <CompanionSection key={name} name={name} flags={flags} />
      ))}

      <section id={OTHERS_ID} className={page.section}>
        <details open={focusIsOther || undefined}>
          <summary className={page.sectionTitle}>Other story counters ({others.length})</summary>
          <FlagList flags={others} />
        </details>
      </section>
    </Page>
  );
}
