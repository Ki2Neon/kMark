// One independent task per loop. See docs/development.md for selective retakes.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ffmpeg, record, viewport } from "./readme-recorder.mjs";

export { viewport };
export const demos = { overview, paper, slides, formatting, completion, layout, diagrams, media };

export async function captureDemo(name, app) {
  await app.page.context().route("**/coast.svg", route => route.fulfill({
    path: resolve(import.meta.dirname, "fixtures/coast.svg"), contentType: "image/svg+xml",
  }));
  await record(name, app, demos[name]);
}

async function overview({ page, key, write, editor, previewPane, line, frame, click, hide }) {
  await write(`<!-- kmark color:#086980 -->
# 海辺の

![海辺の風景](coast.svg)

春の干潟調査　｜　4月12日

当日の予定

- 09:00　干潟で足跡を探す
- 10:30　岩場で貝を探す`, "海辺の");
  await previewPane.locator("img").evaluate(img => img.decode());
  await line("海辺の").click();
  await key("End");
  await frame(14);
  let title = "海辺の";
  for (const ch of "観察ノート") {
    await page.keyboard.insertText(ch);
    title += ch;
    await previewPane.getByRole("heading", { name: title, exact: true }).waitFor();
    await frame(3);
  }
  await frame(9);
  await click(await wordRange(line("当日の予定"), "当日の予定"));
  await key("Home");
  hide();
  await frame(5);
  for (const ch of "## ") {
    await page.keyboard.insertText(ch);
    if (ch === " ") await previewPane.locator("h2").waitFor();
    await frame(3);
  }
  await frame(13);
  await click(await wordRange(line("10:30"), "貝を探す"));
  await key("End");
  await key("Enter");
  hide();
  await frame(5);
  for (const ch of "12:00　**観察室**で発表") {
    await page.keyboard.insertText(ch);
    await frame(2);
  }
  await previewPane.locator("li").filter({ hasText: "観察室で発表" }).locator("strong").waitFor();
  await editor.blur();
  await frame(36);
}

// Select the same text the reader sees, including tokens split into
// multiple differently colored CodeMirror spans.
async function wordRange(line, text) {
  return line.evaluate((node, text) => {
    const start = node.textContent.indexOf(text);
    if (start < 0) throw new Error("Missing text: " + text);
    const range = document.createRange();
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (walker.nextNode()) {
      const part = walker.currentNode;
      if (start >= offset && start < offset + part.length) range.setStart(part, start - offset);
      if (start + text.length <= offset + part.length) {
        range.setEnd(part, start + text.length - offset);
        const { x, y, width, height } = range.getBoundingClientRect();
        return { x, y: y + height / 2, width };
      }
      offset += part.length;
    }
    throw new Error("Unrendered text: " + text);
  }, text);
}

async function select({ page, line, move, hold }, text) {
  const { x, y, width } = await wordRange(line(text), text);
  await move({ x: x + 1, y }, 9);
  await page.mouse.down();
  await move({ x: x + width - 1, y }, 7);
  await page.mouse.up();
  hold(4);
}

async function paper(demo) {
  const { page, previewPane, editor, line, key, write, schedule, frame, click, hide } = demo;
  // Expose the finished print document for the last frame without opening a
  // system dialog or sending a print job to a physical device.
  await page.addStyleTag({ content: ":root { --edit-font-size: 17px !important }" });
  await page.addInitScript(() => {
    if (parent === window) return;
    window.print = () => {
      const sheet = document.querySelector(".kmark-print-page");
      const { width, height } = sheet.getBoundingClientRect();
      const scale = (parent.innerHeight - 36) / height;
      frameElement.style.cssText = `position:fixed;inset:0;width:${Math.ceil(width)}px;height:${Math.ceil(height)}px;
        margin:auto;border:0;transform:scale(${scale});z-index:99999;box-shadow:0 0 0 100vw #303438`;
      frameElement.dataset.printSize = [width, height].map(x => Math.round(x * 25.4 / 96)).join("x");
    };
  });
  await write(`<!-- kmark {
  page(size:A4 direction:vertical
       margin:22mm number:bottom-center)
-->
<!-- kmark color:#086980 font_size:26pt -->
# 海辺の観察ノート

![灯台と海](coast.svg)

<!-- kmark width:100% font_size:15pt
     table(cell(padding:3mm)) -->
${schedule}
<!-- kmark } -->`, "海辺の観察ノート");
  await key("Shift+F8");
  const sheet = previewPane.locator('[data-kmark-a4-pagination-ready=true] .preview-section__page-frame').first();
  await sheet.locator("img").evaluate(img => img.decode());
  await key("F2");
  await key("2");
  await frame(17);
  await key("F2");
  await key("p");
  const size = page.locator(".kmark-field__value select");
  await size.waitFor();
  await frame(16, "F2  →  P");
  await click(size, 11, () => size.selectOption("B5"));
  await frame(11);
  await click(page.locator(".kmark-field__apply"));
  await line("B5").waitFor();
  await sheet.and(page.locator('[style*="176mm"][style*="250mm"]')).waitFor();
  await editor.blur();
  await sheet.locator("img").evaluate(img => img.decode());
  await frame(10);
  for (const [before, after] of [["vertical", "horizontal"], ["22mm", "12mm"]]) {
    await select(demo, before);
    await page.keyboard.insertText(after);
    await key("Escape");
    await editor.blur();
    hide();
    await line(after).waitFor();
    const prop = after === "horizontal" ? "--kmark-page-width" : "--kmark-page-margin-left";
    const value = after === "horizontal" ? "250mm" : "12mm";
    await page.waitForFunction(([prop, value]) =>
      document.querySelector('.preview-section__page-frame')?.style.getPropertyValue(prop) === value, [prop, value]);
    await sheet.locator("img").evaluate(img => img.decode());
    await frame(16);
  }
  await frame(13, "Ctrl + P");
  await key("Control+p");
  await page.locator('iframe[data-print-size="250x176"]').waitFor();
  await frame(36);
}

