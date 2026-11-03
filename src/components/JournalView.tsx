import { createContext, type ReactNode, use, useMemo, useState } from "react";
import { useAtlas, useDialogs } from "../data/atlas.ts";
import {
  type AreaVisit,
  buildJournal,
  objectiveText,
  type Conversation,
  type Exchange,
  type Journal,
  type Milestone,
  type QuestStory,
  significantOnly,
  type TimelineEntry,
} from "../journal/buildJournal.ts";
import { characterIntro, TAGLINE } from "../journal/intro.ts";
import { journalMarkdown, type Who } from "../journal/markdown.ts";
import { gameDays, gameTime } from "../journal/time.ts";
import { downloadText } from "../download.ts";
import { href } from "../routing.ts";
import { readStored, writeStored } from "../storage.ts";
import type { FactState, SaveState } from "../save/parseSave.ts";
import { useSave } from "../save/saveStore.ts";
import type { AnswerNode, SoulDirection } from "../shared/schema.ts";
import { isSignificantEffect, isSignificantNode } from "../shared/significance.ts";
import { slug } from "../shared/text.ts";
import { EffectList, SoulSeal, StatusMark, Tag } from "./Annotations.tsx";
import { GameText } from "./GameText.tsx";
import { JumpNav } from "./JumpNav.tsx";
import { Remembrancer } from "./Remembrancer.tsx";
import { Page } from "./Page.tsx";
import page from "./Page.module.css";
import styles from "./JournalView.module.css";

const JournalContext = createContext<Journal | null>(null);

function useJournal(): Journal {
  const journal = use(JournalContext);
  if (!journal) throw new Error("Journal components must render inside <JournalContext>");
  return journal;
}

/** Formats a game time as "Day N, HH:MM", counting days from the start of the playthrough. */
function useGameTime(): (t: number) => string {
  const { start } = useJournal();
  return (t) => gameTime(t, start);
}

const STATE_MARK: Record<Milestone["state"], FactState> = {
  started: "Started",
  completed: "Completed",
  failed: "Failed",
};

const STATE_TEXT: Record<Milestone["state"], string> = {
  started: "started",
  completed: "completed",
  failed: "failed",
};

function ChoiceMarks({ answer }: { answer: AnswerNode }) {
  if (!answer.soul && !answer.checkTag && !answer.remembered) return null;
  return (
    <div className={styles.marks}>
      {answer.checkTag && <Tag tone="check">{answer.checkTag}</Tag>}
      {answer.soul && <SoulSeal shift={answer.soul} />}
      {answer.remembered && <Tag tone="remembered">Remembered later</Tag>}
    </div>
  );
}

function ExchangeItem({ exchange }: { exchange: Exchange }) {
  const { prompt, answer } = exchange;
  return (
    <li className={styles.exchange}>
      {prompt && (
        <p className={styles.prompt}>
          {prompt.speaker && <span className={styles.speaker}>{prompt.speaker}</span>}
          <GameText text={prompt.text} />
        </p>
      )}
      <p className={styles.choice}>
        <a href={href.dialog(exchange.dialogId, answer.id)}>
          <GameText text={answer.text} links={false} />
        </a>
      </p>
      <ChoiceMarks answer={answer} />
      <EffectList effects={answer.fx?.filter(isSignificantEffect)} />
    </li>
  );
}

function ConversationItem({ conversation }: { conversation: Conversation }) {
  const entry = useAtlas().dialogs[conversation.dialogId];
  return (
    <div>
      <p className={styles.conversationTitle}>
        <a href={href.dialog(conversation.dialogId)}>{entry.name}</a>
        {entry.speakers.length > 0 && (
          <span className={styles.speakers}>{entry.speakers.join(", ")}</span>
        )}
      </p>
      {conversation.exchanges.length > 0 && (
        <ol className={styles.exchanges}>
          {conversation.exchanges.map((x, i) => (
            <ExchangeItem key={i} exchange={x} />
          ))}
        </ol>
      )}
      {!!conversation.omitted && (
        <p className={page.faint}>
          And {conversation.omitted} other {conversation.omitted === 1 ? "choice" : "choices"}.
        </p>
      )}
    </div>
  );
}

