import type { ReactNode } from "react";
import { useAtlas } from "../data/atlas.ts";
import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import type { Id, NodeLink } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";

/** A conversation's name, linking to one of its lines. Blurred until the save has had it. */
export function ConversationLink({ link }: { link: NodeLink }) {
  const { dialogs } = useAtlas();
  const { save } = useSave();
  return (
    <a href={href.dialog(link.dialog, link.node)}>
      <Spoiler seen={!!save?.dialogs.has(link.dialog)}>
        {dialogs[link.dialog]?.name ?? "a conversation"}
      </Spoiler>
    </a>
  );
}

export function QuestLink({ id, objective }: { id: Id; objective?: Id }) {
  const { quests } = useAtlas();
  const { save } = useSave();
  const quest = quests.find((q) => q.id === id);
  return (
    <a href={href.quest(id, objective)}>
      <Spoiler seen={!!save?.quests.has(id)}>{quest?.title || "an untitled quest"}</Spoiler>
    </a>
  );
}

/** "A, B and C" with each item rendered by `render`. */
export function Joined<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  return items.map((item, i) => (
    <span key={i}>
      {i > 0 && (i === items.length - 1 ? " and " : ", ")}
      {render(item)}
    </span>
  ));
}
