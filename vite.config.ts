import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { plantUmlAssetsPlugin, plantUmlBuildAssetsPlugin } from "./tools/vite-plantuml-assets.mjs";
import { portableViewerPlugin } from "./tools/vite-portable-viewer.mjs";
import { reviewedGrammars } from "./tools/vite-reviewed-grammars.mjs";

// @ts-expect-error process is a nodejs global
const env = process.env;
const host = env.TAURI_DEV_HOST;
const base = env.KMARK_BASE_PATH ?? "./";

function buildId(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return env.GITHUB_SHA?.slice(0, 12) ?? "local";
  }
}

// https://vite.dev/config/
export default defineConfig(async () => ({
  base,
  define: { "import.meta.env.VITE_KMARK_BUILD_ID": JSON.stringify(buildId()) },
  // Browser test Vite servers must not replace the live app's optimized chunks.
  cacheDir: "node_modules/.vite-kmark-app",
  optimizeDeps: { include: ["@codemirror/language-data", "shiki/core", "shiki/engine/oniguruma", "shiki/wasm"] },
  plugins: [react(), reviewedGrammars(), plantUmlAssetsPlugin(), plantUmlBuildAssetsPlugin(), portableViewerPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        help: resolve(__dirname, "help.html"),
        previewCapture: resolve(__dirname, "preview-capture.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("markdown-it") || id.includes("dompurify")) {
            return "markdown";
          }

          return undefined;
        },
      },
    },
  },
  worker: {
    format: "es",
    plugins: () => [reviewedGrammars()],
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
