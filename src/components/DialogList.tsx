import { href } from "../routing.ts";
import { useSave } from "../save/saveStore.ts";
import type { DialogEntry } from "../shared/schema.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import { Tag } from "./Annotations.tsx";
import styles from "./DialogList.module.css";

function DialogRow({ entry }: { entry: DialogEntry }) {
  const { save } = useSave();
  const had = !!save?.dialogs.has(entry.id);
  return (
    <li className={styles.row}>
      <a href={href.dialog(entry.id)} className={styles.name}>
        <Spoiler seen={had}>{entry.name}</Spoiler>
      </a>
      {entry.speakers.length > 0 && (
        <span className={styles.speakers}>{entry.speakers.join(", ")}</span>
      )}
      {entry.significant > 0 && (
        <span className={styles.significant}>
          <Tag title="Lines and options with consequences. “How to read this” at the top explains which.">
            {entry.significant} significant
          </Tag>
        </span>
      )}
      {had && (
        <span className={styles.had}>
          <Tag tone="picked">Had this conversation</Tag>
        </span>
      )}
    </li>
  );
}

export function DialogList({ entries }: { entries: DialogEntry[] }) {
  return (
    <ul className={styles.list}>
      {entries.map((entry) => (
        <DialogRow key={entry.id} entry={entry} />
      ))}
    </ul>
  );
}