async function slides({ page, key, editor, frame, click, hide }) {
  await frame(10);
  await click(page.locator(".kmark-tools__menu"));
  const templates = page.locator(".menu-library").getByRole("button", { name: "テンプレート" });
  await templates.scrollIntoViewIfNeeded();
  await click(templates);
  const dialog = page.locator(".template-dialog");
  await dialog.locator('[data-kmark-a4-pagination-ready=true]').waitFor();
  await frame(12);
  await click(dialog.locator('input[type="search"]'), 8);
  hide();
  for (const ch of "16:9") {
    await page.keyboard.insertText(ch);
    await frame(3);
  }
  await click(dialog.locator('[data-template="proposal"]'));
  await dialog.locator(".template-paper img").first().evaluate(img => img.decode());
  await frame(25);
  await click(dialog.locator("footer .primary"), 16);
  hide();
  await dialog.waitFor({ state: "detached" });
  await editor.getByText("海辺の散策カード", { exact: false }).first().waitFor();
  if (!await page.locator(".workspace-grid .preview-section__body--a4").count()) await key("Shift+F8");
  const ready = "[data-kmark-a4-pagination-ready=true] .preview-section__page-frame";
  await page.locator(ready).first().locator("img").evaluate(img => img.decode());
  await frame(16);
  await frame(12, "F2  →  W");
  const popup = page.context().waitForEvent("page");
  await key("F2");
  await key("w");
  const presentation = await popup;
  presentation.setDefaultTimeout(8000);
  await presentation.setViewportSize(viewport);
  await presentation.locator(ready).first().locator("img").evaluate(img => img.decode());
  await frame(12, "F", presentation);
  await presentation.keyboard.press("f");
  await presentation.waitForFunction(() => !!document.fullscreenElement);
  await presentation.keyboard.press("F2");
  await presentation.keyboard.press("2");
  await frame(30, "", presentation);
  await presentation.keyboard.press("ArrowRight");
  await presentation.waitForFunction(() => {
    const slide = document.querySelectorAll(".preview-section__page-frame")[1]?.getBoundingClientRect();
    return slide && slide.top >= 0 && slide.bottom <= innerHeight + 1;
  });
  await frame(31, "", presentation);
}

async function formatting(demo) {
  const { page, editor, write, previewPane, line, frame, click, hide, panel } = demo;
  await write(`# 版画ワークショップ

01　下絵を描く

紙に描いた下絵を、版木に転写します。

02　版を彫る

線を残しながら、周りを彫ります。

**持ち物**　薄手の和紙、インク、ばれん`, "版画ワークショップ");
  const apply = page.locator(".kmark-field__apply");
  await frame(8);
  await select(demo, "01　下絵を描く");
  await click(panel("color"), 9);
  await click(page.locator('.kmark-field__palette [aria-label="#0e7490"]'), 7);
  await frame(7);
  await click(apply, 7);
  await line("0e7490").waitFor();
  await previewPane.locator('[style*="0e7490"], [style*="14, 116, 144"]').first().waitFor();
  await frame(8);
  await click(panel("details"), 10);
  const size = page.locator('[data-parameter="font_size"]');
  await size.scrollIntoViewIfNeeded();
  await click(size, 8);
  await click(page.locator(".kmark-field__presets").getByText("18pt", { exact: true }), 9);
  await frame(7);
  await click(apply, 7);
  await line("18pt").waitFor();
  await previewPane.locator('[style*="18pt"]').first().waitFor();
  await frame(6);
  await select(demo, "02　版を彫る");
  await click(panel("history"), 10);
  const repeat = page.locator(".kmark-history__apply").filter({ hasText: "18pt" });
  await repeat.waitFor();
  await frame(12);
  await click(repeat, 8);
  await previewPane.locator('[style*="18pt"]').nth(1).waitFor();
  hide();
  await editor.blur();
  await frame(32);
}

