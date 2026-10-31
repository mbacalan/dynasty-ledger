import { useEffect, useState } from "react";
import { useAtlas } from "../data/atlas.ts";
import { href } from "../routing.ts";
import type { FactState } from "../save/parseSave.ts";
import { useSave } from "../save/saveStore.ts";
import type { AchievementEntry, AchievementLink } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { StatusMark, Tag } from "./Annotations.tsx";
import { QuestLink } from "./Links.tsx";
import styles from "./Views.module.css";

const LINK_TEXT: Record<AchievementLink, string> = {
  unlocks: "Unlocked in",
  advances: "Progressed in",
  leads: "Triggered by",
  affects: "Depends on",
};

const QUEST_LINK_TEXT: Record<AchievementLink, string> = {
  unlocks: "Unlocked by",
  advances: "Progressed by",
  leads: "Triggered by",
  affects: "Depends on",
};

const QUEST_LINK_HINT: Record<AchievementLink, string> = {
  unlocks: "Completing one of this quest's objectives unlocks it.",
  advances: "Completing one of this quest's objectives adds to its counter.",
  leads: "One of this quest's objectives starts the story event that unlocks it.",
  affects: "The achievement checks this quest's progress.",
};

const LINK_HINT: Record<AchievementLink, string> = {
  unlocks: "A line or option in this conversation unlocks it.",
  advances: "A line or option in this conversation adds to its counter.",
  leads: "This conversation starts a story event or sets a quest objective that unlocks it.",
  affects: "The achievement checks something this conversation does or contains.",
};

function AchievementRow({
  achievement,
  focused,
}: {
  achievement: AchievementEntry;
  focused: boolean;
}) {
  const atlas = useAtlas();
  const { save } = useSave();
  const progress = save?.achievements.get(achievement.id);
  const earned = !!progress?.unlocked;
  const state: FactState = earned ? "Completed" : progress?.counter ? "Started" : "None";
  const seen = !achievement.hidden || earned;

  return (
    <li id={`achievement-${achievement.id}`} data-focus={focused || undefined}>
      <StatusMark state={save ? state : undefined} />
      <div>
        <p className={styles.achievementName}>
          <Spoiler seen={seen}>{achievement.name}</Spoiler>
          {achievement.hidden && <Tag title="Steam hides this one until it's earned">hidden</Tag>}
        </p>
        <p className={styles.muted}>
          <Spoiler seen={seen}>{achievement.description}</Spoiler>
        </p>
        {achievement.target > 0 && save && (
          <p className={styles.faint}>
            {progress?.counter ?? 0} of {achievement.target}
          </p>
        )}
        {achievement.dialogs.length > 0 || achievement.quests.length > 0 ? (
          <ul className={styles.achievementLinks}>
            {achievement.quests.map((q) => (
              <li key={q.id}>
                <span className={styles.muted} title={QUEST_LINK_HINT[q.link]}>
                  {QUEST_LINK_TEXT[q.link]}
                </span>{" "}
                <QuestLink id={q.id} />
              </li>
            ))}
            {achievement.dialogs.map((d) => (
              <li key={d.id}>
                <span className={styles.muted} title={LINK_HINT[d.link]}>
                  {LINK_TEXT[d.link]}
                </span>{" "}
                <a href={href.dialog(d.id, d.node)}>
                  <Spoiler seen={!!save?.dialogs.has(d.id)}>{atlas.dialogs[d.id]?.name}</Spoiler>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.faint}>Not tied to any conversation or quest.</p>
        )}
      </div>
    </li>
  );
}

export function AchievementsView({ focus }: { focus?: string }) {
  const atlas = useAtlas();
  const { save } = useSave();
  const [onlyConversations, setOnlyConversations] = useState(false);

  useEffect(() => {
    if (focus) document.getElementById(`achievement-${focus}`)?.scrollIntoView({ block: "center" });
  }, [focus]);

  const shown = atlas.achievements.filter(
    (a) => !onlyConversations || a.dialogs.length > 0 || a.quests.length > 0,
  );
  const groups = Map.groupBy(shown, (a) => a.dlc ?? "Base game");
  const progress = save ? atlas.achievements.map((a) => save.achievements.get(a.id)) : [];
  const earned = progress.filter((p) => p?.unlocked).length;
  const inProgress = progress.filter((p) => !p?.unlocked && p?.counter).length;

  return (
    <article className={styles.article}>
      <title>Achievements – Rogue Trader Atlas</title>
      <header className={styles.header}>
        <h1 className={styles.title}>Achievements</h1>
        <p className={styles.lede}>
          All {atlas.achievements.length} Steam achievements, with the conversations that lead to
          them. Hidden ones stay blurred until you earn them, as on Steam.
        </p>
        {save ? (
          <>
            <dl className={styles.facts}>
              <div>
                <dt>Earned</dt>
                <dd>
                  {earned} of {atlas.achievements.length}
                </dd>
              </div>
              <div>
                <dt>In progress</dt>
                <dd>{inProgress}</dd>
              </div>
            </dl>
            <p className={styles.faint}>
              From the loaded save. Your Steam account may also count unlocks from other
              playthroughs.
            </p>
          </>
        ) : (
          <p className={styles.muted}>Load a save to see which ones you've earned.</p>
        )}
      </header>

      <label className={styles.filter}>
        <input
          type="checkbox"
          checked={onlyConversations}
          onChange={(e) => setOnlyConversations(e.target.checked)}
        />
        Only achievements tied to conversations or quests
      </label>

      {[...groups].map(([group, achievements]) => (
        <section key={group} className={styles.section}>
          <h2 className={styles.sectionTitle}>{group}</h2>
          <ol className={styles.achievements}>
            {achievements.map((a) => (
              <AchievementRow key={a.id} achievement={a} focused={a.id === focus} />
            ))}
          </ol>
        </section>
      ))}
    </article>
  );
}
