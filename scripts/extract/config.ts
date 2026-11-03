import { join } from "node:path";
import { GAME_FILES, LOCALE } from "../../src/extract/gameFiles.ts";

const gameDir =
  process.env.RT_GAME_DIR ?? "/mnt/d/Games/Steam/steamapps/common/Warhammer 40,000 Rogue Trader";
const root = join(import.meta.dirname, "..", "..");

export const config = {
  gameDir,
  locale: LOCALE,
  templateTar: join(gameDir, ...GAME_FILES.templateTar),
  versionFile: join(gameDir, ...GAME_FILES.versionInfo),
  localizationFile: join(gameDir, ...GAME_FILES.localization),
  cacheFile: join(root, ".cache", "blueprints.json.gz"),
  outDir: join(root, "src", "generated"),
};
