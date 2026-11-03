/** Random access to a file's bytes. The Node CLI and the browser each provide one. */
export interface ByteSource {
  /** Up to `length` bytes at `offset`; fewer only at the end of the file. */
  read(offset: number, length: number): Promise<Uint8Array>;
}

export interface TarEntry {
  path: string;
  size: number;
  /** Where the entry starts, for progress. */
  offset: number;
  read(): Promise<Uint8Array>;
}

const BLOCK = 512;
// Every read crosses a slow boundary (WSL's 9p mount for the CLI, a Blob slice in the browser).
// Reading through a window turns ~335k header reads into a few thousand, while bodies larger
// than the window are still skipped.
const WINDOW = 4 * 1024 * 1024;

class WindowedReader {
  private buf: Uint8Array = new Uint8Array(0);
  private start = 0;
  private source: ByteSource;

  constructor(source: ByteSource) {
    this.source = source;
  }

  async read(pos: number, size: number): Promise<Uint8Array> {
    if (pos >= this.start && pos + size <= this.start + this.buf.length) {
      return this.buf.subarray(pos - this.start, pos - this.start + size);
    }
    if (size > WINDOW) return this.source.read(pos, size);
    this.start = pos;
    this.buf = await this.source.read(pos, WINDOW);
    return this.buf.subarray(0, Math.min(size, this.buf.length));
  }
}

const utf8 = new TextDecoder();

function cstr(buf: Uint8Array, start: number, len: number): string {
  const end = buf.indexOf(0, start);
  return utf8.decode(buf.subarray(start, end === -1 || end > start + len ? start + len : end));
}

function parseSize(header: Uint8Array): number {
  if (header[124] & 0x80) {
    let n = 0;
    for (let i = 125; i < 136; i++) n = n * 256 + header[i];
    return n;
  }
  return parseInt(cstr(header, 124, 12).trim() || "0", 8);
}

function paxPath(data: Uint8Array): string | null {
  let i = 0;
  while (i < data.length) {
    const sp = data.indexOf(0x20, i);
    if (sp === -1) break;
    const len = parseInt(utf8.decode(data.subarray(i, sp)), 10);
    if (!len) break;
    const rec = utf8.decode(data.subarray(sp + 1, i + len - 1));
    if (rec.startsWith("path=")) return rec.slice(5);
    i += len;
  }
  return null;
}

/** Yields regular files only. Bodies are read lazily, so skipping an entry costs nothing. */
export async function* walkTar(source: ByteSource): AsyncGenerator<TarEntry> {
  const f = new WindowedReader(source);
  let pos = 0;
  let longName: string | null = null;
  let pax: string | null = null;
  while (true) {
    // Copied: the window it points into is replaced by later reads.
    const header = (await f.read(pos, BLOCK)).slice();
    if (header.length < BLOCK || header.every((b) => b === 0)) return;
    const size = parseSize(header);
    const type = String.fromCharCode(header[156] || 0x30);
    const offset = pos;
    const dataPos = pos + BLOCK;
    pos = dataPos + Math.ceil(size / BLOCK) * BLOCK;
    const read = async () => (await f.read(dataPos, size)).slice();

    if (type === "L") {
      longName = cstr(await read(), 0, size);
      continue;
    }
    if (type === "x") {
      pax = paxPath(await read());
      continue;
    }
    if (type === "g") continue;

    let path = pax ?? longName;
    if (!path) {
      const name = cstr(header, 0, 100);
      const prefix = cstr(header, 345, 155);
      path = prefix ? `${prefix}/${name}` : name;
    }
    longName = pax = null;
    if (type === "0" || type === "\0") yield { path, size, offset, read };
  }
}
