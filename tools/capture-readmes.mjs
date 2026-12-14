// Capture the live app with the same views for all localized READMEs.
// Run after pnpm build:web or pass a running kMark server. --overview captures all GIFs, --demo=NAME captures one.
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { preview } from "vite";
import { ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

const root = resolve(import.meta.dirname, "..");
const out = resolve(root, "docs/screenshots");
const options = process.argv.slice(2).filter(arg => arg.startsWith("--"));
const animated = options.length > 0;
const { demos, captureDemo, viewport } = animated ? await import("./capture-overview.mjs") : {};
const demo = options[0]?.match(/^--demo=(.+)$/u)?.[1];
if (animated && (options.length > 1 || options[0] !== "--overview" && (!demo || !Object.hasOwn(demos, demo)))) {
  throw new Error("Use --overview or --demo=" + Object.keys(demos).join("|"));
}
const address = process.argv.slice(2).find(arg => !arg.startsWith("--"));

// Original two-gear assembly. Only its GLB bytes are served by Playwright.
// Loading, camera fitting, shading and rasterization use kMark's normal path.
async function assemblyGlb() {
  const group = new Group();
  const circle = (x, y, radius) => new Path().absarc(x, y, radius, 0, 2 * Math.PI);
  const extrude = (shape, color, x, z, depth) => {
    const geometry = new ExtrudeGeometry(shape, {
      depth, bevelThickness: 0.02, bevelSize: 0.014, bevelSegments: 2, curveSegments: 28,
    });
    const part = new Mesh(geometry, new MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.45 }));
    part.position.set(x, 0, z);
    group.add(part);
  };
  function gear(x, radius, teeth, color, phase) {
    const rim = new Shape();
    for (let i = 0; i < teeth; i++) {
      for (const [offset, relief] of [[0, -0.09], [0.18, 0.08], [0.48, 0.08], [0.66, -0.09]]) {
        const a = (i + offset + phase) * (2 * Math.PI / teeth);
        const p = [(radius + relief) * Math.cos(a), (radius + relief) * Math.sin(a)];
        if (!i && !offset) rim.moveTo(...p);
        else rim.lineTo(...p);
      }
    }
    rim.closePath();
    rim.holes.push(circle(0, 0, 0.2));
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      rim.holes.push(circle(0.62 * radius * Math.cos(a), 0.62 * radius * Math.sin(a), 0.15 * radius));
    }
    extrude(rim, color, x, 0, 0.36);
    const hub = new Shape().absarc(0, 0, 0.34, 0, 2 * Math.PI);
    hub.holes.push(circle(0, 0, 0.2));
    extrude(hub, color, x, 0.36, 0.12);
  }
  gear(-0.925, 1.35, 24, 0x25aac5, 0);
  gear(1.375, 0.9, 16, 0xffb251, -0.16);
  // GLTFExporter uses FileReader only for reading binary blobs in this scene.
  globalThis.FileReader ??= class {
    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer();
      this.onloadend?.();
    }
  };
  return Buffer.from(await new GLTFExporter().parseAsync(group, { binary: true }));
}

const schedule = `| 時刻 | 場所 | 観察するもの |
| :--- | :--- | :--- |
| 09:00 | 干潟 | カニの足跡 |
| 10:30 | 岩場 | 潮だまりの生き物 |
| 12:00 | 観察室 | 採集した貝殻 |`;

const journal = `<!-- kmark color:#086980 -->
# 海辺の観察ノート

**春の干潟調査**　｜　観察班のフィールドガイド

<!-- kmark block_background:#e2f5f3 padding:12px -->
潮が引くまでの **3時間** で、干潟から岩場へ移動します。

## 当日の予定

${schedule}

## 記録の流れ

~~~mermaid
flowchart LR
  A(場所を選ぶ) --> B(写真を撮る) --> C(地図に残す)
  style A fill:#ccf1e8,stroke:#13806f
  style B fill:#fff1ce,stroke:#be831c
  style C fill:#dbeafe,stroke:#4074b8
~~~

- [x] 潮位表を確認
- [ ] ルーペと記録用紙を配布`;

const codeSample = [
  "<!-- kmark color:#1769aa -->",
  "# TypeScript で合計を求める",
  "",
  "<!-- kmark font(size:13pt weight:bold) color:#117464 -->",
  "単価の配列から、合計金額を計算する。",
  "",
  "```typescript",
  "// 税込み価格を合計する",
  "function total(prices: number[]): number {",
  "  return prices.reduce((sum, price) => sum + price, 0);",
  "}",
  "",
  "const prices = [450, 1200, 800];",
  "console.log('合計', total(prices));",
  "```",
  "",
  "<!-- kmark block_background:#e1f5ef padding:12px -->",
  "**実行結果**　合計 2,450 円",
].join("\n");

