import { expect, test, vi } from "vitest";
import "../../../src/App.css";
import { createBrowserMarkdownDocumentPrinter } from "../../../src/adapters/browser/browserMarkdownDocumentPrinter";
import { prepareA4PrintPreview } from "../../../src/ui/components/prepareA4PrintPreview";
import {
  bootstrapBrowserPreviewSession,
  renderMarkdownPreview,
} from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { preparePortableBody } from "../../../src/adapters/browser/portableDocumentRenderer";
import { renderMarkdownPreviewWithWasm } from "../../../src/wasm/kmarkWeb";
import { createKmarkSuggestions } from "../../../src/features/kmark-completion/core/createKmarkSuggestions";
import { validateKmarkDocument } from "../../../src/features/kmark-completion/core/validateKmarkDirective";

const samples = [
  "<!-- kmark dummy_image:true width:128px -->",
  "<!-- kmark dummy_movie:true video_loop:true -->",
  "<!-- kmark dummy_3d:true 3d_view:iso -->",
].join("\n");

test("independent sample blocks have completion, validation, paper output and offline export", async () => {
  expect(validateKmarkDocument(samples)).toEqual([]);
  for (const [source, label] of [
    ["dummy_text:10(lang:", "zh-Hant"], ["dummy_movie:true video_", "video_loop"],
    ["dummy_3d:true 3d_", "3d_view"], ["dummy_", "dummy_image"],
  ]) {
    const prefix = "<!-- kmark " + source;
    const result = createKmarkSuggestions({ markdown: prefix + " -->", cursorOffset: prefix.length });
    expect(result.items.map(item => item.label)).toContain(label);
  }
  expect(validateKmarkDocument("<!-- k dummy_text:0(lang:xx) -->")).toHaveLength(2);
  const raw = await renderMarkdownPreviewWithWasm(samples);
  if (raw.mode !== "standard") throw new Error("Expected continuous mode");
  const { html, resources } = await preparePortableBody(raw.html, []);
  expect(resources.map(item => item.source)).toEqual([
    "kmark-dummy:coast.svg", "kmark-dummy:sea.webm", "kmark-dummy:gears.glb",
  ]);
  expect(html).not.toContain("kmark-dummy:");

  const paper = await renderMarkdownPreview(samples, null, "a4");
  if (paper.mode !== "a4") throw new Error("Expected paper mode");
  const body = document.createElement("div");
  body.innerHTML = paper.pages[0].html;
  expect(body.innerHTML).not.toContain("kmark-dummy:");
  const image = body.querySelector("img")!;
  await image.decode();
  expect(image.style.width).toBe("128px");
  const video = body.querySelector("video")!;
  expect(video.loop).toBe(true);
  await vi.waitFor(() => expect(video.videoWidth).toBeGreaterThan(0), { timeout: 5000 });
  const model = body.querySelector<HTMLElement>("[data-kmark-model-display-src]")!;
  expect(model.dataset.kmarkModelView).toBe("iso");
  const url = new URL(model.dataset.kmarkModelDisplaySrc!);
  expect(url.origin).toBe(location.origin);
  const glb = await (await fetch(url)).arrayBuffer();
  expect(new TextDecoder().decode(glb.slice(0, 4))).toBe("glTF");
});

test("inline samples keep Markdown structure and offline export references", async () => {
  const content = [
    "# **<!-- k dummy_text:5(lang:en) -->**",
    "- <!-- k dummy_image:true width:128px -->",
    "- <!-- k dummy_movie:true video_loop:true -->",
    "- <!-- k dummy_3d:true 3d_view:iso -->",
  ].join("\n");
  const raw = await renderMarkdownPreviewWithWasm(content);
  if (raw.mode !== "standard") throw new Error("Expected continuous mode");
  const { html, resources } = await preparePortableBody(raw.html, []);
  const root = new DOMParser().parseFromString(html, "text/html");
  expect(root.querySelector("h1 strong")?.textContent).toBe("Alice");
  expect(root.querySelectorAll("li")).toHaveLength(3);
  expect(resources.map(item => item.source)).toEqual([
    "kmark-dummy:coast.svg", "kmark-dummy:sea.webm", "kmark-dummy:gears.glb",
  ]);
});

test.each(["block", "inline"])("paper printing prepares a built-in photo, video still and rendered 3D view (%s)", async placement => {
  const content = placement === "inline" ? samples.split("\n").map(line => "- " + line).join("\n") : samples;
  const source = content.replace("video_loop:true", "width:120px video_poster_time:0.7s")
    .replace("3d_view:iso", "width:160px height:120px 3d_view:iso");
  const result = await renderMarkdownPreview(source, null, "a4");
  if (result.mode !== "a4") throw new Error("Expected paper mode");
  const printer = createBrowserMarkdownDocumentPrinter({
    prepareA4Preview: prepareA4PrintPreview,
    async printWindow(printWindow) {
      const doc = printWindow.document;
      const image = doc.querySelector<HTMLImageElement>('img[alt="kMark image"]')!;
      await image.decode();
      expect(image.naturalWidth).toBeGreaterThan(0);
      const video = doc.querySelector("video")!;
      expect(video.currentTime).toBeCloseTo(0.7, 1);
      expect(video.readyState).toBeGreaterThanOrEqual(HTMLMediaElement.HAVE_CURRENT_DATA);
      expect(video.paused && !video.controls).toBe(true);
      const frame = doc.querySelector<HTMLImageElement>(".kmark-model-canvas img")!;
      expect(frame.src.startsWith("data:image/png")).toBe(true);
      expect(frame.naturalWidth).toBeGreaterThan(0);
    },
  });
  await printer.print({displayMode: "a4", sourceFileName: "samples.md", pages: result.pages});
});

test("language changes invalidate session previews without changing authored text or explicit choices", async () => {
  const sessionId = crypto.randomUUID();
  const content = "<!-- k dummy_text:12 -->\n<!-- k dummy_text:12(lang:en) -->";
  await bootstrapBrowserPreviewSession({ sessionId, content, revision: 1, isDirty: false });
  const render = async (dummyLanguage: string) => {
    const result = await renderMarkdownPreview(null, null, "standard", {
      revision: 1, documentRevision: 1, documentKey: sessionId, documentSessionId: sessionId,
      syntax: { underscoreUnderline: true, doubleUnderscoreUnderline: false, dummyLanguage },
      plantumlRenderEpoch: 0, plantumlHttpsHosts: [],
    });
    if (result.mode !== "standard") throw new Error("Expected continuous mode");
    const root = document.createElement("div");
    root.innerHTML = result.html;
    return Array.from(root.querySelectorAll("p"), element => element.textContent);
  };
  const [japanese, english] = await render("ja");
  expect(japanese).toContain("吾輩");
  expect(english).toContain("Alice");
  expect(await render("en")).toEqual([english, english]);
  expect(await render("ja")).toEqual([japanese, english]);
});
