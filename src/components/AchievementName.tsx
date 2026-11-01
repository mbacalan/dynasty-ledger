import { useAtlas } from "../data/atlas.ts";
import { useSave } from "../save/saveStore.ts";
import { Spoiler } from "../spoilers/Spoiler.tsx";
import styles from "./Annotations.module.css";

/** Quoted achievement name; hidden achievements stay blurred until earned, as on Steam. */
export function AchievementName({ id }: { id: string }) {
  const achievement = useAtlas().achievementById.get(id);
  const { save } = useSave();
  if (!achievement) return null;
  const earned = !!save?.achievements.get(id)?.unlocked;
  return (
    <>
      “<Spoiler seen={!achievement.hidden || earned}>{achievement.name}</Spoiler>”
      {earned && <span className={styles.earned}> earned</span>}
    </>
  );
}
