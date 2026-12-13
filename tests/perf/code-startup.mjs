// Run against a production build. Block all non-local requests and measure
// the editor in a new profile. Heap figures exclude worker isolates and DOM.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { preview } from "vite";

const assets = "dist/assets";
const files = new Set(readdirSync(assets));
const entry = [...files].find(name => /^highlightWorker-.*\.js$/u.test(name));
assert.ok(entry, "Run pnpm build:web first");
const workerFiles = new Set();
function visit(name) {
  if (workerFiles.has(name)) return;
  workerFiles.add(name);
  const js = readFileSync(join(assets, name), "utf8");
  for (const [, child] of js.matchAll(/["']\.\/([^"']+\.js)["']/gu)) {
    if (files.has(child)) visit(child);
  }
}
visit(entry);
const workerBytes = [...workerFiles].reduce((sum, name) => sum + statSync(join(assets, name)).size, 0);
const server = await preview({ configFile: false, preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  const url = server.resolvedUrls.local[0];
  const external = [];
  const requested = new Set();
  await page.context().route("**/*", route => {
    const target = new URL(route.request().url());
    if (target.origin !== new URL(url).origin) {
      external.push(target.origin);
      return route.abort();
    }
    requested.add(target.pathname.split("/").at(-1));
    return route.continue();
  });
  const session = await page.context().newCDPSession(page);
  async function heapBytes() {
    await session.send("HeapProfiler.collectGarbage");
    return (await session.send("Runtime.getHeapUsage")).usedSize;
  }
  const editor = page.locator(".cm-content").first();
  const start = performance.now();
  await page.goto(url);
  await editor.waitFor();
  const startupMs = Math.round(performance.now() - start);
  const initialHeapBytes = await heapBytes();
  assert.equal(requested.has(entry), false, "Empty document should not load syntax worker");
  await editor.click();
  await page.keyboard.press("Control+a");
  const blocks = 100;
  const source = Array.from({ length: blocks }, (_, i) => [
    "~~~ts",
    ...Array.from({ length: 20 }, (_, j) => "const item" + i + "_" + j + " = " + j + "; // example"),
    "~~~",
  ].join("\n")).join("\n\n");
  const pasted = performance.now();
  // Exercise CodeMirror's real paste handler. CDP insertText on multiline
  // content builds thousands of native DOM paragraphs before the editor
  // receives an input event and does not exercise the paste path.
  await editor.evaluate((element, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData });
    if (element.dispatchEvent(event)) throw new Error("Editor did not handle paste");
  }, source);
  await page.keyboard.press("Control+Home");
  await editor.locator(".kmark-code-keyword").first().waitFor();
  const editColorMs = Math.round(performance.now() - pasted);
  const preview = page.locator(".section--preview code.language-ts");
  await preview.nth(blocks - 1).locator(".kmark-code-keyword").first().waitFor({ state: "attached" });
  const previewColorMs = Math.round(performance.now() - pasted);
  assert.ok(requested.has(entry));
  const fullHeapBytes = await heapBytes();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  const samples = [];
  for (let i = 0; i < 30; i++) {
    const before = performance.now();
    await page.keyboard.insertText("x");
    samples.push(performance.now() - before);
  }
  samples.sort((a, b) => a - b);
  await preview.first().getByText("x".repeat(30), { exact: false }).first().waitFor({ state: "attached" });
  assert.deepEqual(external, []);
  console.log("KMARK_PERF " + JSON.stringify({
    schemaVersion: 1, benchmark: "code-startup", environment: "chromium-headless",
    workerBytes, workerFiles: workerFiles.size, startupMs, initialHeapBytes,
    blocks, length: source.length, editColorMs, previewColorMs, fullHeapBytes,
    inputMedianMs: +samples[15].toFixed(2), inputP95Ms: +samples[28].toFixed(2),
  }));
} finally {
  await browser.close();
  await server.close();
}