async function completion(demo) {
  const { page, editor, key, write, line, frame, hide, click, previewPane } = demo;
  await write(`# 海辺の版画展

![海辺の風景](coast.svg)

<!-- kmark font(weight:normal size:20pt)
     color:#0e7490 text_align:left -->
春の海と灯台

**会期**　4月12日 〜 4月19日

**会場**　海浜公園ギャラリー`, "海辺の版画展");
  await previewPane.locator("img").evaluate(img => img.decode());
  await frame(16);
  const list = page.locator(".cm-tooltip-autocomplete");
  for (const [from, to] of [["normal", "bold"], ["left", "center"]]) {
    await click(await wordRange(line(from), from));
    hide();
    await frame(6);
    await key("Control+Space");
    await list.getByText(to, { exact: true }).waitFor();
    await frame(23, "Ctrl + Space");
    const selected = list.locator('[aria-selected="true"] .cm-completionLabel');
    for (let i = 0; i < 12 && (await selected.innerText()) !== to; i++) {
      await key("ArrowDown");
      await frame(5, "↓");
    }
    await selected.getByText(to, { exact: true }).waitFor();
    await frame(10, "Tab");
    await key("Tab");
    await line(to).waitFor();
    await previewPane.locator('[style*="' + to + '"]').first().waitFor();
    await frame(14);
  }
  await editor.blur();
  await frame(32);
}

async function layout(demo) {
  const { page, editor, write, previewPane, key, frame, line, move, click, hide, panel } = demo;
  await write(`<!-- kmark color:#086980 -->
# 陶芸教室の時間割

**午前**　手びねり

**午後**　釉薬を選んで絵付け

`, "陶芸教室の時間割");
  await editor.focus();
  await key("Control+End");
  await frame(13);
  async function grid(label, rows, columns) {
    await click(panel("insert"), 9);
    await click(page.locator(".kmark-insert__menu").getByText(label, { exact: true }), 8);
    const grid = page.locator(".kmark-insert__grid");
    const { x, y, width, height } = await grid.boundingBox();
    const cell = (row, col) => ({ x: x + width * (col - 0.5) / 20, y: y + height * (row - 0.5) / 20 });
    await move(cell(1, 1), 6);
    await move(cell(rows, columns), 9);
    await grid.and(page.getByLabel(rows + " 行 × " + columns + " 列")).waitFor();
    await frame(10, "", page, 13);
    const spot = cell(rows, columns);
    await page.mouse.click(spot.x, spot.y);
  }
  await grid("表", 3, 3);
  await previewPane.locator("table th").nth(2).waitFor();
  await frame(16);
  const from = await wordRange(line("午前"), "**午前");
  const to = await wordRange(line("午後"), "絵付け");
  await move({ x: from.x + 1, y: from.y }, 9);
  await page.mouse.down();
  await move({ x: to.x + to.width, y: to.y }, 10);
  await page.mouse.up();
  await frame(7);
  await grid("横並び", 1, 2);
  await line("layout:row").waitFor();
  await previewPane.locator('[data-kmark-ratio="row"]').first().waitFor();
  await frame(14);
  await click(await wordRange(line("ratio:1:1"), "1:1"));
  await key("End");
  for (let i = 0; i < " -->".length; i++) await key("ArrowLeft");
  await key("Shift+ArrowLeft");
  await frame(6);
  await page.keyboard.insertText("2");
  await key("Escape");
  await editor.blur();
  hide();
  await line("ratio:1:2").waitFor();
  await page.waitForFunction(() => {
    const slots = document.querySelectorAll('.section--preview [data-kmark-ratio="row"] > *');
    return slots.length === 2 && Math.abs(slots[1].clientWidth - 2 * slots[0].clientWidth) < 2;
  });
  await frame(32);
}

