import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import type { DialogEntry } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { Tag } from "./Annotations.tsx";
import styles from "./Views.module.css";

export function DialogRow({ entry }: { entry: DialogEntry }) {
  const { save } = useSave();
  const had = !!save?.dialogs.has(entry.id);
  return (
    <li className={styles.dialogRow}>
      <a href={href.dialog(entry.id)} className={styles.dialogName}>
        <Spoiler seen={had}>{entry.name}</Spoiler>
      </a>
      {entry.speakers.length > 0 && (
        <span className={styles.muted}>{entry.speakers.join(", ")}</span>
      )}
      <span className={styles.rowTags}>
        {entry.significant > 0 && (
          <Tag title="Options with consequences: conviction, checks, counters, quests">
            {entry.significant} significant
          </Tag>
        )}
        {had && <Tag tone="picked">Had this conversation</Tag>}
      </span>
    </li>
  );
}
