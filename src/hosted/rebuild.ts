import { readStored, writeStored } from "../storage.ts";

// Building the atlas again needs the player to choose the game file, on the setup screen. The
// wish lives for this tab only, so closing the tab drops it.
const KEY = "rt-atlas:rebuild";

export const rebuildAsked = () => readStored(KEY, () => true, "session") ?? false;

export const askRebuild = (asked: boolean) => writeStored(KEY, asked ? "1" : null, "session");
