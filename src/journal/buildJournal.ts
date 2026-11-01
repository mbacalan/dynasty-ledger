import type { JournalEvent, MilestoneState } from "../save/history.ts";
import type {
  AnswerNode,
  AtlasIndex,
  CueNode,
  DialogData,
  FlagEntry,
  ObjectiveEntry,
  QuestEntry,
  SoulDirection,
} from "../shared/schema.ts";
import { isSignificantNode } from "../shared/significance.ts";

export interface Exchange {
  t: number;
  dialogId: string;
  answer: AnswerNode;
  prompt?: CueNode;
}

export interface Conversation {
  kind: "conversation";
  t: number;
  dialogId: string;
  exchanges: Exchange[];
  /** Choices left out by `significantOnly`. */
  omitted?: number;
}

export interface Milestone {
  kind: "milestone";
  t: number;
  quest: QuestEntry;
  objective?: ObjectiveEntry;
  state: MilestoneState;
}

export type TimelineEntry =
  | Conversation
  | Milestone
  | { kind: "companion"; t: number; name: string; joined: boolean }
  | { kind: "counter"; t: number; flag: FlagEntry; value: number | null };

export interface AreaVisit {
  t: number;
  name: string;
  fights: number;
  entries: TimelineEntry[];
  /** The main-story chapter it falls in; none before the prologue starts. */
  chapter?: string;
}

export interface QuestStory {
  quest: QuestEntry;
  started?: number;
  /** The chapter it started in. */
  chapter?: string;
  ended?: number;
  outcome?: "completed" | "failed";
  /** One row per objective: when it was first given, its latest state and when it ended. */
  objectives: Array<{
    objective: ObjectiveEntry;
    state: MilestoneState;
    started: number;
    ended?: number;
  }>;
  /** Conversations that advance the quest, in the order they happened. */
  conversations: Conversation[];
}

export interface Journal {
  start: number;
  end: number;
  /** Main-story chapters in the order they began, e.g. "Prologue", "Chapter 1". */
  chapters: Array<{ name: string; t: number }>;
  visits: AreaVisit[];
  quests: QuestStory[];
  /** Conviction gained through dialogue choices (other sources aren't in the log). */
  conviction: Record<SoulDirection, number>;
  choices: number;
  conversations: number;
}

/** What the journal shows for an objective: its title, else its description (addenda, mostly). */
export const objectiveText = (o: ObjectiveEntry) => o.title || o.description;

/** "Prologue" stays; "Chapter02" becomes "Chapter 2", as the game's quest groups name them. */
const chapterName = (etude: string) => etude.replace(/^Chapter0*(\d+)$/, "Chapter $1");

