import { describe, expect, it } from "vite-plus/test";
import { type ByteSource, walkTar } from "./tar.ts";

const encoder = new TextEncoder();
const BLOCK = 512;

/** One tar record: a header (name, octal size, type) and its body padded to whole blocks. */
function record(name: string, body: string, type = "0", prefix = ""): Uint8Array {
  const data = encoder.encode(body);
  const out = new Uint8Array(BLOCK + Math.ceil(data.length / BLOCK) * BLOCK);
  out.set(encoder.encode(name.slice(0, 100)), 0);
  out.set(encoder.encode(data.length.toString(8).padStart(11, "0")), 124);
  out[156] = type.charCodeAt(0);
  out.set(encoder.encode(prefix), 345);
  out.set(data, BLOCK);
  return out;
}

function tar(...records: Uint8Array[]): ByteSource {
  const bytes = new Uint8Array([...records.flatMap((r) => [...r]), ...new Uint8Array(BLOCK * 2)]);
  return { read: (offset, length) => Promise.resolve(bytes.subarray(offset, offset + length)) };
}

async function entries(source: ByteSource) {
  const out: Array<[string, string]> = [];
  for await (const entry of walkTar(source)) {
    out.push([entry.path, new TextDecoder().decode(await entry.read())]);
  }
  return out;
}

describe("walkTar", () => {
  it("reads regular files with their names and bodies", async () => {
    expect(await entries(tar(record("a.jbp", "first"), record("b.jbp", "x".repeat(700))))).toEqual([
      ["a.jbp", "first"],
      ["b.jbp", "x".repeat(700)],
    ]);
  });

  it("joins the ustar prefix, and takes GNU long names and PAX paths", async () => {
    const long = `Blueprints/${"Deep/".repeat(30)}Cue.jbp`;
    expect(
      await entries(
        tar(
          record("Cue.jbp", "one", "0", "WhRtModificationTemplate/Blueprints"),
          record("././@LongLink", long, "L"),
          record("ignored", "two"),
          record("PaxHeader", `${`path=pax/Answer.jbp`.length + 4} path=pax/Answer.jbp\n`, "x"),
          record("ignored", "three"),
        ),
      ),
    ).toEqual([
      ["WhRtModificationTemplate/Blueprints/Cue.jbp", "one"],
      [long, "two"],
      ["pax/Answer.jbp", "three"],
    ]);
  });

  it("skips directories", async () => {
    expect(await entries(tar(record("Blueprints/", "", "5"), record("a.jbp", "a")))).toEqual([
      ["a.jbp", "a"],
    ]);
  });
});
