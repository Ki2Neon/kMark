import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Browser, Page } from "playwright";

async function checkToolbar(page: Page) {
  const toolbar = page.locator("body > header.kmark-portable-toolbar");
  const toggle = toolbar.locator("#kmark-theme-toggle");
  const documentTheme = () => page.locator("html").getAttribute("data-theme");
  const lightIcon = toggle.locator('svg[data-kmark-theme-icon="light"]');
  const darkIcon = toggle.locator('svg[data-kmark-theme-icon="dark"]');
  const diagrams = page.locator(".kmark-generated-svg-rendered svg:visible");
  const code = page.locator("pre > code.language-js");
  const keyword = code.locator(".kmark-code-keyword").first();

  assert.equal(await documentTheme(), "dark");
  assert.equal(await code.textContent(), "const offline = true;\n");
  assert.equal(await keyword.textContent(), "const");
  const darkKeywordColor = await keyword.evaluate(node => getComputedStyle(node).color);
  assert.notEqual(darkKeywordColor, await code.evaluate(node => getComputedStyle(node).color));
  assert.equal((await toggle.textContent())?.trim(), "");
  assert.equal(await toolbar.getByRole("button", { name: "ライト表示", exact: true }).count(), 1);
  assert.equal(await toggle.getAttribute("title"), "ライト表示");
  assert.ok(await lightIcon.isVisible());
  assert.equal(await darkIcon.isVisible(), false);
  assert.equal(await diagrams.count(), 3);

  await page.keyboard.press("Tab");
  assert.ok(await toggle.evaluate(button => document.activeElement === button));
  await page.keyboard.press("Enter");
  assert.equal(await documentTheme(), "light");
  const lightKeywordColor = await keyword.evaluate(node => getComputedStyle(node).color);
  assert.notEqual(lightKeywordColor, darkKeywordColor);
  assert.notEqual(lightKeywordColor, await code.evaluate(node => getComputedStyle(node).color));
  assert.equal(await toolbar.getByRole("button", { name: "ダーク表示", exact: true }).count(), 1);
  assert.equal(await toggle.getAttribute("title"), "ダーク表示");
  assert.equal(await lightIcon.isVisible(), false);
  assert.ok(await darkIcon.isVisible());
  assert.equal(await diagrams.count(), 3);

  const scrollY = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    return window.scrollY;
  });
  assert.ok(scrollY > 0, "The fixture must scroll to exercise the sticky toolbar");
  assert.equal(await toolbar.evaluate(element => element.getBoundingClientRect().top), 0);
  await toggle.click();
  assert.equal(await documentTheme(), "dark");
  await toggle.click();
  assert.equal(await documentTheme(), "light");
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function checkVideo(page: Page) {
  const video = page.locator("video");
  await page.waitForFunction(() => {
    const video = document.querySelector("video");
    return !video || video.readyState >= HTMLMediaElement.HAVE_METADATA;
  });
  if (await video.count() === 0) {
    const warning = await page.locator(".kmark-portable-missing").allTextContents();
    assert.equal(page.context().browser()?.browserType().name(), "webkit", JSON.stringify(warning));
    assert.match(warning.join(" "), /(?:sample|sea)\.webm.*コーデック/u);
    return "unsupported codec notice";
  }
  await video.evaluate(async (element: HTMLVideoElement) => {
    if (!element.controls || !element.poster.startsWith("blob:")) {
      throw new Error("Missing video controls or poster");
    }
    element.muted = true;
    await element.play();
  });
  await page.waitForFunction(() => (document.querySelector("video")?.currentTime ?? 0) > 0);
  await video.evaluate((element: HTMLVideoElement) => {
    element.pause();
    element.currentTime = 1.25;
  });
  await page.waitForFunction(() => {
    const movie = document.querySelector("video");
    return movie && !movie.seeking && Math.abs(movie.currentTime - 1.25) < 0.1;
  });
  await video.evaluate(async (element: HTMLVideoElement) => {
    await element.requestFullscreen();
    if (document.fullscreenElement !== element) throw new Error("Fullscreen video failed");
    await document.exitFullscreen();
  });
  return "play + seek + fullscreen";
}

