import { useSave } from "../save/saveStore.ts";
import { useAtlas } from "./atlas.ts";
import type { Standing } from "./available.ts";

/** What conditions are checked against, or undefined while no save is loaded. */
export function useStanding(): Standing | undefined {
  const { save } = useSave();
  const { convictions } = useAtlas();
  return save ? { save, convictions } : undefined;
}