function MilestoneItem({ milestone }: { milestone: Milestone }) {
  const { quest, objective, state } = milestone;
  return (
    <p
      className={styles.milestone}
      data-quest={!objective || undefined}
      data-addendum={!!objective?.parent || undefined}
    >
      <StatusMark state={STATE_MARK[state]} />
      {objective ? (
        <span>
          {objective.parent ? "Addendum" : `Objective ${STATE_TEXT[state]}`}:{" "}
          <GameText text={objectiveText(objective)} />{" "}
          <a href={href.quest(quest.id)} className={styles.questLink}>
            {quest.title}
          </a>
        </span>
      ) : (
        <span>
          Quest {STATE_TEXT[state]}: <a href={href.quest(quest.id)}>{quest.title}</a>
        </span>
      )}
    </p>
  );
}

function TimelineItem({ entry }: { entry: TimelineEntry }) {
  switch (entry.kind) {
    case "conversation":
      return <ConversationItem conversation={entry} />;
    case "milestone":
      return <MilestoneItem milestone={entry} />;
    case "companion":
      return (
        <p className={styles.note}>
          {entry.name} {entry.joined ? "joined" : "left"} the party
        </p>
      );
    case "counter":
      return (
        <p className={styles.note}>
          <a href={href.flags(entry.flag.id)}>{entry.flag.name}</a>{" "}
          {entry.value === null ? "cleared" : `is now ${entry.value}`}
        </p>
      );
  }
}

const chapterId = (name: string) => slug("chapter", name);

/** Splits items into the main-story chapters; anything before the prologue leads. */
function Chapters<T>({
  items,
  chapterOf,
  children,
}: {
  items: T[];
  chapterOf: (item: T) => string | undefined;
  children: (items: T[]) => ReactNode;
}) {
  const { chapters } = useJournal();
  const at = useGameTime();
  const groups = Map.groupBy(items, chapterOf);
  const shown = chapters.filter((c) => groups.has(c.name));
  return (
    <>
      {groups.has(undefined) && children(groups.get(undefined)!)}
      {shown.map((c) => (
        <section key={c.name} id={chapterId(c.name)} className={styles.chapter}>
          <h2 className={styles.chapterTitle}>
            {c.name}
            <span className={styles.visitMeta}>began {at(c.t)}</span>
          </h2>
          {children(groups.get(c.name)!)}
        </section>
      ))}
    </>
  );
}

