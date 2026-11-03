import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  gameVersionOf,
  KEEP_SIGNATURE,
  type ScanCache,
  scanBlueprints,
} from "../../src/extract/scan.ts";
import type { ByteSource } from "../../src/extract/tar.ts";
import { config } from "./config.ts";

/** Synchronous reads under an async face: the walk awaits, Node doesn't need to. */
function fileSource(fd: number): ByteSource {
  return {
    read: (offset, length) => {
      const out = new Uint8Array(length);
      const n = readSync(fd, out, 0, length, offset);
      return Promise.resolve(n === length ? out : out.subarray(0, n));
    },
  };
}

function gameVersion(): string {
  try {
    return gameVersionOf(readFileSync(config.versionFile, "utf8"));
  } catch {
    return "unknown";
  }
}

async function scan(): Promise<ScanCache> {
  const started = Date.now();
  const fd = openSync(config.templateTar, "r");
  try {
    let last = 0;
    const blueprints = await scanBlueprints(fileSource(fd), (_, files) => {
      if (files - last >= 20000) {
        last = files;
        console.log(`  scanned ${files} blueprints…`);
      }
    });
    const tar = statSync(config.templateTar);
    const count = Object.keys(blueprints).length;
    console.log(`  ${count} blueprints in ${((Date.now() - started) / 1000).toFixed(0)}s`);
    return {
      source: {
        tarSize: tar.size,
        tarMtime: tar.mtimeMs,
        gameVersion: gameVersion(),
        keep: KEEP_SIGNATURE,
      },
      scannedAt: new Date().toISOString(),
      blueprints,
    };
  } finally {
    closeSync(fd);
  }
}

/**
 * Rescans only when forced, when the game's modding template changed (e.g. after a patch), or
 * when KEEP_DATA or NAME_FIELDS changed, since the cache would lack the new data.
 */
export async function loadOrScan(force: boolean): Promise<ScanCache> {
  if (!force && existsSync(config.cacheFile)) {
    const cache = JSON.parse(
      gunzipSync(readFileSync(config.cacheFile)).toString("utf8"),
    ) as ScanCache;
    const tar = statSync(config.templateTar);
    const sameTar = cache.source.tarSize === tar.size && cache.source.tarMtime === tar.mtimeMs;
    if (sameTar && cache.source.keep === KEEP_SIGNATURE) return cache;
    console.log(
      sameTar
        ? "Kept blueprint data changed since last scan, rescanning."
        : "Modding template changed since last scan, rescanning.",
    );
  }
  console.log(`Scanning ${config.templateTar}`);
  const cache = await scan();
  mkdirSync(dirname(config.cacheFile), { recursive: true });
  writeFileSync(config.cacheFile, gzipSync(JSON.stringify(cache)));
  return cache;
}
