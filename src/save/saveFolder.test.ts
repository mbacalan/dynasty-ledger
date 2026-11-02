import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { newestSave, SETTLE_MS, shouldRead, type Stamp } from "./saveFolder.ts";

const save = (lastModified: number, size = 6_000_000, name = "Manual_1.zks"): Stamp => ({
  name,
  size,
  lastModified,
});

describe("shouldRead", () => {
  const written = 1_000_000;
  const settled = written + SETTLE_MS;

  it("reads a new save that looked the same last time and has settled", () => {
    expect(shouldRead(save(written), save(written), undefined, settled)).toBe(true);
  });

  it("waits on the first sight of a save, however old it is", () => {
    expect(shouldRead(save(written), undefined, undefined, settled + 60_000)).toBe(false);
  });

  it("waits while the save may still be being written", () => {
    expect(shouldRead(save(written), save(written), undefined, settled - 1)).toBe(false);
  });

  it("waits when the save changed since the last look", () => {
    expect(shouldRead(save(written, 7_000_000), save(written), undefined, settled)).toBe(false);
    expect(shouldRead(save(written + 10), save(written), undefined, settled + 10)).toBe(false);
    expect(
      shouldRead(save(written, undefined, "Quick.zks"), save(written), undefined, settled),
    ).toBe(false);
  });

  it("never reads the same version twice, even after a failed read", () => {
    expect(shouldRead(save(written), save(written), save(written), settled)).toBe(false);
  });

  it("reads a newer version of a save it already read", () => {
    expect(
      shouldRead(save(written + 9000), save(written + 9000), save(written), settled + 9000),
    ).toBe(true);
  });

  it("does nothing without a save", () => {
    expect(shouldRead(undefined, undefined, undefined, settled)).toBe(false);
  });
});

describe("newestSave", () => {
  // Node has no File System Access API: a stand-in folder of handles that only list and stat.
  class FakeFileHandle {
    readonly kind = "file";
    readonly name: string;
    readonly modified: number;
    constructor(name: string, modified: number) {
      this.name = name;
      this.modified = modified;
    }
    getFile() {
      return Promise.resolve(new File(["x"], this.name, { lastModified: this.modified }));
    }
  }
  const folder = (...entries: object[]) =>
    ({
      async *values() {
        yield* entries;
      },
    }) as unknown as FileSystemDirectoryHandle;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("picks the most recently written save, ignoring other files and folders", async () => {
    vi.stubGlobal("FileSystemFileHandle", FakeFileHandle);
    const found = await newestSave(
      folder(
        new FakeFileHandle("Manual_1.zks", 100),
        new FakeFileHandle("Quick_2.ZKS", 300),
        new FakeFileHandle("notes.txt", 900),
        { kind: "directory", name: "Backups.zks" },
        new FakeFileHandle("Auto_3.zks", 200),
      ),
    );
    expect(found?.name).toBe("Quick_2.ZKS");
  });

  it("skips a save deleted between listing the folder and looking at it", async () => {
    vi.stubGlobal("FileSystemFileHandle", FakeFileHandle);
    const gone = new FakeFileHandle("Auto_9.zks", 999);
    gone.getFile = () => Promise.reject(new DOMException("gone", "NotFoundError"));
    const found = await newestSave(folder(gone, new FakeFileHandle("Manual_1.zks", 100)));
    expect(found?.name).toBe("Manual_1.zks");
  });

  it("finds nothing in a folder without saves", async () => {
    vi.stubGlobal("FileSystemFileHandle", FakeFileHandle);
    expect(await newestSave(folder(new FakeFileHandle("readme.txt", 5)))).toBeUndefined();
  });
});
