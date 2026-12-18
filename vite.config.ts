import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins, loadEnv, type Plugin } from "vite-plus";

/**
 * A hash of everything that shapes the extracted data: the extractor and the schema it shares
 * with the app. The hosted site stamps each player's stored atlas with it (`__EXTRACTOR__`) and
 * builds the atlas again when it differs, so a change there can't meet data built before it.
 */
function extractorHash(): string {
  const hash = createHash("sha256");
  for (const folder of ["extract", "shared"]) {
    const dir = join(import.meta.dirname, "src", folder);
    for (const name of readdirSync(dir).sort()) {
      if (name.endsWith(".ts") && !name.endsWith(".test.ts")) {
        hash.update(name).update(readFileSync(join(dir, name)));
      }
    }
  }
  return hash.digest("hex").slice(0, 12);
}

// The hosted site talks to nobody but itself; a build with the Remembrancer (src/features.ts)
// may also reach Anthropic, when the player asks it to write. A page can't set this for the
// dev server, whose hot reload runs inline.
const hostedCsp = (): Plugin => {
  let remembrancer = false;
  return {
    name: "hosted-csp",
    apply: (_, { command, mode }) => command === "build" && mode === "hosted",
    configResolved: (config) => {
      remembrancer = loadEnv(config.mode, config.envDir || config.root).VITE_REMEMBRANCER === "on";
    },
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: {
          "http-equiv": "Content-Security-Policy",
          content: [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self'",
            "img-src 'self' data:",
            `connect-src 'self'${remembrancer ? " https://api.anthropic.com" : ""}`,
          ].join("; "),
        },
        injectTo: "head-prepend",
      },
    ],
  };
};

// https://vite.dev/config/
export default defineConfig({
  define: { __EXTRACTOR__: JSON.stringify(extractorHash()) },
  fmt: {},
  lint: {
    plugins: ["react", "typescript", "oxc"],
    rules: {
      "react/rules-of-hooks": "error",
      "react/only-export-components": [
        "warn",
        {
          allowConstantExport: true,
        },
      ],
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [
      {
        name: "vite-plus",
        specifier: "vite-plus/oxlint-plugin",
      },
    ],
  },
  plugins: lazyPlugins(() => [react(), hostedCsp()]),
  test: {
    // The save-safety test (src/save/readOnly.test.ts) lists every source file with
    // import.meta.glob, which resolves when the test file is transformed. A cached transform
    // would miss files added since, and the guard would pass without checking them.
    fsModuleCache: false,
  },
  build: {
    // Small dialog JSON files would otherwise be base64-inlined into the main
    // chunk via their eager `?url` imports, defeating lazy loading.
    assetsInlineLimit: (file) => (file.includes("/src/generated/") ? false : undefined),
  },
});
