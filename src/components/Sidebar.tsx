import { type ReactNode, useDeferredValue, useEffect, useRef, useState } from "react";
import { useAtlas } from "../data/atlas.ts";
import { href, useRoute } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import type { DialogEntry } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { StatusMark } from "./Annotations.tsx";
import styles from "./Sidebar.module.css";

type Tab = "quests" | "conversations";

export function Sidebar() {
  const route = useRoute();
  const routeTab: Tab | undefined =
    route.view === "dialog" ? "conversations" : route.view === "quest" ? "quests" : undefined;
  const activeId = route.view === "quest" || route.view === "dialog" ? route.id : undefined;
  const [tab, setTab] = useState<Tab>(routeTab ?? "quests");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const listRef = useRef<HTMLDivElement>(null);

  // Landing on another quest or conversation (e.g. through a link) shows it in the list; a tab
  // picked by hand stays put until then.
  const [shownFor, setShownFor] = useState(activeId);
  if (shownFor !== activeId) {
    setShownFor(activeId);
    if (routeTab) setTab(routeTab);
  }

  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector("[aria-current=page]");
    if (!list || !item) return;
    // Scroll the list only: scrollIntoView would also move the page on narrow screens.
    const box = list.getBoundingClientRect();
    const at = item.getBoundingClientRect();
    if (at.top < box.top || at.bottom > box.bottom) {
      list.scrollTop += at.top - box.top - box.height / 3;
    }
  }, [activeId, tab]);

  return (
    <nav className={styles.sidebar} aria-label="Quests and conversations">
      <div className={styles.tabs}>
        <button type="button" aria-pressed={tab === "quests"} onClick={() => setTab("quests")}>
          Quests
        </button>
        <button
          type="button"
          aria-pressed={tab === "conversations"}
          onClick={() => setTab("conversations")}
        >
          Conversations
        </button>
      </div>
      <input
        className={styles.search}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={tab === "quests" ? "Filter quests" : "Filter by name or speaker"}
        aria-label={tab === "quests" ? "Filter quests" : "Filter conversations"}
      />
      <div
        ref={listRef}
        className={styles.list}
        data-stale={query.trim().toLowerCase() !== deferredQuery || undefined}
      >
        {tab === "quests" ? (
          <QuestList query={deferredQuery} activeId={activeId} />
        ) : (
          <ConversationList query={deferredQuery} activeId={activeId} />
        )}
      </div>
    </nav>
  );
}

interface GroupProps {
  name: string;
  total: number;
  /** How many the loaded save has met; without a save only the total shows. */
  seen?: number;
  open: boolean;
  children: ReactNode;
}

/** A collapsible group of the list, open while filtering or when it holds the current page. */
function Group({ name, total, seen, open, children }: GroupProps) {
  return (
    <details className={styles.group} open={open || undefined}>
      <summary className={styles.groupTitle}>
        {name}
        <span className={styles.count}>{seen === undefined ? total : `${seen} of ${total}`}</span>
      </summary>
      <ul>{children}</ul>
    </details>
  );
}

function QuestList({ query, activeId }: { query: string; activeId?: string }) {
  const atlas = useAtlas();
  const { save } = useSave();
  // Quests without a title are internal bookkeeping the journal never shows.
  const byGroup = Map.groupBy(
    atlas.quests.filter((q) => q.title && (!query || q.title.toLowerCase().includes(query))),
    (q) => q.group,
  );
  if (!byGroup.size) return <p className={styles.empty}>No quest matches “{query}”.</p>;

  return atlas.groups.map((group) => {
    const quests = byGroup.get(group.id);
    if (!quests) return null;
    return (
      <Group
        key={group.id}
        name={group.name}
        total={quests.length}
        seen={save ? quests.filter((q) => save.quests.has(q.id)).length : undefined}
        open={!!query || quests.some((q) => q.id === activeId)}
      >
        {quests.map((q) => (
          <li key={q.id}>
            <a
              href={href.quest(q.id)}
              className={styles.item}
              aria-current={q.id === activeId ? "page" : undefined}
            >
              <StatusMark state={save?.quests.get(q.id)} />
              <Spoiler seen={!!save?.quests.has(q.id)}>{q.title}</Spoiler>
            </a>
          </li>
        ))}
      </Group>
    );
  });
}

function matches(d: DialogEntry, query: string): boolean {
  return (
    !query ||
    d.name.toLowerCase().includes(query) ||
    d.speakers.some((s) => s.toLowerCase().includes(query))
  );
}

function ConversationList({ query, activeId }: { query: string; activeId?: string }) {
  const atlas = useAtlas();
  const { save } = useSave();
  const byCategory = Map.groupBy(
    Object.values(atlas.dialogs).filter((d) => matches(d, query)),
    (d) => d.category,
  );
  if (!byCategory.size) return <p className={styles.empty}>No conversation matches “{query}”.</p>;

  return atlas.categories.map((category) => {
    const dialogs = (byCategory.get(category.id) ?? []).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    if (!dialogs.length) return null;
    return (
      <Group
        key={category.id}
        name={category.name}
        total={dialogs.length}
        seen={save ? dialogs.filter((d) => save.dialogs.has(d.id)).length : undefined}
        open={!!query || dialogs.some((d) => d.id === activeId)}
      >
        {dialogs.map((d) => (
          <li key={d.id}>
            <a
              href={href.dialog(d.id)}
              className={styles.item}
              aria-current={d.id === activeId ? "page" : undefined}
            >
              <span
                className={styles.had}
                data-had={save?.dialogs.has(d.id) || undefined}
                aria-hidden
              />
              <Spoiler seen={!!save?.dialogs.has(d.id)}>{d.name}</Spoiler>
            </a>
          </li>
        ))}
      </Group>
    );
  });
}
