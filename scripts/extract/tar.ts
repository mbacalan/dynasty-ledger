import { closeSync, openSync, readSync } from "node:fs";

export interface TarEntry {
  path: string;
  size: number;
  read(): Buffer;
}

const BLOCK = 512;
// The template tar lives on a Windows drive behind WSL's 9p mount, where each
// syscall is expensive. Reading through a window turns ~335k header reads into
// a few thousand, while bodies larger than the window are still skipped by seek.
const WINDOW = 4 * 1024 * 1024;

class WindowedFile {
  private fd: number;
  private buf = Buffer.alloc(WINDOW);
  private start = 0;
  private len = 0;

  constructor(path: string) {
    this.fd = openSync(path, "r");
  }

  read(pos: number, size: number): Buffer {
    if (pos >= this.start && pos + size <= this.start + this.len) {
      return this.buf.subarray(pos - this.start, pos - this.start + size);
    }
    if (size > WINDOW) {
      const out = Buffer.alloc(size);
      readSync(this.fd, out, 0, size, pos);
      return out;
    }
    this.start = pos;
    this.len = readSync(this.fd, this.buf, 0, WINDOW, pos);
    return this.buf.subarray(0, Math.min(size, this.len));
  }

  close() {
    closeSync(this.fd);
  }
}

function cstr(buf: Buffer, start: number, len: number): string {
  const end = buf.indexOf(0, start);
  return buf.toString("utf8", start, end === -1 || end > start + len ? start + len : end);
}

function parseSize(header: Buffer): number {
  if (header[124] & 0x80) {
    let n = 0;
    for (let i = 125; i < 136; i++) n = n * 256 + header[i];
    return n;
  }
  return parseInt(cstr(header, 124, 12).trim() || "0", 8);
}

function paxPath(data: Buffer): string | null {
  let i = 0;
  while (i < data.length) {
    const sp = data.indexOf(0x20, i);
    if (sp === -1) break;
    const len = parseInt(data.toString("utf8", i, sp), 10);
    if (!len) break;
    const rec = data.toString("utf8", sp + 1, i + len - 1);
    if (rec.startsWith("path=")) return rec.slice(5);
    i += len;
  }
  return null;
}

/** Yields regular files only. Bodies are read lazily, so skipping an entry costs nothing. */
export function* walkTar(file: string): Generator<TarEntry> {
  const f = new WindowedFile(file);
  let pos = 0;
  let longName: string | null = null;
  let pax: string | null = null;
  try {
    while (true) {
      const header = Buffer.from(f.read(pos, BLOCK));
      if (header.length < BLOCK || header.every((b) => b === 0)) return;
      const size = parseSize(header);
      const type = String.fromCharCode(header[156] || 0x30);
      const dataPos = pos + BLOCK;
      pos = dataPos + Math.ceil(size / BLOCK) * BLOCK;
      const read = () => Buffer.from(f.read(dataPos, size));

      if (type === "L") {
        longName = cstr(read(), 0, size);
        continue;
      }
      if (type === "x") {
        pax = paxPath(read());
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
      if (type === "0" || type === "\0") yield { path, size, read };
    }
  } finally {
    f.close();
  }
}
