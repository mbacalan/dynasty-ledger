import { describe, expect, it } from "vite-plus/test";

// Players' saves must never be at risk: no code may hold an API that writes, moves or deletes
// files, or asks for write access. The folder is opened read-only (saveFolder.ts), and this keeps
// it that way. IndexedDB's own "readwrite" transactions (remembering the folder) are not matched.
const FORBIDDEN = [
  /createWritable/,
  /createSyncAccessHandle/,
  /removeEntry/,
  /FileSystemWritableFileStream/,
  /showSaveFilePicker/,
  /\.move\(/,
  /mode:\s*["']readwrite["']/,
];

const sources = import.meta.glob<string>(
  ["/src/**/*.{ts,tsx}", "!/src/generated/**", "!/src/**/*.test.ts"],
  { query: "?raw", import: "default", eager: true },
);

describe("save safety", () => {
  it("scans the app's sources", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
    expect(Object.keys(sources)).toContain("/src/save/saveFolder.ts");
  });

  it("never uses an API that could change a file", () => {
    const hits = Object.entries(sources).flatMap(([path, text]) =>
      FORBIDDEN.filter((pattern) => pattern.test(text)).map((pattern) => `${path}: ${pattern}`),
    );
    expect(hits).toEqual([]);
  });
});
