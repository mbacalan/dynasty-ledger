import { describe, expect, it } from "vite-plus/test";
import { scanBlueprints } from "./scan.ts";
import type { ByteSource } from "./tar.ts";

const encoder = new TextEncoder();
const BLOCK = 512;

/** A tar of JSON files, each a header (name, octal size) and its body padded to whole blocks. */
function tar(files: Record<string, unknown>): ByteSource {
  const records = Object.entries(files).map(([name, json]) => {
    const data = encoder.encode(JSON.stringify(json));
    const out = new Uint8Array(BLOCK + Math.ceil(data.length / BLOCK) * BLOCK);
    out.set(encoder.encode(name), 0);
    out.set(encoder.encode(data.length.toString(8).padStart(11, "0")), 124);
    out[156] = "0".charCodeAt(0);
    out.set(data, BLOCK);
    return out;
  });
  const bytes = new Uint8Array([...records.flatMap((r) => [...r]), ...new Uint8Array(BLOCK * 2)]);
  return { read: (offset, length) => Promise.resolve(bytes.subarray(offset, offset + length)) };
}

const ROOT = "WhRtModificationTemplate";
const cue = {
  AssetId: "0123456789abcdef0123456789abcdef",
  Data: { $type: "abc, BlueprintCue", Text: { m_Key: "key-1", Shared: null } },
};
const string = (key: string, languages: Record<string, string>) => ({
  key,
  languages: Object.entries(languages).map(([locale, text]) => ({ locale, text })),
});

const template = tar({
  [`${ROOT}/Blueprints/World/Cue_1.jbp`]: cue,
  [`${ROOT}/Strings/World/Cue_1_Text.json`]: string("key-1", { ruRU: "Привет", enGB: "Hello" }),
  [`${ROOT}/Strings/World/Cue_2_Text.json`]: string("key-2", { ruRU: "Только" }),
  [`${ROOT}/Assets/Other.json`]: string("key-3", { enGB: "Not a game string" }),
});

describe("scanBlueprints", () => {
  it("reads blueprints, and leaves the template's strings alone unless asked", async () => {
    const blueprints = await scanBlueprints(template);
    expect(blueprints[cue.AssetId]).toMatchObject({ t: "BlueprintCue", p: "World/Cue_1" });
  });

  it("notes blueprints the developers deleted", async () => {
    const gone = { ...cue, AssetId: "f".repeat(32), Meta: { ShadowDeleted: true } };
    const blueprints = await scanBlueprints(
      tar({
        [`${ROOT}/Blueprints/World/Cue_1.jbp`]: { ...cue, Meta: { ShadowDeleted: false } },
        [`${ROOT}/Blueprints/World/Cue_2.jbp`]: gone,
      }),
    );
    expect(blueprints[cue.AssetId].del).toBeUndefined();
    expect(blueprints[gone.AssetId].del).toBe(true);
  });

  it("collects the text of one language from the template's string files", async () => {
    const into = new Map<string, string>();
    const blueprints = await scanBlueprints(template, undefined, { locale: "enGB", into });
    expect(Object.keys(blueprints)).toEqual([cue.AssetId]);
    expect([...into]).toEqual([["key-1", "Hello"]]);
  });
});
