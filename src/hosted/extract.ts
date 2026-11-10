import { build } from "../extract/build.ts";
import { LOCALE } from "../extract/gameFiles.ts";
import { Lookup } from "../extract/lookup.ts";
import { KEEP_SIGNATURE, scanBlueprints } from "../extract/scan.ts";
import type { ByteSource } from "../extract/tar.ts";
import { storeExtracted } from "./dataStore.ts";

export type ExtractProgress =
  | { phase: "reading"; fraction: number; blueprints: number }
  | { phase: "building" }
  | { phase: "saving" };

/** The game's modding template, as the player sees it in the game's folder. */
export const TEMPLATE = String.raw`Modding\WhRtModificationTemplate.tar`;
const ROOT = "WhRtModificationTemplate/";

// A File reads lazily: slicing the 4.4 GB template only reads the bytes asked for.
const blobSource = (file: Blob): ByteSource => ({
  read: async (offset, length) =>
    new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
});

/** Why the file can't be the modding template, or null when it looks like it. */
export async function checkTemplate(file: File): Promise<string | null> {
  // A tar starts with its first entry's path; the template's entries all sit in one folder.
  const start = new TextDecoder().decode(await file.slice(0, 100).arrayBuffer());
  return start.startsWith(ROOT)
    ? null
    : `${file.name} isn't Rogue Trader's modding template. Choose ${TEMPLATE} in the folder the game is installed in.`;
}

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Reads the player's game file and stores the atlas built from it. */
export async function extractAtlas(
  tar: File,
  onProgress: (progress: ExtractProgress) => void,
): Promise<void> {
  const started = performance.now();
  onProgress({ phase: "reading", fraction: 0, blueprints: 0 });
  const strings = new Map<string, string>();
  const blueprints = await scanBlueprints(
    blobSource(tar),
    (offset, count) =>
      onProgress({ phase: "reading", fraction: offset / tar.size, blueprints: count }),
    { locale: LOCALE, into: strings },
  );

  // Building takes a few seconds of solid work; let the page say so first.
  onProgress({ phase: "building" });
  await nextFrame();
  const cache = {
    // The game's version isn't in the template, only in a file beside the game.
    source: {
      tarSize: tar.size,
      tarMtime: tar.lastModified,
      gameVersion: "unknown",
      keep: KEEP_SIGNATURE,
    },
    scannedAt: new Date().toISOString(),
    blueprints,
  };
  const data = build(cache, new Lookup(cache, strings), LOCALE);
  if (!data.dialogs.length) {
    throw new Error(`No conversations were found in ${tar.name}. Is it the game's ${TEMPLATE}?`);
  }

  onProgress({ phase: "saving" });
  await nextFrame();
  await storeExtracted(data, {
    file: tar.name,
    tarSize: tar.size,
    tarMtime: tar.lastModified,
    extractor: __EXTRACTOR__,
    extractedAt: new Date().toISOString(),
    seconds: Math.round((performance.now() - started) / 1000),
  });
  // Asks the browser not to clear the atlas when disk space runs low. Browsers may say no.
  void navigator.storage?.persist?.().catch(() => false);
}
