// Exercise the actual distributed worker, including its lazy chunks and the
// non-worker kMark parser. No network beyond the loopback asset server.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { preview } from "vite";

const catalogue = JSON.parse(readFileSync("src/features/code/languages.json", "utf8"));
const outDir = resolve(process.argv[2] ?? "dist");
const workers = readdirSync(join(outDir, "assets")).filter(name => /^highlightWorker-.*\.js$/u.test(name));
assert.equal(workers.length, 1);
const server = await preview({ configFile: false, build: { outDir }, preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch();
try {
  const url = server.resolvedUrls.local[0];
  const context = await browser.newContext();
  const external = [];
  await context.route("**/*", route => {
    const request = new URL(route.request().url());
    if (request.origin === new URL(url).origin) return route.continue();
    external.push(request.origin);
    return route.abort();
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__KMARK_CAPTURE_CONTENT__ = "~~~kmark\nfont(size:12pt) color:#123456\n~~~";
  });
  await page.goto(url + "preview-capture.html");
  await page.locator('html[data-ready="true"] pre .kmark-code-number').first().waitFor();
  const results = await page.evaluate(async ({ catalogue, workerPath }) => {
    const worker = new Worker(workerPath, { type: "module" });
    const failures = [];
    let checked = 1;
    try {
      const source = '# note\n// example\nif (true) { return 123; }\nSELECT a FROM b;\n<div id="x">value</div>';
      for (const { id, cmName, engine } of catalogue) {
        if (id === "kmark") continue;
        const response = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("No response for " + id)), 15000);
          worker.onmessage = e => { clearTimeout(timer); resolve(e.data); };
          worker.onerror = e => { clearTimeout(timer); reject(new Error(id + " " + e.message)); };
          worker.postMessage({ language: id, source, cmName: engine === "codemirror" ? cmName : undefined });
        });
        if (response.failed || !Array.isArray(response.tokens)) failures.push(id);
        checked++;
      }
      return { failures, checked };
    } finally {
      worker.terminate();
    }
  }, { catalogue, workerPath: url + "assets/" + workers[0] });
  assert.deepEqual(results.failures, []);
  assert.equal(results.checked, 308);
  const editor = await context.newPage();
  await editor.goto(url);
  await editor.locator(".kmark-tools__menu").click();
  await editor.locator('[data-menu-tab="help"]').click();
  await editor.locator(".menu-licenses").click();
  const dialog = editor.locator("dialog.license-dialog[open]");
  const select = dialog.locator(".license-dialog__documents");
  const index = JSON.parse(readFileSync(join(outDir, "licenses", "index.json"), "utf8"));
  await dialog.locator("pre").waitFor();
  assert.deepEqual(await select.locator("option").evaluateAll(items => items.map(el => el.value)),
    index.files.map(entry => entry.file));
  for (const { file } of index.files) {
    await select.selectOption(file);
    const actual = await dialog.locator("pre").textContent();
    const expected = readFileSync(join(outDir, "licenses", file), "utf8");
    assert.ok(actual.replaceAll("\r\n", "\n") === expected.replaceAll("\r\n", "\n"), "Notice mismatch: " + file);
  }
  assert.deepEqual(external, []);
  console.log("Production assets loaded for all 308 languages and " + index.files.length + " complete notices, no external requests.");
} finally {
  await browser.close();
  await server.close();
}
