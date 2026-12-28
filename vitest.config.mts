import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@/generated-types/queries": fileURLToPath(
        new URL("./src/__mocks__/queries.ts", import.meta.url),
      ),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
    dedupe: ["vue"],
  },
  test: {
    setupFiles: "./vitestSetup.ts",
    testTimeout: 30000,
    hookTimeout: 30000,
    silent: "passed-only",
    environment: "jsdom",
    // Node 25+ defines its own (undefined) localStorage, which hides the one from jsdom.
    execArgv: ["--no-experimental-webstorage"],
    deps: {
      optimizer: {
        web: {
          include: ["@/generated-types/queries"],
        },
      },
    },
  },
});
