const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function findEndOfCentralDirectory(view: DataView): number {
  // The EOCD record is at least 22 bytes and may be followed by a comment of up to 64 KiB.
  const min = Math.max(0, view.byteLength - 22 - 0xffff);
  for (let i = view.byteLength - 22; i >= min; i--) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) return i;
  }
  throw new Error("Not a zip archive (no end of central directory found).");
}

async function inflate(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).arrayBuffer();
}

/** Reads the named entries of a zip file. Missing entries are absent from the result. */
export async function readZipEntries(file: Blob, names: string[]): Promise<Map<string, string>> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const eocd = findEndOfCentralDirectory(view);
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (offset === 0xffffffff) throw new Error("Zip64 archives are not supported.");

  const decoder = new TextDecoder();
  const wanted = new Set(names);
  const result = new Map<string, string>();

  for (let i = 0; i < count && wanted.size; i++) {
    if (view.getUint32(offset, true) !== CENTRAL_SIGNATURE)
      throw new Error("Corrupt zip central directory.");
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (!wanted.delete(name)) continue;

    if (view.getUint32(localOffset, true) !== LOCAL_SIGNATURE)
      throw new Error(`Corrupt zip entry ${name}.`);
    // Local header name/extra lengths can differ from the central directory's copy.
    const dataStart =
      localOffset +
      30 +
      view.getUint16(localOffset + 26, true) +
      view.getUint16(localOffset + 28, true);
    const raw = new Uint8Array(buffer, dataStart, compressedSize);
    if (method !== 0 && method !== 8)
      throw new Error(`Unsupported compression method ${method} for ${name}.`);
    const bytes = method === 0 ? raw : new Uint8Array(await inflate(raw));
    result.set(name, decoder.decode(bytes).replace(/^﻿/, ""));
  }
  return result;
}
