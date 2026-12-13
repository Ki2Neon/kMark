import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { playwright } from "@vitest/browser-playwright";
import { firefox, webkit } from "playwright";
import { defineConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";
import type { PortableExportRequest } from "../../src/contracts/generated";
import { plantUmlAssetsPlugin } from "../../tools/vite-plantuml-assets.mjs";
import { portableViewerPlugin } from "../../tools/vite-portable-viewer.mjs";
import { reviewedGrammars } from "../../tools/vite-reviewed-grammars.mjs";
import { verifyOffline } from "./verifyOffline";

// Run the production Rust pipeline on both sides of the web renderer.
const portableFixture: BrowserCommand<[input: string | PortableExportRequest]> = async (context, input) => {
  const root = await mkdtemp(join(tmpdir(), "kmark-portable-"));
  try {
    if (typeof input === "string") {
      await writeFile(join(root, "document.md"), input);
    } else {
      await writeFile(join(root, "request.json"), JSON.stringify(input));
    }
    // A cross-browser run may reuse the test executable from cargo test --no-run.
    const binary = process.env.KMARK_PORTABLE_TEST_BINARY;
    const filter = ["portable_export::offline_fixture::portable_browser_fixture", "--exact", "--ignored", "--nocapture"];
    const result = await promisify(execFile)(
      binary ?? "cargo",
      binary ? filter : ["test", "-p", "kmark", "--lib", "--", ...filter],
      { windowsHide: true, env: { ...process.env, KMARK_PORTABLE_FIXTURE_DIR: root } },
    );
    assert.match(result.stdout, /1 passed/u);
    if (typeof input === "string") return await readFile(join(root, "body.html"), "utf8");
    const browser = context.page.context().browser();
    assert.ok(browser);
    const moved = join(root, "配布先", "report.html");
    await mkdir(join(root, "配布先"));
    await rename(join(root, "portable.html"), moved);
    // Always author with Chromium as on WebView2. Only the reader needs to
    // support opening an exported document in other browsers.
    const reader = target === "firefox" || target === "webkit"
      ? await ({ firefox, webkit })[target].launch({ headless: true })
      : browser;
    try {
      const report = await verifyOffline(reader, pathToFileURL(moved).href);
      console.info(report);
      return report;
    } finally {
      if (reader !== browser) await reader.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
};

const target = process.env.KMARK_PORTABLE_BROWSER;
const channel = target === "msedge" ? "msedge" : "chromium";

export default defineConfig({
  cacheDir: "node_modules/.vite-kmark-portable-tests",
  optimizeDeps: {
    include: [
      "react", "mermaid", "@codemirror/language-data", "@lezer/highlight",
      "shiki/core", "shiki/engine/oniguruma", "shiki/wasm",
    ],
  },
  worker: { format: "es" },
  plugins: [reviewedGrammars(), plantUmlAssetsPlugin(), portableViewerPlugin()],
  test: {
    include: ["tests/portable-export/*.browser.test.ts"],
    testTimeout: 600_000,
    browser: {
      enabled: true,
      provider: playwright({ launchOptions: { channel } }),
      instances: [{ browser: "chromium" }],
      headless: true,
      commands: { portableFixture },
      screenshotDirectory: "artifacts/browser/screenshots",
    },
  },
});
