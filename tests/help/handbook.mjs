// Run against the production bundle so missing handbook chunks or images fail CI.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  configFile: false,
  build: { outDir: process.argv[2] || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({ headless: true });
try {
  const base = server.resolvedUrls.local[0];
  const context = await browser.newContext({ viewport: { width: 1440, height: 880 } });
  const errors = [];
  const unexpected = [];
  context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.protocol !== "http:" && url.protocol !== "https:") return route.continue();
    if (url.origin === new URL(base).origin) return route.continue();
    unexpected.push(url.origin);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(base);
  const menu = page.locator(".kmark-tools__menu");
  const editor = page.locator(".cm-content");
  const sidebar = page.locator(".editor-shell__sidebar");
  await menu.waitFor();
  assert.equal(await page.locator(".kmark-tools button").first().evaluate(b => b.classList.contains("kmark-tools__menu")), true);
  await editor.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("Alpha Omega");
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
  await menu.click();
  await sidebar.locator('[data-menu-tab="settings"]').click();
  for (const [key, name] of [["zh", "简体中文"], ["ko", "한국어"], ["vi", "Tiếng Việt"], ["ja", "日本語"], ["en", "English"]]) {
    await sidebar.locator(".menu-language select").selectOption(key);
    await page.locator("html[lang|=" + key + "]").waitFor();
    assert.equal(await sidebar.locator(".menu-language option:checked").textContent(), name);
    assert.equal(await editor.textContent(), "Alpha Omega");
    for (const tab of ["actions", "help", "settings"]) {
      await sidebar.locator(`[data-menu-tab="${tab}"]`).click();
      if (key !== "ja") assert.doesNotMatch(await sidebar.innerText(), /[ぁ-んァ-ン]/u);
    }
  }
  await page.keyboard.press("Escape");
  await sidebar.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => getSelection().toString()), "Alpha Omega");
  const popup = page.waitForEvent("popup");
  await page.keyboard.press("F2");
  await page.keyboard.press("h");
  const guide = await popup;
  const insert = guide.locator('[data-help-insert="start:0"]:enabled');
  await insert.waitFor({ timeout: 12000 });
  assert.equal(await guide.locator(".help-screen").getAttribute("lang"), "en");
  await insert.click();
  await page.waitForFunction(() => document.querySelector(".cm-content")?.textContent.startsWith("Alpha Omega#"));
  await page.bringToFront();
  await editor.focus();
  await page.keyboard.press("Control+z");
  await page.waitForFunction(() => document.querySelector(".cm-content")?.textContent === "Alpha Omega");
  await guide.bringToFront();
  await guide.locator("[data-help-search]").fill("font_size");
  await guide.locator('.help-results [data-help-link="param.font_size"]').click();
  for (const key of ["ja", "zh", "ko", "vi", "en"]) {
    await guide.locator('[data-help-language="' + key + '"]').click();
    await guide.locator('.help-screen[lang="' + key + '"] [data-help-topic="param.font_size"]').waitFor();
  }
  await page.bringToFront();
  await editor.focus();
  await page.keyboard.press("F2");
  await page.keyboard.press("k");
  const dialog = page.locator(".shortcut-dialog");
  await dialog.locator("input").first().fill("view.lineNumbers");
  await dialog.locator("li button[aria-label^='Add shortcut']").click();
  await dialog.locator(".shortcut-recorder").press("F6");
  await dialog.locator(".shortcut-primary").click();
  await dialog.locator("li kbd").filter({ hasText: "F6" }).waitFor();
  await dialog.getByRole("button", { name: "Close shortcut settings" }).click();
  await page.reload();
  await menu.waitFor();
  await guide.locator("[data-help-insert]:enabled").first().waitFor({ state: "detached" });
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  const before = await page.locator(".cm-lineNumbers").count();
  await editor.focus();
  await page.keyboard.press("F6");
  await page.waitForFunction(n => document.querySelectorAll(".cm-lineNumbers").length !== n, before);
  const nextGuide = page.waitForEvent("popup");
  await page.keyboard.press("F1");
  const activeGuide = await nextGuide;
  assert.ok(activeGuide, "F1 opens a handbook for the reloaded editor");
  await activeGuide.locator('[data-help-insert="start:0"]:enabled').waitFor();
  await page.bringToFront();
  page.on("dialog", d => d.accept());
  await menu.click();
  await sidebar.getByRole("button", { name: "New document", exact: true }).click();
  await activeGuide.locator('[data-help-insert="start:0"]:disabled').waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  console.log("PASS: 5 UI languages, independent help, local-only assets, insertion, undo, saved shortcut, stale document isolation");
} finally {
  await browser.close();
  await server.close();
}