function Visits({ visits }: { visits: AreaVisit[] }) {
  const at = useGameTime();
  return visits.map((visit, i) => (
    <section key={`${visit.t}-${i}`} className={styles.visit}>
      <h3 className={styles.visitTitle}>
        {visit.name}
        <span className={styles.visitMeta}>
          {at(visit.t)}
          {visit.fights > 0 && `, ${visit.fights} ${visit.fights === 1 ? "fight" : "fights"}`}
        </span>
      </h3>
      <ol className={styles.entries}>
        {visit.entries.map((entry, j) => (
          <li key={j} className={styles.entry}>
            <span className={styles.time}>{at(entry.t)}</span>
            <div className={styles.body}>
              <TimelineItem entry={entry} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  ));
}

type StoryRow = QuestStory["objectives"][number];

function StoryObjective({ row }: { row: StoryRow }) {
  const at = useGameTime();
  return (
    <span className={styles.objective}>
      <StatusMark state={STATE_MARK[row.state]} />
      <span>
        <GameText text={objectiveText(row.objective)} />
        {row.ended !== undefined && (
          <span className={styles.ended}>
            {" "}
            {STATE_TEXT[row.state]} {at(row.ended)}
          </span>
        )}
      </span>
    </span>
  );
}

function QuestStoryItem({ story }: { story: QuestStory }) {
  const atlas = useAtlas();
  const at = useGameTime();
  const choices = story.conversations.flatMap((c) => c.exchanges);
  // Restarting a conversation logs it again; list each once, at its first occurrence.
  const conversations = story.conversations.filter(
    (c, i, all) => all.findIndex((x) => x.dialogId === c.dialogId) === i,
  );
  const key = choices.filter((x) => isSignificantNode(x.answer));
  // Addenda sit under their objective, as on the quest page; an orphan stays a row of its own.
  const rowIds = new Set(story.objectives.map((r) => r.objective.id));
  const isNote = (r: StoryRow) => !!r.objective.parent && rowIds.has(r.objective.parent);
  const notes = Map.groupBy(story.objectives.filter(isNote), (r) => r.objective.parent);
  const steps = story.objectives.filter((r) => !isNote(r));
  const state: FactState = story.outcome ? STATE_MARK[story.outcome] : "Started";
  return (
    <section className={styles.story}>
      <h3 className={styles.storyTitle}>
        <StatusMark state={state} />
        <a href={href.quest(story.quest.id)}>{story.quest.title}</a>
      </h3>
      <p className={page.faint}>
        {story.started !== undefined && `Started ${at(story.started)}`}
        {story.ended !== undefined && story.outcome
          ? `, ${story.outcome} ${at(story.ended)}`
          : ", still in progress"}
      </p>

      {steps.length > 0 && (
        <ol className={styles.storyList}>
          {steps.map((row) => (
            <li key={row.objective.id}>
              <span className={styles.time}>{at(row.started)}</span>
              <div>
                <StoryObjective row={row} />
                {notes.has(row.objective.id) && (
                  <ul className={styles.storyNotes}>
                    {notes.get(row.objective.id)?.map((note) => (
                      <li key={note.objective.id}>
                        <StoryObjective row={note} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {conversations.length > 0 && (
        <>
          <h4 className={styles.storySubtitle}>Conversations that moved it forward</h4>
          <ol className={styles.storyList}>
            {conversations.map((c) => (
              <li key={c.dialogId}>
                <span className={styles.time}>{at(c.t)}</span>
                <a href={href.dialog(c.dialogId)}>{atlas.dialogs[c.dialogId].name}</a>
              </li>
            ))}
          </ol>
        </>
      )}

      {key.length > 0 && (
        <>
          <h4 className={styles.storySubtitle}>Key choices</h4>
          <ol className={styles.exchanges}>
            {key.map((x, i) => (
              <ExchangeItem key={i} exchange={x} />
            ))}
          </ol>
          {choices.length > key.length && (
            <p className={page.faint}>
              And {choices.length - key.length} other choices in these conversations.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ExportButton({ journal, who, intro }: { journal: Journal; who: Who; intro: string[] }) {
  const atlas = useAtlas();
  const download = () =>
    downloadText(`${who.name} journal.md`, journalMarkdown(journal, atlas, who, intro));
  return (
    <button type="button" className={page.button} onClick={download}>
      Download as Markdown
    </button>
  );
}

const FILTER_KEY = "rt-atlas:journal-significant";

type JournalMode = "timeline" | "quests" | "remembrancer";

function JournalContent({ save, mode }: { save: SaveState; mode: JournalMode }) {
  const byQuest = mode === "quests";
  const atlas = useAtlas();
  const dialogIds = [
    ...new Set(
      save.journal.flatMap((e) => (e.kind === "dialog" && atlas.dialogs[e.id] ? [e.id] : [])),
    ),
  ];
  const dialogs = useDialogs(dialogIds);
  // Walks every event of the playthrough; only redo it when the save or data changes.
  const journal = useMemo(() => buildJournal(save.journal, atlas, dialogs), [save, atlas, dialogs]);
  const [significant, setSignificantState] = useState(
    () => readStored(FILTER_KEY, (raw) => raw === "on") ?? false,
  );
  const setSignificant = (on: boolean) => {
    setSignificantState(on);
    writeStored(FILTER_KEY, on ? "on" : "off");
  };
  // By quest already shows only the key choices; the filter is for the timeline.
  const timeline = useMemo(
    () => (significant && mode === "timeline" ? significantOnly(journal) : journal),
    [significant, mode, journal],
  );
  const completed = journal.quests.filter((q) => q.outcome === "completed").length;
  const failed = journal.quests.filter((q) => q.outcome === "failed").length;
  const intro = characterIntro({
    name: save.character,
    rank: save.rank,
    backgrounds: save.facts.flatMap((f) => atlas.backgrounds[f] ?? []),
    conviction: journal.conviction,
  });
  const convictions = (Object.keys(journal.conviction) as SoulDirection[]).filter(
    (d) => journal.conviction[d] > 0,
  );

  // The chapters the current view has entries in; the jump links list only those.
  const inView = new Set(
    byQuest ? journal.quests.map((q) => q.chapter) : timeline.visits.map((v) => v.chapter),
  );
  const chapters = journal.chapters.filter((c) => inView.has(c.name));

  return (
    <JournalContext value={journal}>
      <Page
        title={`${save.character}'s journal`}
        aside={
          <>
            <dl className={page.facts}>
              <div>
                <dt>Conversations</dt>
                <dd>{journal.conversations}</dd>
              </div>
              <div>
                <dt>Choices</dt>
                <dd>{journal.choices}</dd>
              </div>
              <div>
                <dt>Quests completed</dt>
                <dd>{completed}</dd>
              </div>
              <div>
                <dt>Failed</dt>
                <dd>{failed}</dd>
              </div>
            </dl>
            {convictions.length > 0 && (
              <div className={styles.conviction}>
                <p className={page.faint}>Conviction from your choices</p>
                <p className={styles.seals}>
                  {convictions.map((d) => (
                    <SoulSeal key={d} shift={{ dir: d, value: journal.conviction[d] }} />
                  ))}
                </p>
              </div>
            )}
            <div className={page.toolbar}>
              <nav className={styles.modes} aria-label="Journal views">
                <a href={href.journal()} aria-current={mode === "timeline" ? "page" : undefined}>
                  Timeline
                </a>
                <a href={href.journal("quests")} aria-current={byQuest ? "page" : undefined}>
                  By quest
                </a>
                <a
                  href={href.journal("remembrancer")}
                  aria-current={mode === "remembrancer" ? "page" : undefined}
                >
                  Remembrancer
                </a>
              </nav>
              {mode === "timeline" && (
                <label className={styles.filter}>
                  <input
                    type="checkbox"
                    checked={significant}
                    onChange={(e) => setSignificant(e.target.checked)}
                  />
                  Significant choices only
                </label>
              )}
              {mode !== "remembrancer" && (
                <ExportButton
                  journal={timeline}
                  who={{ name: save.character, gender: save.gender }}
                  intro={intro}
                />
              )}
            </div>
            {chapters.length > 1 && (
              <JumpNav
                title="Chapters"
                targets={chapters.map((c) => ({ id: chapterId(c.name), label: c.name }))}
              />
            )}
          </>
        }
        intro={
          <>
            <p className={styles.intro}>{intro.join(" ")}</p>
            <p className={styles.tagline}>{TAGLINE}</p>
            <p className={page.faint}>
              The playthrough in the order it happened, across{" "}
              {gameDays(journal.start, journal.end)} days of game time, taken from the save's own
              event log.
            </p>
          </>
        }
      >
        {mode === "remembrancer" ? (
          <Remembrancer
            journal={journal}
            who={{ name: save.character, gender: save.gender }}
            intro={intro}
            campaign={save.gameId ?? save.character}
          />
        ) : byQuest ? (
          <Chapters items={journal.quests} chapterOf={(s) => s.chapter}>
            {(stories) =>
              stories.map((story) => <QuestStoryItem key={story.quest.id} story={story} />)
            }
          </Chapters>
        ) : (
          <Chapters items={timeline.visits} chapterOf={(v) => v.chapter}>
            {(visits) => <Visits visits={visits} />}
          </Chapters>
        )}
      </Page>
    </JournalContext>
  );
}

export function JournalView({ mode }: { mode?: string }) {
  const { save } = useSave();
  if (!save?.journal.length) {
    return (
      <Page
        title="Journal"
        intro={
          <p className={page.lede}>
            {save
              ? "This save was loaded before the journal existed, or carries no event history. Load it again to build the journal."
              : "Load a save to read the journal of that playthrough: every conversation, choice and quest step, in the order it happened."}
          </p>
        }
      />
    );
  }
  return (
    <JournalContent
      save={save}
      mode={mode === "quests" || mode === "remembrancer" ? mode : "timeline"}
    />
  );
}
