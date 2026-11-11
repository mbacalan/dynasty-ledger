import { useState, useTransition } from "react";
import { useAtlas, useQuestDetails } from "../data/atlas.ts";
import { href, useFocus } from "../routing.ts";
import { useScrollIntoView } from "../scroll.ts";
import { readStored, writeStored } from "../storage.ts";
import { useSave } from "../save/saveStore.ts";
import type {
  AchievementLink,
  QuestEntry,
  QuestLink as QuestLinkKind,
  QuestRelation,
} from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { AchievementName } from "./AchievementName.tsx";
import { StatusMark, Tag } from "./Annotations.tsx";
import { DialogList } from "./DialogList.tsx";
import { GameText } from "./GameText.tsx";
import { QuestLink } from "./Links.tsx";
import { Page } from "./Page.tsx";
import { QuestObjectives } from "./QuestObjectives.tsx";
import { QuestStory } from "./QuestStory.tsx";
import page from "./Page.module.css";
import styles from "./Quest.module.css";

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

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const VIEW_KEY = "rt-atlas:quest-view";
const isStory = (raw: string) => raw === "story";

export function QuestView({ quest }: { quest: QuestEntry }) {
  const atlas = useAtlas();
  const details = useQuestDetails(quest.id);
  const focus = useFocus();
  // The reader's pick is remembered, but a link to one step shows the steps (where that
  // objective can be framed) without changing the pick.
  const [story, setStoryState] = useState(() => !focus && (readStored(VIEW_KEY, isStory) ?? false));
  // A transition: Steps stays up until Story has loaded its conversations.
  const [switching, startSwitch] = useTransition();
  const setStory = (on: boolean) => {
    startSwitch(() => setStoryState(on));
    writeStored(VIEW_KEY, on ? "story" : "steps");
  };
  const [shownFocus, setShownFocus] = useState(focus);
  if (shownFocus !== focus) {
    setShownFocus(focus);
    if (focus) setStoryState(false);
  }
  useScrollIntoView(focus && `objective-${focus}`);
  const { save } = useSave();
  const state = save?.quests.get(quest.id);
  const seen = !!state;
  const group = atlas.groups.find((g) => g.id === quest.group)?.name;
  const title = quest.title || "Untitled quest";
  // A quest with no conversations always explains how it starts instead.
  const hasContext = !!quest.related || !!quest.achievements || details.dialogs.length === 0;

  return (
    <Page
      title={title}
      context={
        <>
          {group}
          <Tag>{quest.type === "Normal" ? "Quest" : quest.type}</Tag>
        </>
      }
      heading={
        <>
          <StatusMark state={state} /> <Spoiler seen={seen}>{title}</Spoiler>
        </>
      }
      intro={
        <>
          {quest.place && (
            <p className={styles.documented}>
              <span className={styles.label}>First documented at</span>
              <Spoiler seen={seen}>{quest.place}</Spoiler>
            </p>
          )}
          {details.description && (
            <p className={page.lede}>
              <Spoiler seen={seen}>
                <GameText text={details.description} />
              </Spoiler>
            </p>
          )}
          {state === "Completed" && details.completion && (
            <p className={page.lede}>
              <GameText text={details.completion} />
            </p>
          )}
        </>
      }
      aside={
        hasContext && (
          <>
            {quest.related && (
              <section className={page.section}>
                <h2 className={page.sectionTitle}>Related quests</h2>
                <ul className={page.plainList}>
                  {quest.related.map((r) => (
                    <li key={r.id} title={QUEST_LINK[r.link].hint}>
                      <span className={page.muted}>{QUEST_LINK[r.link].text} </span>
                      <QuestLink id={r.id} />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {quest.achievements && (
              <section className={page.section}>
                <h2 className={page.sectionTitle}>Achievements</h2>
                <ul className={page.plainList}>
                  {quest.achievements.map((a) => (
                    <li key={a.id}>
                      <span className={page.muted}>{ACHIEVEMENT_LINK[a.link]} </span>
                      <a href={href.achievements(a.id)}>
                        <AchievementName id={a.id} />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {details.dialogs.length === 0 &&
              (quest.drivers ? (
                <section className={page.section}>
                  <h2 className={page.sectionTitle}>How it starts</h2>
                  <p className={page.faint}>
                    No conversation starts or advances this quest. These do:
                  </p>
                  <ul className={page.plainList}>
                    {quest.drivers.map((d) => (
                      <li key={`${d.kind}:${d.name}`}>
                        <span className={page.muted}>{capitalize(d.kind)} </span>“{d.name}”
                      </li>
                    ))}
                  </ul>
                </section>
              ) : (
                <p className={page.muted}>
                  No conversation or story event in the game files starts or advances this quest.
                  It's driven by game systems or map objects that the files don't include.
                </p>
              ))}
          </>
        )
      }
      wide={
        details.dialogs.length > 0 && (
          <>
            {RELATIONS.map(({ rel, title: sectionTitle, hint }) => {
              const links = details.dialogs.filter((d) => d.rel === rel);
              if (!links.length) return null;
              return (
                <section key={rel} className={page.section}>
                  <h2 className={page.sectionTitle}>{sectionTitle}</h2>
                  <p className={page.faint}>{hint}</p>
                  <DialogList entries={links.map((l) => atlas.dialogs[l.id])} />
                </section>
              );
            })}
          </>
        )
      }
    >
      {quest.objectives.length > 0 && (
        <section className={page.section}>
          <h2 className={page.sectionTitle}>Objectives</h2>
          <div
            className={styles.views}
            role="group"
            aria-label="Show the objectives as"
            aria-busy={switching || undefined}
          >
            <button
              type="button"
              className={page.button}
              aria-pressed={!story}
              onClick={() => setStory(false)}
            >
              Steps
            </button>
            <button
              type="button"
              className={page.button}
              aria-pressed={story}
              onClick={() => setStory(true)}
            >
              Story
            </button>
            <p className={styles.viewAbout}>
              {story
                ? "The quest told through the exact lines that give, complete or fail each step."
                : "The quest's objectives as the in-game journal lists them, with your progress."}
            </p>
          </div>
          {story ? (
            <QuestStory quest={quest} details={details} />
          ) : (
            <QuestObjectives
              objectives={quest.objectives.map((o) => ({ ...o, links: details.links[o.id] }))}
            />
          )}
        </section>
      )}
    </Page>
  );
}
