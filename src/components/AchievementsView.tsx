import { useState } from "react";
import { useAtlas } from "../data/atlas.ts";
import { href, useFocus } from "../routing.ts";
import type { FactState } from "../save/parseSave.ts";
import { useSave } from "../save/saveStore.ts";
import { useScrollIntoView } from "../scroll.ts";
import type { AchievementEntry, AchievementLink } from "../shared/schema.ts";
import { slug } from "../shared/text.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { StatusMark, Tag } from "./Annotations.tsx";
import { JumpNav } from "./JumpNav.tsx";
import { QuestLink } from "./Links.tsx";
import { Page } from "./Page.tsx";
import page from "./Page.module.css";
import styles from "./AchievementsView.module.css";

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
    <li
      id={`achievement-${achievement.id}`}
      className={page.linked}
      data-focus={focused || undefined}
      aria-current={focused ? "location" : undefined}
    >
      {focused && <span className={page.linkedTag}>Linked achievement</span>}
      <StatusMark state={save ? state : undefined} />
      <div>
        <p className={styles.achievementName}>
          <Spoiler seen={seen}>{achievement.name}</Spoiler>
          {achievement.hidden && <Tag title="Steam hides this one until it's earned">hidden</Tag>}
        </p>
        <p className={page.muted}>
          <Spoiler seen={seen}>{achievement.description}</Spoiler>
        </p>
        {achievement.target > 0 && save && (
          <p className={page.faint}>
            {progress?.counter ?? 0} of {achievement.target}
          </p>
        )}
        {achievement.dialogs.length > 0 || achievement.quests.length > 0 ? (
          <ul className={styles.achievementLinks}>
            {achievement.quests.map((q) => (
              <li key={q.id}>
                <span className={page.muted} title={QUEST_LINK_HINT[q.link]}>
                  {QUEST_LINK_TEXT[q.link]}
                </span>{" "}
                <QuestLink id={q.id} />
              </li>
            ))}
            {achievement.dialogs.map((d) => (
              <li key={d.id}>
                <span className={page.muted} title={LINK_HINT[d.link]}>
                  {LINK_TEXT[d.link]}
                </span>{" "}
                <a href={href.dialog(d.id, d.node)}>
                  <Spoiler seen={!!save?.dialogs.has(d.id)}>{atlas.dialogs[d.id]?.name}</Spoiler>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className={page.faint}>Not tied to any conversation or quest.</p>
        )}
      </div>
    </li>
  );
}

export function AchievementsView() {
  const atlas = useAtlas();
  const { save } = useSave();
  const [onlyConversations, setOnlyConversations] = useState(false);
  const focus = useFocus();
  useScrollIntoView(focus && `achievement-${focus}`);

  const shown = atlas.achievements.filter(
    (a) => !onlyConversations || a.dialogs.length > 0 || a.quests.length > 0,
  );
  const groups = Map.groupBy(shown, (a) => a.dlc ?? "Base game");
  const progress = save ? atlas.achievements.map((a) => save.achievements.get(a.id)) : [];
  const earned = progress.filter((p) => p?.unlocked).length;
  const inProgress = progress.filter((p) => !p?.unlocked && p?.counter).length;

  return (
    <Page
      title="Achievements"
      aside={
        <JumpNav
          title="Jump to"
          targets={[...groups.keys()].map((group) => ({
            id: slug("achievements", group),
            label: group,
          }))}
        />
      }
      intro={
        <>
          <p className={page.lede}>
            All {atlas.achievements.length} Steam achievements, with the conversations that lead to
            them. Hidden ones stay blurred until you earn them, as on Steam.
          </p>
          {save ? (
            <>
              <dl className={page.facts}>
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
              <p className={page.faint}>
                From the loaded save. Your Steam account may also count unlocks from other
                playthroughs.
              </p>
            </>
          ) : (
            <p className={page.muted}>Load a save to see which ones you've earned.</p>
          )}
        </>
      }
    >
      <label className={page.filter}>
        <input
          type="checkbox"
          checked={onlyConversations}
          onChange={(e) => setOnlyConversations(e.target.checked)}
        />
        Only achievements tied to conversations or quests
      </label>

      {[...groups].map(([group, achievements]) => (
        <section key={group} id={slug("achievements", group)} className={page.section}>
          <h2 className={page.sectionTitle}>{group}</h2>
          <ol className={styles.achievements}>
            {achievements.map((a) => (
              <AchievementRow key={a.id} achievement={a} focused={a.id === focus} />
            ))}
          </ol>
        </section>
      ))}
    </Page>
  );
}
