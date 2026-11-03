// English only, by decision: other game languages aren't supported (achievement names are English too).
export const LOCALE = "enGB";

/** What the extractor reads, as path segments below the game's install folder. */
export const GAME_FILES = {
  templateTar: ["Modding", "WhRtModificationTemplate.tar"],
  versionInfo: ["WH40KRT_Data", "StreamingAssets", "Version.info"],
  localization: ["WH40KRT_Data", "StreamingAssets", "Localization", `${LOCALE}.json`],
} as const;
