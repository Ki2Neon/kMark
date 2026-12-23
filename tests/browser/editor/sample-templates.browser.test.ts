import { beforeAll, expect, test } from "vitest";
import "../../../src/App.css";
import { initializeKmarkWeb } from "../../../src/wasm/kmarkWeb";
import { validateKmarkDocument } from "../../../src/features/kmark-completion/core/validateKmarkDirective";
import { paginateA4RenderedPage } from "../../../src/adapters/browser/browserA4Pagination";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { getSampleTemplates, matchesSample } from "../../../src/features/templates/samples";

beforeAll(async () => { await initializeKmarkWeb(); });

const languages = ["ja", "en", "zh", "ko", "vi"] as const;
const formats: Record<string, readonly [number, number]> = {
  A1: [594, 841], A3: [297, 420], A4: [210, 297], A5: [148, 210], B4: [250, 353], B5: [176, 250],
  "16:9": [187, 333], "4:3": [216, 288], "1:1": [250, 250],
  "100×148 mm": [100, 148], "148×100 mm": [100, 148], "100×150 mm": [100, 150], "91×55 mm": [55, 91],
};

test("each language offers 36 distinct designs in the same 12 fields", () => {
  const japanese = getSampleTemplates("ja");
  expect(japanese).toHaveLength(36);
  expect(new Set(japanese.map(item => item.id)).size).toBe(36);
  expect(getSampleTemplates("unknown")).toEqual(japanese);
  expect(japanese.filter(s => s.kind === "slides")).toHaveLength(8);
  expect(japanese.filter(s => s.kind === "slides").every(s => s.pageCount >= 4 && s.pageCount <= 6)).toBe(true);
  expect(new Set(japanese.map(s => s.size))).toEqual(new Set(Object.keys(formats)));
  expect(japanese.reduce((total, s) => total + s.pageCount, 0)).toBe(71);
  const bodies = new Set<string>();
  for (const language of languages) {
    const samples = getSampleTemplates(language);
    expect(samples.map(s => s.id)).toEqual(japanese.map(s => s.id));
    expect(new Set(samples.map(s => s.name)).size).toBe(36);
    const categories = new Set(samples.map(s => s.category));
    expect(categories.size).toBe(12);
    for (const category of categories) {
      expect(samples.filter(s => s.category === category)).toHaveLength(3);
    }
    for (const sample of samples) {
      if (sample.source) expect(new URL(sample.source).protocol).toBe("https:");
      expect(sample.content.startsWith("<!-- kmark { page("), sample.id).toBe(true);
      expect(sample.content.trimEnd().endsWith("<!-- kmark } -->"), sample.id).toBe(true);
      expect(sample.content).not.toMatch(/https?:\/\/|file:\/\/|data:|<script/iu);
      expect(sample.content.match(/^<!-- --- -->\s*$/gmu) ?? [], sample.id).toHaveLength(sample.pageCount - 1);
      expect.soft(validateKmarkDocument(sample.content), language + "/" + sample.id).toEqual([]);
      bodies.add(sample.content);
    }
  }
  expect(bodies.size).toBe(180);
});

test("samples use Markdown headings and inherit the paper typography and theme", () => {
  for (const language of languages) {
    for (const { id, content } of getSampleTemplates(language)) {
      const label = language + "/" + id;
      // Cards, slides and posters can set a base size once in the opening page directive.
      const body = content.slice(content.indexOf("\n") + 1);
      expect(body, label).toMatch(/^# \S/mu);
      expect(body, label).not.toMatch(/<!-- kmark [^\n]*\b(?:font_size|mermaid_font_size):/u);
      expect(content, label).not.toMatch(/<!-- kmark [^\n]*\b(?:color|block_background|font_weight|line_height|letter_spacing):/u);
      expect(content, label).not.toMatch(/^\s*classDef\s|<br\s*\/?>/imu);
    }
  }
});

test("size, kind and field are searchable in the active language", () => {
  const find = (lang: string, query: string) => getSampleTemplates(lang).filter(s => matchesSample(s, query));
  expect(find("ja", "スライド")).toHaveLength(8);
  expect(find("ja", "１６：９ 営業").map(s => s.id)).toEqual(["proposal"]);
  expect(find("en", "slides 4:3")).toHaveLength(2);
  expect(find("zh", "A3 横向")).toHaveLength(4);
  expect(find("vi", "16:9 Kinh doanh").map(s => s.id)).toEqual(["proposal"]);
  expect(find("ko", "91x55")).toHaveLength(1);
  expect(find("ja", "正方形")).toHaveLength(1);
});

for (const language of languages) {
  test(`each ${language} sample renders at the listed paper size without overflow`, async () => {
    await document.fonts.ready;
    for (const sample of getSampleTemplates(language)) {
      const preview = await renderMarkdownPreview(sample.content, null, "a4");
      if (preview.mode !== "a4") throw new Error(sample.id + " did not render on paper");
      expect.soft(preview.pages.length, sample.id + " explicit pages").toBe(sample.pageCount);
      const [short, long] = formats[sample.size];
      const [width, height] = sample.orientation === "landscape" ? [long, short] : [short, long];
      for (const [index, page] of preview.pages.entries()) {
        const label = sample.id + " p" + (index + 1);
        expect.soft(page.pageStyle, label).toMatchObject({ width: width + "mm", height: height + "mm" });
        const body = document.createElement("template");
        body.innerHTML = page.html;
        expect.soft(body.content.textContent?.trim(), label).toBeTruthy();
        expect.soft(paginateA4RenderedPage(page).length, label + " physical pages").toBe(1);
      }
      const html = preview.pages.map(page => page.html).join("");
      if (sample.content.includes("dummy_image")) expect.soft(html, sample.id).toContain("<img");
      if (sample.content.includes("dummy_movie")) expect.soft(html, sample.id).toContain("<video");
      if (sample.content.includes("dummy_3d")) expect.soft(html, sample.id).toContain("data-kmark-model");
      if (/^(?:```|~~~)mermaid/mu.test(sample.content)) expect.soft(html, sample.id).toContain("<svg");
    }
  }, 60_000);
}