const model = `<!-- kmark color:#146980 -->
# 歯車の組み合わせ

<!-- kmark width:100% height:365px
  3d(background:#eff5f8 light(preset:studio) camera(yaw:158 pitch:47 zoom:1.22))
-->
![平歯車の組み合わせ](part.glb)

**駆動側**　16 歯（橙）　　**従動側**　24 歯（青）　　**減速比**　1.5`;

const paper = `<!-- kmark {
  page(size:A5 direction:horizontal margin:18mm
    header:true(left:"FIELD NOTES" right:"海辺の観察会" font(color:#087568) offset:7mm)
    number:bottom-right(format:"{page} / {total}"))
-->
<!-- kmark color:#086980 -->
# 観察会のご案内

集合は **午前 8:45**、海浜公園のビジターセンター前です。

<!-- kmark width:100% -->
${schedule}

<!-- kmark block_background:#e2f5f3 padding:12px -->
観察した生き物は写真に収めたら、元の場所へそっと戻してください。

<!-- --- -->

# 持ち物

- 帽子、飲み物、タオル
- 記録用のノート、筆記用具
<!-- kmark } -->`;

async function capture(context, url, name) {
  const page = await context.newPage();
  const editor = page.locator(".cm-content").first();
  const previewPane = page.locator(".section--preview");
  const key = value => page.keyboard.press(value);
  async function save(name, target = page) {
    const owner = target.page?.() ?? target;
    await owner.mouse.move(0, 0);
    await owner.evaluate(() => document.fonts.ready);
    await owner.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await target.screenshot({ path: resolve(out, name + ".png"), animations: "disabled", caret: "hide" });
    console.log("Captured", name);
  }
  async function write(markdown, heading) {
    await editor.click();
    await key("Control+a");
    await page.keyboard.insertText(markdown);
    await key("Control+Home");
    await previewPane.getByRole("heading", { name: heading, exact: true }).first().waitFor();
    await editor.blur();
    await previewPane.locator(".preview-section__cursor-target").waitFor({ state: "hidden" });
  }
  const menu = () => key("Control+Shift+b");
  if (name === "media") {
    const glb = await assemblyGlb();
    await page.route("**/part.glb", route => route.fulfill({ contentType: "model/gltf-binary", body: glb }));
  }
  await page.goto(url);
  await editor.waitFor();
  if (name) {
    page.setDefaultTimeout(8000);
    try {
      return await captureDemo(name, { page, editor, previewPane, key, write, out, schedule, model });
    } catch (error) {
      await page.screenshot({ path: resolve(root, `artifacts/readme-gif/failure-${name}.png`) });
      throw error;
    }
  }
  // New window sizes preserve the preview width. Reset the divider when
  // a still calls for a half-width preview, just as in the desktop editor.
  async function split(width, height) {
    await page.setViewportSize({ width, height });
    await page.locator(".workspace-grid__divider").dblclick();
  }
  await write(journal, "海辺の観察ノート");
  await previewPane.locator(".kmark-mermaid-rendered svg").waitFor();
  await save("editor");

  await split(1280, 590);
  await write(codeSample, "TypeScript で合計を求める");
  await editor.locator(".cm-kmark-swatch").first().waitFor();
  await editor.locator(".kmark-code-keyword").first().waitFor();
  await previewPane.locator("code .kmark-code-keyword").first().waitFor();
  await save("code");

  await split(1568, 550);
  await write(paper, "観察会のご案内");
  await menu();
  await page.locator('input[aria-label="プレビュー表示形式を切り替え"]').locator("..").click();
  await menu();
  await previewPane.locator('[data-kmark-a4-pagination-ready="true"] .preview-section__page-frame').nth(1).waitFor();
  await editor.blur();
  await previewPane.locator(".preview-section__cursor-target").waitFor({ state: "hidden" });
  await save("paper", previewPane);

  await split(1420, 960);
  await write(await readFile(resolve(root, "docs/ratio-example.md"), "utf8"), "海辺の観察会");
  await previewPane.locator('[data-kmark-a4-pagination-ready="true"] [data-kmark-ratio="column"] table colgroup').waitFor({ state: "attached" });
  await save("ratio");

  await page.setViewportSize({ width: 1400, height: 764 });
  await key("F2");
  await key("k");
  const dialog = page.locator("dialog.shortcut-dialog[open]");
  await dialog.waitFor();
  await save("shortcuts", dialog);
  await key("Escape");
  const popup = context.waitForEvent("page");
  await key("F1");
  const help = await popup;
  await help.setViewportSize({ width: 1160, height: 736 });
  await help.locator('[data-help-topic="start"]').waitFor();
  await save("help", help);
}

await mkdir(out, { recursive: true });
const server = address ? null : await preview({
  root, configFile: false, preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  // No settings, draft or formatting history can leak between demos.
  for (const name of animated && demo === undefined ? Object.keys(demos) : [demo]) {
    const context = await browser.newContext({
      viewport: name ? viewport : { width: 1440, height: 796 }, deviceScaleFactor: 1.5, locale: "ja-JP",
    });
    try {
      await capture(context, address ?? server.resolvedUrls.local[0], name);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server?.close();
}
