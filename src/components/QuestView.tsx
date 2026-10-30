import { useAtlas } from "../data/atlas.ts";
import { useSave } from "../save/saveStore.ts";
import type { QuestEntry, QuestRelation } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { StatusMark, Tag } from "./Annotations.tsx";
import { DialogRow } from "./DialogRow.tsx";
import { GameText } from "./GameText.tsx";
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

function formatGameTime(t?: string): string | undefined {
  const m = t && /^(?:(\d+)\.)?(\d+):(\d+)/.exec(t);
  if (!m) return undefined;
  const days = Number(m[1] ?? 0);
  return `${days ? `day ${days + 1}, ` : ""}${m[2]}:${m[3]}`;
}

export function QuestView({ quest }: { quest: QuestEntry }) {
  const atlas = useAtlas();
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
                <li key={o.id}>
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

      {quest.dialogs.length === 0 && (
        <p className={styles.muted}>
          No conversation touches this quest directly. It's driven by exploration, combat or
          scripted events.
        </p>
      )}
    </article>
  );
}