async function diagrams(demo) {
  const { page, key, editor, previewPane, write, line, frame, click, hide } = demo;
  await write(`# 出荷前の確認

~~~typescript
function boxes(items: number) {
  return Math.ceil(items / 12);
}
~~~

## 作業の流れ

~~~mermaid
flowchart LR
  A[検品] --> B[包装]
  style A fill:#daf3ec,stroke:#158270
  style B fill:#ffe6be,stroke:#b5721c
~~~`, "出荷前の確認");
  const diagram = previewPane.locator(".kmark-mermaid-rendered svg");
  const node = label => diagram.getByText(label, { exact: true }).first().waitFor();
  await previewPane.locator("code .kmark-code-keyword").first().waitFor();
  await node("包装");
  await frame(25);
  await select(demo, "包装");
  await page.keyboard.insertText("梱包");
  hide();
  await node("梱包");
  await frame(24);
  const edge = line("A[検品]");
  const end = await wordRange(edge, "梱包]");
  await click({ x: end.x + end.width, y: end.y });
  await key("End");
  hide();
  await frame(8);
  await page.keyboard.insertText(" --> C[出荷]");
  await node("出荷");
  await frame(25);
  await click(line("style B"));
  await key("End");
  await page.keyboard.insertText("\n  style C fill:#dbeafe,stroke:#4074b8");
  hide();
  await diagram.locator('[style*="dbeafe"], [style*="219, 234, 254"]').first().waitFor();
  await editor.blur();
  await frame(37);
}

// Generate a small silent video using the same illustration as the print sample.
async function sailingVideo(page, directory) {
  const scene = await page.context().newPage();
  await scene.setViewportSize({ width: 1000, height: 210 });
  const svg = await readFile(resolve(import.meta.dirname, "fixtures/coast.svg"), "utf8");
  await scene.setContent('<style>body { margin:0 }</style>' + svg);
  for (let i = 0; i < 60; i++) {
    await scene.locator("#sailboat").evaluate((boat, n) => {
      boat.setAttribute("transform", `translate(${-6 * n} ${2 * Math.sin(n / 5)})`);
    }, i);
    await scene.screenshot({ scale: "css", path: resolve(directory, "sea" + i + ".png") });
  }
  await scene.close();
  ffmpeg(directory)("-framerate", "25", "-i", "sea%d.png", "-an", "-c:v", "libvpx",
    "-b:v", "1M", "-pix_fmt", "yuv420p", "sea.webm");
  // Chromium only seeks reliably when the clip supports byte ranges.
  const video = await readFile(resolve(directory, "sea.webm"));
  await page.route("**/sea.webm", route => {
    const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/u);
    const start = Number(range?.[1] ?? 0);
    const end = range?.[2] ? Number(range[2]) : video.length - 1;
    const headers = { "Accept-Ranges": "bytes" };
    if (range) headers["Content-Range"] = `bytes ${start}-${end}/${video.length}`;
    return route.fulfill({ status: range ? 206 : 200, headers, contentType: "video/webm", body: video.subarray(start, end + 1) });
  });
}

async function media({ page, directory, write, previewPane, model, move, frame, hold, hide }) {
  await sailingVideo(page, directory);
  const divider = await page.locator(".workspace-grid__divider").boundingBox();
  await page.mouse.move(divider.x + divider.width / 2, 250);
  await page.mouse.down();
  await page.mouse.move(460, 250, { steps: 4 });
  await page.mouse.up();
  await page.addStyleTag({ content: ":root { --edit-font-size: 16px !important }" });
  const gears = model.split("\n\n**")[0].replace("height:365px", "height:259px").replace("zoom:1.22", "zoom:1.24");
  await write(`${gears}

<!-- kmark color:#086980 -->
## 海辺の映像記録

<!-- kmark width:100% video_muted:true
     video_poster_time:0s -->
![岬の沖を進むヨット](sea.webm)`, "歯車の組み合わせ");
  const viewer = previewPane.locator('[data-kmark-model-state="ready"][data-kmark-model-frame-state="rendered"]');
  await viewer.waitFor();
  const video = previewPane.locator("video");
  await video.evaluate(async v => { await v.play(); v.pause(); });
  // Seek on the source frame centers. Screen capture time never advances the movie.
  async function seek(i) {
    const time = (i + 0.5) / 25;
    await video.evaluate((v, time) => { v.currentTime = time; }, time);
    await page.waitForFunction(time => {
      const v = document.querySelector(".section--preview video");
      return v && !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - time) < 0.02;
    }, time);
  }
  await seek(0);
  await frame(16);
  const area = await viewer.locator("canvas").boundingBox();
  const x = area.x + area.width * 0.36, y = area.y + area.height * 0.55;
  await move({ x, y }, 15);
  await page.mouse.down();
  await frame(3, "", page, 16);
  await move({ x: x + 118, y: y - 18 }, 48, 36);
  await page.mouse.up();
  hold(12);
  await move(video, 10);
  await frame(3, "", page, 16);
  // With frame-accurate seeking Chromium stays paused, so its native
  // transport would cover the boat instead of fading during playback.
  await video.evaluate(v => { v.controls = false; });
  hide();
  for (let i = 1; i < 60; i++) {
    await seek(i);
    await frame();
  }
  hold(32);
}
