import { useEffect, useState } from "react";
import { useAtlas, useDialog } from "../data/atlas.ts";
import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { AchievementName } from "./AchievementName.tsx";
import { EffectList, Requirements } from "./Annotations.tsx";
import { DialogTree } from "./DialogTree.tsx";
import { Legend } from "./Legend.tsx";
import { ConversationLink, Joined, QuestLink } from "./Links.tsx";
import styles from "./Views.module.css";

const ACHIEVEMENT_TEXT = {
  unlocks: "Unlocks",
  advances: "Advances",
  leads: "Leads to",
  affects: "Affects",
} as const;

const REL_TEXT = {
  advances: "advances",
  mentions: "checks",
  indirect: "indirectly affects",
} as const;

export function DialogView({ id, node }: { id: string; node?: string }) {
  const atlas = useAtlas();
  const entry = atlas.dialogs[id];
  const { data, outline } = useDialog(id);
  const { save } = useSave();
  const [expansion, setExpansion] = useState({ open: true, version: 0 });
  const target = node && (outline.anchor.get(node) ?? node);

  useEffect(() => {
    if (target)
      document
        .getElementById(`node-${target}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [target]);

  const category = atlas.categories.find((c) => c.id === entry.category)?.name;
  const folder = entry.path.split("/").slice(2, -1).join(" / ");
  const answers = Object.values(data.nodes).filter((n) => n.kind === "answer");
  const picked = save ? answers.filter((n) => save.answers.has(n.id)).length : 0;
  const achievements = atlas.achievements.flatMap((achievement) => {
    const link = achievement.dialogs.find((d) => d.id === id);
    return link ? [{ achievement, link }] : [];
  });
  const startedFrom = (data.referencedBy ?? []).filter((r) => r.how === "starts");
  const checkedIn = (data.referencedBy ?? []).filter((r) => r.how === "checks");

  return (
    <article className={styles.article}>
      <title>{`${entry.name} – Rogue Trader Atlas`}</title>
      <header className={styles.header}>
        <p className={styles.context}>
          {category}
          {folder && <span className={styles.path}>{folder}</span>}
        </p>
        <h1 className={styles.title}>
          <Spoiler seen={!!save?.dialogs.has(id)}>{entry.name}</Spoiler>
        </h1>
        <dl className={styles.facts}>
          {entry.speakers.length > 0 && (
            <div>
              <dt>Speakers</dt>
              <dd>{entry.speakers.join(", ")}</dd>
            </div>
          )}
          <div>
            <dt>Options</dt>
            <dd>{answers.length}</dd>
          </div>
          <div>
            <dt>Significant</dt>
            <dd>{entry.significant}</dd>
          </div>
          {save && (
            <div>
              <dt>You picked</dt>
              <dd>{picked}</dd>
            </div>
          )}
        </dl>
      </header>

      {entry.quests.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Quests</h2>
          <ul className={styles.plainList}>
            {entry.quests.map((link) => (
              <li key={link.id}>
                <span className={styles.muted}>This conversation {REL_TEXT[link.rel]} </span>
                <QuestLink id={link.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {achievements.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Achievements</h2>
          <ul className={styles.plainList}>
            {achievements.map(({ achievement, link }) => (
              <li key={achievement.id}>
                <span className={styles.muted}>{ACHIEVEMENT_TEXT[link.link]} </span>
                <a href={href.achievements(achievement.id)}>
                  <AchievementName id={achievement.id} />
                </a>{" "}
                <a href={href.dialog(id, link.node)} className={styles.faint}>
                  see where
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(startedFrom.length > 0 || checkedIn.length > 0) && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Elsewhere in the story</h2>
          {startedFrom.length > 0 && (
            <p className={styles.muted}>
              Started from{" "}
              <Joined items={startedFrom} render={(l) => <ConversationLink link={l} />} />.
            </p>
          )}
          {checkedIn.length > 0 && (
            <p className={styles.muted}>
              What happens here is checked in{" "}
              <Joined items={checkedIn} render={(l) => <ConversationLink link={l} />} />.
            </p>
          )}
        </section>
      )}

      <Requirements cond={data.req} label="Starts only if" />
      <EffectList effects={data.startFx} label="When it starts:" />

      <div className={styles.toolbar}>
        <button
          type="button"
          onClick={() => setExpansion((e) => ({ open: true, version: e.version + 1 }))}
        >
          Expand all
        </button>
        <button
          type="button"
          onClick={() => setExpansion((e) => ({ open: false, version: e.version + 1 }))}
        >
          Collapse all
        </button>
        <Legend />
      </div>

      <DialogTree
        key={expansion.version}
        data={data}
        outline={outline}
        focus={target}
        defaultOpen={expansion.open}
      />

      <EffectList effects={data.finishFx} label="When it ends:" />
    </article>
  );
}