function humanize(name: string): string {
  return name.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

/**
 * Turns the save's event log into a journal: area visits holding conversations (with the line
 * each choice answered), quest milestones, party and companion-counter changes, plus a per-quest
 * view. Dialog data must be loaded for every conversation in the log.
 */
export function buildJournal(
  events: JournalEvent[],
  atlas: AtlasIndex,
  dialogs: Map<string, DialogData>,
): Journal {
  const questById = new Map(atlas.quests.map((q) => [q.id, q]));
  const objectiveById = new Map(
    atlas.quests.flatMap((quest) => quest.objectives.map((o) => [o.id, { quest, objective: o }])),
  );
  const visits: AreaVisit[] = [];
  const stories = new Map<string, QuestStory>();
  const conviction: Record<SoulDirection, number> = { Faith: 0, Hope: 0, Corruption: 0 };
  let choices = 0;
  let conversationCount = 0;
  const chapters: Journal["chapters"] = [];
  let chapter: string | undefined;
  let visit: AreaVisit | undefined;
  let conversation: Conversation | undefined;

  const startVisit = (t: number, name: string) => {
    visit = { t, name, fights: 0, entries: [], ...(chapter && { chapter }) };
    visits.push(visit);
    return visit;
  };
  const currentVisit = (t: number): AreaVisit => visit ?? startVisit(t, "Before the first area");
  const start = (story: QuestStory, t: number) => {
    if (story.started !== undefined) return;
    story.started = t;
    if (chapter) story.chapter = chapter;
  };
  const storyOf = (quest: QuestEntry): QuestStory => {
    let story = stories.get(quest.id);
    if (!story) {
      story = { quest, objectives: [], conversations: [] };
      stories.set(quest.id, story);
    }
    return story;
  };

  for (const e of events) {
    switch (e.kind) {
      case "area": {
        const name = atlas.areas[e.id] ?? humanize(e.name);
        conversation = undefined;
        // Area variants (e.g. a deck before and after the prologue) share a display name.
        if (visit?.name === name) break;
        startVisit(e.t, name);
        break;
      }
      case "chapter": {
        chapter = chapterName(e.name);
        chapters.push({ name: chapter, t: e.t });
        // A chapter usually begins mid-visit: the rest of the visit belongs to the new chapter.
        if (visit && (visit.entries.length || visit.fights)) startVisit(e.t, visit.name);
        else if (visit) visit.chapter = chapter;
        break;
      }
      case "combat":
        currentVisit(e.t).fights++;
        break;
      case "dialog": {
        const entry = atlas.dialogs[e.id];
        conversation = entry && { kind: "conversation", t: e.t, dialogId: e.id, exchanges: [] };
        if (!conversation) break;
        currentVisit(e.t).entries.push(conversation);
        conversationCount++;
        for (const link of entry.quests) {
          const quest = questById.get(link.id);
          if (quest && link.rel === "advances") storyOf(quest).conversations.push(conversation);
        }
        break;
      }
      case "answer": {
        const data = conversation && dialogs.get(conversation.dialogId);
        const answer = data?.nodes[e.id];
        if (!conversation || answer?.kind !== "answer") break;
        const prompt = e.prompt ? data?.nodes[e.prompt] : undefined;
        conversation.exchanges.push({
          t: e.t,
          dialogId: conversation.dialogId,
          answer,
          prompt: prompt?.kind === "cue" ? prompt : undefined,
        });
        choices++;
        if (answer.soul) conviction[answer.soul.dir] += answer.soul.value;
        break;
      }
      case "quest": {
        const quest = questById.get(e.id);
        if (!quest?.title) break;
        const story = storyOf(quest);
        if (e.state === "started") start(story, e.t);
        else {
          story.ended = e.t;
          story.outcome = e.state;
        }
        currentVisit(e.t).entries.push({ kind: "milestone", t: e.t, quest, state: e.state });
        break;
      }
      case "objective": {
        const found = objectiveById.get(e.id);
        // Hidden objectives never reach the in-game journal, and textless ones have nothing to say.
        if (!found || found.objective.hidden || !objectiveText(found.objective)) break;
        if (!found.quest.title) break;
        const story = storyOf(found.quest);
        start(story, e.t);
        const row = story.objectives.find((o) => o.objective.id === found.objective.id);
        if (!row) {
          story.objectives.push({
            objective: found.objective,
            state: e.state,
            started: e.t,
            ...(e.state !== "started" && { ended: e.t }),
          });
        } else if (e.state !== "started") {
          row.state = e.state;
          row.ended = e.t;
        }
        // An addendum matters when it appears; its later states only show in the quest's story.
        if (!found.objective.parent || e.state === "started") {
          currentVisit(e.t).entries.push({ kind: "milestone", t: e.t, ...found, state: e.state });
        }
        break;
      }
      case "flag": {
        const flag = atlas.flags[e.id];
        if (flag?.companion)
          currentVisit(e.t).entries.push({ kind: "counter", t: e.t, flag, value: e.value });
        break;
      }
      case "companion":
        currentVisit(e.t).entries.push({
          kind: "companion",
          t: e.t,
          name: e.name,
          joined: e.joined,
        });
        break;
    }
  }

  const firstSeen = (s: QuestStory) => s.started ?? s.conversations[0]?.t ?? Infinity;
  return {
    start: events[0]?.t ?? 0,
    end: events.at(-1)?.t ?? 0,
    chapters,
    visits: visits.filter((v) => v.entries.length > 0 || v.fights > 0),
    // A conversation that could advance a quest doesn't mean the quest was ever started.
    quests: [...stories.values()]
      .filter((s) => s.started !== undefined)
      .sort((a, b) => firstSeen(a) - firstSeen(b)),
    conviction,
    choices,
    conversations: conversationCount,
  };
}

/**
 * The timeline with only significant choices: those with conviction, checks, effects that matter
 * or that the game remembers. Conversations left without any drop out; quest steps, party changes
 * and companion counters all stay.
 */
export function significantOnly(journal: Journal): Journal {
  const visits = journal.visits
    .map((visit) => ({
      ...visit,
      entries: visit.entries.flatMap((entry): TimelineEntry[] => {
        if (entry.kind !== "conversation") return [entry];
        const exchanges = entry.exchanges.filter((x) => isSignificantNode(x.answer));
        if (!exchanges.length) return [];
        const omitted = entry.exchanges.length - exchanges.length;
        return [{ ...entry, exchanges, ...(omitted && { omitted }) }];
      }),
    }))
    .filter((visit) => visit.entries.length > 0);
  return { ...journal, visits };
}
