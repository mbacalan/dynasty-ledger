import { join } from "node:path";

const gameDir =
  process.env.RT_GAME_DIR ?? "/mnt/d/Games/Steam/steamapps/common/Warhammer 40,000 Rogue Trader";
// English only, by decision: other game languages aren't supported (achievement names are English too).
const locale = "enGB";
const root = join(import.meta.dirname, "..", "..");

export const config = {
  gameDir,
  locale,
  templateTar: join(gameDir, "Modding", "WhRtModificationTemplate.tar"),
  versionFile: join(gameDir, "WH40KRT_Data", "StreamingAssets", "Version.info"),
  localizationFile: join(
    gameDir,
    "WH40KRT_Data",
    "StreamingAssets",
    "Localization",
    `${locale}.json`,
  ),
  cacheFile: join(root, ".cache", "blueprints.json.gz"),
  outDir: join(root, "src", "generated"),
  blueprintPrefix: "WhRtModificationTemplate/Blueprints/",
};