async function checkModel(page: Page) {
  const viewer = page.locator(".kmark-model-viewer");
  await viewer.evaluate(element => element.scrollIntoView({ block: "center" }));
  await page.waitForFunction(() => {
    const model = document.querySelector<HTMLElement>(".kmark-model-viewer");
    return model?.dataset.kmarkModelFrameState === "rendered" || model?.dataset.kmarkModelState === "failed";
  });
  if (page.context().browser()?.browserType().name() !== "chromium"
    && !await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")))) {
    assert.match(await viewer.textContent() ?? "", /WebGL/u);
    return "WebGL unavailable notice";
  }
  assert.equal(await viewer.getAttribute("data-kmark-model-state"), "ready", await viewer.textContent() ?? "");
  const canvas = viewer.locator("canvas");
  // Read within the model's render frame, before the compositor clears the
  // non-preserved WebGL buffer. WebKit screenshots may omit GPU child layers.
  const renderedFrame = () => canvas.evaluate((element: HTMLCanvasElement) =>
    new Promise<string>(resolve => requestAnimationFrame(() => resolve(element.toDataURL()))));
  const before = await renderedFrame();
  const bounds = await canvas.boundingBox();
  assert.ok(bounds);
  await page.mouse.move(bounds.x + 0.5 * bounds.width, bounds.y + 0.5 * bounds.height);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 0.75 * bounds.width, bounds.y + 0.65 * bounds.height, { steps: 6 });
  await page.mouse.up();
  assert.ok(await renderedFrame() !== before, "Rotating the model did not change the view");
  await viewer.locator(".kmark-model-reset").click();
  return "rotation + reset";
}

export async function verifyOffline(browser: Browser, url: string) {
  // WebKit's offline emulation also rejects the local document navigation.
  // Block all network requests at the route boundary on that engine instead.
  const webkit = browser.browserType().name() === "webkit";
  const context = await browser.newContext({
    offline: !webkit,
    colorScheme: "dark",
    viewport: { width: 1280, height: 680 },
  });
  try {
    if (webkit) await context.route(/^https?:/u, route => route.abort("internetdisconnected"));
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const failures: string[] = [];
    page.on("pageerror", error => failures.push(error.message));
    page.on("request", request => {
      if (request.url() !== url && !/^(blob|data):/u.test(request.url())) {
        failures.push("Unexpected request: " + request.url());
      }
    });
    await page.goto(url);
    assert.equal(await page.title(), "Portable");
    const block = page.locator("main.markdown-body > .kmark-block:has(> #portable)");
    assert.equal(await block.locator("p").textContent(), "Shared caption");
    assert.equal(await block.evaluate(node => getComputedStyle(node).borderTopWidth), "2px");
    assert.equal(await block.locator("[style*='border-width']").count(), 0);
    await checkToolbar(page);
    const heights = await page.locator("main.markdown-body table tbody tr").evaluateAll(rows =>
      rows.map(row => row.getBoundingClientRect().height));
    assert.equal(heights.length, 2);
    assert.ok(heights[0] > 0 && Math.abs(heights[0] - heights[1]) < 1, `Row heights: ${heights}`);
    await page.locator('img[alt="Photo"], img[alt="kMark image"]').evaluate((image: HTMLImageElement) => image.decode());
    assert.equal(await page.getByText("Start", { exact: true }).getAttribute("href"), "#portable");
    assert.equal(await page.getByText("External").getAttribute("href"), "https://example.org/guide");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByText("Attachment").click(),
    ]);
    assert.equal(download.suggestedFilename(), "配布資料.bin");
    assert.deepEqual(await readFile(await download.path()), Buffer.from([0, 255, 42, 10]));
    const video = await checkVideo(page);
    const model = await checkModel(page);
    assert.equal(await page.locator(".kmark-portable-missing").count(), video === "unsupported codec notice" ? 1 : 0);
    assert.deepEqual(failures, []);
    return `${browser.browserType().name()} ${browser.version()} offline, ${video}, ${model}`;
  } finally {
    await context.close();
  }
}
