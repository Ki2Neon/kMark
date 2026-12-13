// A guided tour of the actual kMark UI, captured by capture-readmes.mjs --overview.
// Each frame holds until the next operation. FFmpeg is used only for documentation.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const viewport = { width: 1280, height: 636 };
const chapters = ["A4  ·  297 × 210 mm", "A4  →  B5", "Markdown", "Toolbar", "Completion",
  "Find & replace", "Tables", "Layout  ·  1 : 2", "Mermaid", "PlantUML  +  Graphviz",
  "TypeScript  +  Math", "3D  ·  GLB", "Video  ·  WebM", "Shortcuts", "Help",
  "Desktop  ·  Memos / HTML / REST / MCP", "Presentation  ·  Fit All", "Print  ·  Ctrl + P"];

async function recorder(page, directory) {
  // The chapter strip and pointer are outside the app, on a separate canvas.
  const stage = await page.context().newPage();
  await stage.setViewportSize({ width: 1312, height: 720 });
  const logo = await readFile(resolve(root, "public/kmark.svg"), "utf8");
  await stage.setContent(`<style>
    body { margin:0; background:#dff1f0; color:#103b50; font:600 23px "Segoe UI",sans-serif }
    header { display:flex; align-items:center; height:68px; padding:0 25px; gap:12px }
    svg { width:40px; height:40px } b { font-size:28px; letter-spacing:-1px }
    strong { font-weight:600; padding-left:24px; margin-left:12px; border-left:2px solid #b4d5d4 }
    nav { margin-left:auto; display:flex; gap:6px } i { width:19px; height:6px; border-radius:3px; background:#b7d8d6 }
    i.active { background:#087e80 } span { margin-left:10px; font-size:18px; font-variant-numeric:tabular-nums }
    main { position:relative; margin:0 16px; overflow:hidden; border-radius:10px; box-shadow:0 2px 8px #16445526 }
    img { display:block } em { position:absolute; width:30px; height:30px; border-radius:50%; box-shadow:0 0 0 2px white;
      transform:translate(-50%,-50%); background:#ffb13b55; border:3px solid #ffab27 }
    </style><header>${logo}<b>kMark</b><strong></strong><nav>${"<i></i>".repeat(chapters.length)}</nav><span></span></header>
    <main><img alt=""><em></em></main>`);
  const frames = [];
  async function shot(chapter, delay, point, source = page) {
    await source.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    const capture = await source.screenshot({ animations: "disabled", caret: "hide" });
    const box = point?.boundingBox ? await point.boundingBox() : point;
    const file = String(frames.length).padStart(3, "0") + ".png";
    await stage.evaluate(async ({ data, title, chapter, box }) => {
      const img = document.querySelector("img");
      img.src = "data:image/png;base64," + data;
      await img.decode();
      document.querySelector("strong").textContent = title;
      const markers = document.querySelectorAll("i");
      markers.forEach((i, n) => i.classList.toggle("active", n < chapter));
      document.querySelector("span").textContent = String(chapter).padStart(2, "0") + " / " + markers.length;
      const cursor = document.querySelector("em");
      cursor.hidden = !box;
      if (box) {
        cursor.style.left = box.x + (box.width ?? 0) / 2 + "px";
        cursor.style.top = box.y + (box.height ?? 0) / 2 + "px";
      }
    }, { data: capture.toString("base64"), title: chapters[chapter - 1], chapter, box });
    await stage.screenshot({ path: resolve(directory, file) });
    frames.push({ file, delay });
    console.log(file, chapters[chapter - 1]);
  }
  return { shot, frames };
}

