import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

// https://vite.dev/config/
export default defineConfig({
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
  plugins: lazyPlugins(() => [react()]),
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
