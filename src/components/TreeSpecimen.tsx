import type { ReactNode } from "react";
import type { Effect } from "../shared/schema.ts";
import { EffectList, SoulSeal, Tag } from "./Annotations.tsx";
import tree from "./DialogTree.module.css";
import page from "./Page.module.css";
import styles from "./TreeSpecimen.module.css";

const SEIZED: Effect[] = [
  { kind: "pf", text: "Profit Factor +1" },
  { kind: "combat", text: "combat starts" },
];

function Option({
  picked,
  text,
  children,
}: {
  picked?: boolean;
  text: string;
  children: ReactNode;
}) {
  return (
    <li>
      <div className={tree.branch}>
        <div className={tree.step} data-kind="answer">
          <div className={tree.answer} data-picked={picked || undefined}>
            <p className={tree.option}>{text}</p>
            {children}
          </div>
        </div>
      </div>
    </li>
  );
}

/**
 * One invented exchange, drawn with the tree's own styles and marks, so the overview shows what
 * a conversation page looks like and can't drift from it. The words are ours, not the game's:
 * the hosted site carries no game text, and a real line could spoil.
 */
export function TreeSpecimen() {
  return (
    <figure className={`${styles.specimen} ${page.bracketed}`}>
      <div className={tree.tree}>
        <div className={tree.step}>
          <p className={tree.line}>
            <span className={tree.speaker}>Seneschal</span>
            “The dockmasters have held three of our haulers at anchor for a week, Lord Captain. They
            ask to be heard.”
          </p>
        </div>
        <ul className={tree.branches}>
          <Option picked text="“Let them speak. I will hear the grievance in full.”">
            <div className={tree.badges}>
              <Tag tone="picked">Your choice</Tag>
              <SoulSeal shift={{ dir: "Hope", value: 5 }} />
            </div>
          </Option>
          <Option text="“They have one hour to release my ships.”">
            <div className={tree.badges}>
              <Tag tone="check">Coercion</Tag>
              <Tag tone="remembered">Remembered later</Tag>
            </div>
          </Option>
          <Option text="“Seize the docks. The Warrant needs no one's leave.”">
            <div className={tree.badges}>
              <SoulSeal shift={{ dir: "Faith", value: 5 }} />
            </div>
            <EffectList effects={SEIZED} />
          </Option>
        </ul>
      </div>
      <figcaption className={styles.caption}>
        An invented exchange, drawn the way the atlas draws every conversation in the game. Each
        option shows what it earns, costs or sets in motion, and which one you picked. “Legend” at
        the top explains every mark.
      </figcaption>
    </figure>
  );
}