function ffmpeg(directory) {
  return (...args) => execFileSync(process.env.FFMPEG || "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd: directory, stdio: "inherit" });
}

// Generate a small silent video using the same illustration as the print sample.
async function sailingVideo(page, directory) {
  const scene = await page.context().newPage();
  await scene.setViewportSize({ width: 1000, height: 210 });
  const svg = await readFile(resolve(import.meta.dirname, "fixtures/coast.svg"), "utf8");
  await scene.setContent('<style>body { margin:0 }</style>' + svg);
  for (let i = 0; i < 16; i++) {
    await scene.locator("#sailboat").evaluate((boat, n) => {
      boat.setAttribute("transform", `translate(${-14 * n} ${2 * Math.sin(n / 2)})`);
    }, i);
    await scene.screenshot({ path: resolve(directory, "sea" + i + ".png") });
  }
  await scene.close();
  ffmpeg(directory)("-framerate", "10", "-i", "sea%d.png", "-an", "-c:v", "libvpx",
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

async function encode(directory, frames, out) {
  const run = ffmpeg(directory);
  const timeline = frames.map(({ file, delay }) => `file '${file}'\nduration ${delay / 100}\n`).join("");
  await writeFile(resolve(directory, "frames.txt"), timeline);
  const input = ["-f", "concat", "-i", "frames.txt"];
  run(...input, "-vf", "palettegen", "palette.png");
  run(...input, "-i", "palette.png", "-filter_complex", "paletteuse=dither=none", "-vsync", "vfr",
    "-loop", "0", "-final_delay", frames.at(-1).delay, "overview.gif");
  run("-xerror", "-i", "overview.gif", "-f", "null", "-");
  await copyFile(resolve(directory, "overview.gif"), resolve(out, "overview.gif"));
}

export async function captureOverview({ page, editor, previewPane, key, write, out, schedule, workshop, table, diagrams, codeSample, model }) {
  const parent = resolve(root, "artifacts/readme-gif");
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, "capture-"));
  console.log(directory);
  const { shot, frames } = await recorder(page, directory);
  await page.setViewportSize(viewport);
  const paperSwitch = page.locator('.kmark-tools [aria-label="プレビュー表示形式を切り替え"]');
  const paper = previewPane.locator(".preview-section__page-frame").first();
  async function resize(x) {
    const box = await page.locator(".workspace-grid__divider").boundingBox();
    await page.mouse.move(box.x + box.width / 2, 310);
    await page.mouse.down();
    await page.mouse.move(x, 310, { steps: 4 });
    await page.mouse.up();
    await page.mouse.move(0, 0);
  }
  const line = text => editor.locator(".cm-line").filter({ hasText: text }).first();
  await page.context().route("**/coast.svg", route => route.fulfill({
    path: resolve(import.meta.dirname, "fixtures/coast.svg"), contentType: "image/svg+xml",
  }));
  const guide = `<!-- kmark {
  page(size:A4 direction:horizontal
    margin:16mm number:bottom-right
    header:true(left:"FIELD NOTES" offset:7mm
      right:"VOL. 01" font(color:#087568)))
-->
<!-- kmark color:#086980 font_size:28pt -->
# 海辺の観察ノート

<!-- kmark width:100% -->
![灯台と海](coast.svg)

<!-- kmark font(size:16pt) -->
**春の干潟調査**　｜　観察班のフィールドガイド

<!-- kmark ratio:1,2,3 font_size:14pt
  table(cell(padding:12px)) -->
${schedule}

<!-- kmark block_background:#ddf5f2 padding:14px -->
**持ち物**　帽子、飲み物、タオル、観察用のルーペ
<!-- kmark } -->`;
  await resize(454);
  await write(guide, "海辺の観察ノート");
  await paperSwitch.click();
  await paper.waitFor();
  await paper.locator("img").evaluate(img => img.decode());
  await shot(1, 204);
  await key("F2");
  await key("p");
  const size = page.locator(".kmark-field__value select");
  await size.waitFor({ timeout: 4000 });
  await shot(2, 76, size);
  await size.selectOption("B5");
  const apply = page.locator(".kmark-field__apply");
  await shot(2, 68, apply);
  await apply.click();
  await line("B5").waitFor({ timeout: 5000 });
  await editor.blur();
  await previewPane.locator('.preview-section__page-frame[style*="250mm"]').first().waitFor();
  await paper.locator("img").evaluate(img => img.decode());
  await shot(2, 128);

  // Show actual typing, then format the same selection from the toolbar.
  await paperSwitch.click();
  await paper.waitFor({ state: "hidden" });
  await resize(640);
  const activity = workshop.replace("版画ワークショップ", "海辺の")
    .replace("## 版を彫る前に", "![海辺の風景](coast.svg)\n\n## 版を彫る前に");
  await write(activity, "海辺の");
  await previewPane.locator("img").evaluate(img => img.decode());
  await line("海辺の").click();
  await key("End");
  await shot(3, 48);
  let title = "海辺の";
  for (const word of ["版画", "ワーク", "ショップ"]) {
    await page.keyboard.insertText(word);
    title += word;
    await previewPane.getByRole("heading", { name: title, exact: true }).waitFor();
    await shot(3, word === "ショップ" ? 68 : 20);
  }
  await line("紙に描いた下絵").click();
  await key("Home");
  await key("Shift+End");
  const bold = page.locator('.kmark-tools [aria-label="太字"]');
  await shot(4, 44, bold);
  await bold.click();
  await previewPane.locator("strong").filter({ hasText: "下絵" }).waitFor();
  await shot(4, 56);
  await page.locator('.kmark-tools [data-panel="color"]').click();
  const color = page.locator('.kmark-field__palette [aria-label="#c2410c"]');
  await color.click();
  await shot(4, 80, color);
  await apply.click();
  await line("c2410c").waitFor();
  await previewPane.locator('[style*="c2410c"], [style*="194, 65, 12"]').first().waitFor();
  await editor.blur();
  await shot(4, 72);

  await line("15pt").click();
  await key("Home");
  for (let i = 0; i < "<!-- kmark font(weight:bo".length; i++) await key("ArrowRight");
  await page.locator(".cm-tooltip-autocomplete").getByText("normal", { exact: true }).waitFor();
  await shot(5, 140);
  await key("Escape");
  await key("Control+Shift+f");
  const search = page.locator(".cm-search");
  await search.locator("input[name=search]").fill("和紙");
  await search.locator("input[name=replace]").fill("画用紙");
  const replace = search.locator("button[name=replaceAll]");
  await page.locator(".cm-searchMatch").first().waitFor();
  await shot(6, 92, replace);
  await replace.click();
  await previewPane.getByText("薄手の画用紙").waitFor();
  await shot(6, 76);
  await key("Escape");

  await write(table, "陶芸教室の時間割");
  await previewPane.locator("td[colspan]").first().waitFor();
  await shot(7, 104);
  await line("手びねり").click({ button: "right" });
  await shot(7, 96);
  await key("Escape");
  const split = await readFile(resolve(root, "docs/ratio-example.md"), "utf8");
  await resize(822);
  await write(split, "海辺の観察会");
  await paperSwitch.click();
  await previewPane.locator('[data-kmark-ratio="column"] table colgroup').first().waitFor({ state: "attached" });
  await paper.waitFor();
  await shot(8, 160);
  await paperSwitch.click();
  await paper.waitFor({ state: "hidden" });
  await resize(640);

  await write(diagrams, "焙煎から出荷まで");
  await previewPane.locator(".kmark-mermaid-rendered svg").waitFor();
  await shot(9, 156);
  await write(`<!-- kmark color:#1d617c -->
# レビューの流れ

~~~plantuml
@startuml
hide footbox
Editor -> Reviewer: Send draft
Reviewer --> Editor: Approve
@enduml
~~~

## 出力形式

~~~dot
digraph Output {
  rankdir=LR
  node [style=filled fillcolor="#ddf5f2"]
  Markdown -> kMark -> { HTML PDF }
}
~~~`, "レビューの流れ");
  await previewPane.locator(".kmark-generated-svg-rendered svg").nth(1).waitFor();
  await shot(10, 144);
  const pricing = codeSample.replace("#1769aa", "#2689ba").replace("#117464", "#198a76")
    .replace("block_background:", "color:#086980 block_background:")
    + "\n\n$$\nS = \\sum_{i=1}^{3} p_i = 450 + 1200 + 800 = 2450\n$$";
  await write(pricing, "TypeScript で合計を求める");
  await previewPane.locator("code .kmark-code-keyword").first().waitFor();
  await editor.locator(".kmark-code-keyword").first().waitFor();
  await previewPane.locator(".math").first().waitFor();
  await shot(11, 108);
  await line("const prices").click();
  await key("Home");
  await key("ArrowRight");
  await key("ArrowRight");
  await key("Control+Space");
  await page.locator(".cm-tooltip-autocomplete").first().waitFor();
  await shot(11, 92);
  await key("Escape");
  const colors = page.locator('.kmark-tools [aria-label="プレビューでアプリテーマ色を使うか切り替え"]');
  await colors.click();
  await shot(11, 88, colors);
  await colors.click();

  await resize(494);
  await write(model.replace("zoom:1.22", "zoom:1.06"), "歯車の組み合わせ");
  const viewer = previewPane.locator('[data-kmark-model-state="ready"][data-kmark-model-frame-state="rendered"]');
  await viewer.waitFor();
  await shot(12, 52);
  const area = await viewer.locator("canvas").boundingBox();
  const x = area.x + area.width / 2, y = area.y + area.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    await page.mouse.move(x + 29 * (1 - Math.cos(t * Math.PI)), y + 24 * Math.sin(t * Math.PI));
    await shot(12, 8);
  }
  await page.mouse.up();
  await shot(12, 48);
  await sailingVideo(page, directory);
  await write(`<!-- kmark color:#086980 -->
# 海辺の映像記録

<!-- kmark width:100% video_muted:true
  video_poster_time:0s -->
![岬の沖を進むヨット](sea.webm)

## 観察メモ

- [x] 灯台の位置を地図に記入
- [x] ヨットの進む向きを記録
- [ ] 波の高さを測る

<!-- kmark block_background:#ddf5f2 padding:14px -->
**印刷用**　動画の代わりに静止画を表示します。`, "海辺の映像記録");
  const video = previewPane.locator("video");
  await video.evaluate(async v => { await v.play(); v.pause(); });
  for (let i = 0; i < 16; i++) {
    const time = (i + 0.5) / 10;
    await video.evaluate((v, position) => { v.currentTime = position; }, time);
    await page.waitForFunction(position => {
      const clip = document.querySelector(".section--preview video");
      return clip && !clip.seeking && clip.readyState >= 2 && Math.abs(clip.currentTime - position) < 0.02;
    }, time);
    await shot(13, i === 15 ? 40 : 12);
  }
  await key("F2");
  await key("k");
  await page.locator("dialog.shortcut-dialog[open]").waitFor();
  await shot(14, 136);
  await key("Escape");
  const popup = page.context().waitForEvent("page");
  await key("F1");
  const help = await popup;
  help.setDefaultTimeout(8000);
  await help.setViewportSize(viewport);
  await help.locator('[data-help-topic="start"]').waitFor();
  await shot(15, 92, null, help);
  await help.locator('[data-help-language="en"]').click();
  await shot(15, 72, null, help);
  for (const [query, id] of [["memo", "start.memo"], ["portable HTML", "paper.portable"],
    ["REST", "integration.rest"], ["MCP", "integration.mcp"]]) {
    await help.locator("[data-help-search]").fill(query);
    await help.locator(`.help-index [data-help-link="${id}"]`).first().click();
    await help.locator(`[data-help-topic="${id}"]`).waitFor();
    await shot(16, 116, null, help);
  }
  await help.close();
  await page.bringToFront();

  await resize(454);
  await write(guide, "海辺の観察ノート");
  await paperSwitch.click();
  await paper.locator("img").evaluate(img => img.decode());
  const subwindow = page.context().waitForEvent("page");
  await key("F2");
  await key("w");
  const presentation = await subwindow;
  presentation.setDefaultTimeout(8000);
  await presentation.setViewportSize(viewport);
  await presentation.locator(".preview-section__page-frame img").first().evaluate(img => img.decode());
  await presentation.keyboard.press("F2");
  await presentation.keyboard.press("2");
  await shot(17, 160, null, presentation);
  await presentation.close();
  await page.bringToFront();
  await shot(18, 140);
  await encode(directory, frames, out);
}
