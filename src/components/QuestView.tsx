import { useEffect } from "react";
import { useAtlas } from "../data/atlas.ts";
import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import type {
  AchievementLink,
  ObjectiveChange,
  ObjectiveEntry,
  QuestEntry,
  QuestLink as QuestLinkKind,
  QuestRelation,
} from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { AchievementName } from "./AchievementName.tsx";
import { StatusMark, Tag } from "./Annotations.tsx";
import { DialogRow } from "./DialogRow.tsx";
import { GameText } from "./GameText.tsx";
import { ConversationLink, Joined, QuestLink } from "./Links.tsx";
import { perConversation } from "../data/links.ts";
import styles from "./Views.module.css";

const RELATIONS: Array<{ rel: QuestRelation; title: string; hint: string }> = [
  {
    rel: "advances",
    title: "Conversations that move it forward",
    hint: "They give, complete or fail its objectives.",
  },
  {
    rel: "mentions",
    title: "Conversations that react to it",
    hint: "They check its progress to change what is said.",
  },
  {
    rel: "indirect",
    title: "Indirectly linked",
    hint: "They start story events that advance the quest.",
  },
];

const OBJECTIVE_CHANGE: Record<ObjectiveChange, string> = {
  given: "Given in",
  completed: "Completed in",
  failed: "Failed in",
};

const ACHIEVEMENT_LINK: Record<AchievementLink, string> = {
  unlocks: "Unlocks",
  advances: "Advances",
  leads: "Leads to",
  affects: "Affects",
};

const QUEST_LINK: Record<QuestLinkKind, { text: string; hint: string }> = {
  leads: { text: "Advances", hint: "Its objectives give, complete or fail objectives of" },
  follows: {
    text: "Advanced by",
    hint: "Objectives of that quest give, complete or fail this one's",
  },
  checks: { text: "Checks", hint: "Its objectives test the progress of" },
  checkedBy: { text: "Checked by", hint: "That quest's objectives test this one's progress" },
};

/** Where in the conversations an objective is given, completed or failed. */
function ObjectiveLinks({ objective }: { objective: ObjectiveEntry }) {
  const changes = (["given", "completed", "failed"] as const)
    .map((set) => ({ set, links: perConversation(objective.links?.filter((l) => l.set === set)) }))
    .filter((c) => c.links.length > 0);
  if (!changes.length) return null;
  return changes.map(({ set, links }) => (
    <p key={set} className={styles.faint}>
      {OBJECTIVE_CHANGE[set]} <Joined items={links} render={(l) => <ConversationLink link={l} />} />
    </p>
  ));
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function formatGameTime(t?: string): string | undefined {
  const m = t && /^(?:(\d+)\.)?(\d+):(\d+)/.exec(t);
  if (!m) return undefined;
  const days = Number(m[1] ?? 0);
  return `${days ? `day ${days + 1}, ` : ""}${m[2]}:${m[3]}`;
}

export function QuestView({ quest, focus }: { quest: QuestEntry; focus?: string }) {
  const atlas = useAtlas();
  useEffect(() => {
    if (focus) document.getElementById(`objective-${focus}`)?.scrollIntoView({ block: "center" });
  }, [focus]);
  const { save } = useSave();
  const state = save?.quests.get(quest.id);
  const seen = !!state;
  const group = atlas.groups.find((g) => g.id === quest.group)?.name;
  const title = quest.title || "Untitled quest";

  return (
    <article className={styles.article}>
      <title>{`${title} – Rogue Trader Atlas`}</title>
      <header className={styles.header}>
        <p className={styles.context}>
          {group}
          <Tag>{quest.type === "Normal" ? "Quest" : quest.type}</Tag>
        </p>
        <h1 className={styles.title}>
          <StatusMark state={state} /> <Spoiler seen={seen}>{title}</Spoiler>
        </h1>
        {quest.description && (
          <p className={styles.lede}>
            <Spoiler seen={seen}>
              <GameText text={quest.description} />
            </Spoiler>
          </p>
        )}
        {state === "Completed" && quest.completion && (
          <p className={styles.lede}>
            <GameText text={quest.completion} />
          </p>
        )}
      </header>

      {quest.objectives.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Objectives</h2>
          <ol className={styles.objectives}>
            {quest.objectives.map((o) => {
              const progress = save?.objectives.get(o.id);
              return (
                <li key={o.id} id={`objective-${o.id}`} data-focus={o.id === focus || undefined}>
                  <StatusMark state={progress?.state} />
                  <div>
                    <p>
                      <Spoiler seen={!!progress}>{o.title || "Untitled objective"}</Spoiler>
                      {o.addendum && <Tag>addendum</Tag>}
                      {o.hidden && <Tag>hidden in journal</Tag>}
                    </p>
                    {o.description && (
                      <p className={styles.muted}>
                        <Spoiler seen={!!progress}>
                          <GameText text={o.description} />
                        </Spoiler>
                      </p>
                    )}
                    <ObjectiveLinks objective={o} />
                    {formatGameTime(progress?.startedAt) && (
                      <p className={styles.faint}>
                        Given at {formatGameTime(progress?.startedAt)} game time
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {RELATIONS.map(({ rel, title: sectionTitle, hint }) => {
        const links = quest.dialogs.filter((d) => d.rel === rel);
        if (!links.length) return null;
        return (
          <section key={rel} className={styles.section}>
            <h2 className={styles.sectionTitle}>{sectionTitle}</h2>
            <p className={styles.faint}>{hint}</p>
            <ul className={styles.dialogList}>
              {links.map((l) => (
                <DialogRow key={l.id} entry={atlas.dialogs[l.id]} />
              ))}
            </ul>
          </section>
        );
      })}

      {quest.related && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Related quests</h2>
          <ul className={styles.plainList}>
            {quest.related.map((r) => (
              <li key={r.id} title={QUEST_LINK[r.link].hint}>
                <span className={styles.muted}>{QUEST_LINK[r.link].text} </span>
                <QuestLink id={r.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {quest.achievements && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Achievements</h2>
          <ul className={styles.plainList}>
            {quest.achievements.map((a) => (
              <li key={a.id}>
                <span className={styles.muted}>{ACHIEVEMENT_LINK[a.link]} </span>
                <a href={href.achievements(a.id)}>
                  <AchievementName id={a.id} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {quest.dialogs.length === 0 &&
        (quest.drivers ? (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>How it starts</h2>
            <p className={styles.faint}>No conversation starts or advances this quest. These do:</p>
            <ul className={styles.plainList}>
              {quest.drivers.map((d) => (
                <li key={`${d.kind}:${d.name}`}>
                  <span className={styles.muted}>{capitalize(d.kind)} </span>“{d.name}”
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className={styles.muted}>
            No conversation or story event in the game files starts or advances this quest. It's
            driven by game systems or map objects that the files don't include.
          </p>
        ))}
    </article>
  );
}
