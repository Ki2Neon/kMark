import { expect, test } from "vitest";
import { preparePortableBody } from "../../../src/adapters/browser/portableDocumentRenderer";
import { renderMarkdownPreviewWithWasm } from "../../../src/wasm/kmarkWeb";

test("the export body contains inert media, nested SVG assets and clickable links without local paths", async () => {
  const { html, resources } = await preparePortableBody(`
    <p data-source-line-start="2"><a href="#a">見出し</a><a href="https://example.org/">リンク</a>
      <a data-kmark-attachment-source="../spec.pdf">資料</a>
      <img src="file:///C:/secret/img.png">
      <video src="clip.webm" data-kmark-video-source="clip.webm" poster="cover.jpg"></video>
      <span class="kmark-model-viewer" data-kmark-model-source="part.obj"
        data-kmark-model-display-src="part_converted.glb" data-kmark-model-convert-up="z"
        data-kmark-model-poster="thumbnail.jpg"></span>
      <svg><image xlink:href="https://example.org/draw.png"></image>
        <style>.a{fill:url(#brush);background:url(https://example.org/bg.png)}</style>
      </svg>
    </p>`, []);
  expect(resources.map(({ source }) => source)).toEqual([
    "../spec.pdf", "file:///C:/secret/img.png", "clip.webm", "cover.jpg",
    "part.obj", "thumbnail.jpg", "https://example.org/draw.png", "https://example.org/bg.png",
  ]);
  expect(resources.every(({ location }) => location === "3行")).toBe(true);
  expect(resources[4].modelParams).toBe("3d_convert_up:z");
  for (const { source } of resources) expect(html).not.toContain(source);
  expect(html).not.toContain("part_converted.glb");
  expect(html).toContain('href="#a"');
  expect(html).toContain('href="https://example.org/"');
  expect(html).toContain('data-kmark-asset-xlink-href="r6"');
  expect(html).toContain("fill:url(#brush);background:url(#kmark-asset:r7)");
});

test("portable diagram snapshots render in both schemes and report each failed diagram", async () => {
  const source = [
    "```mermaid\nflowchart LR\nAlpha-->Beta\n```",
    "```dot\ndigraph D { One -> Two }\n```",
    "```plantuml\n@startuml\nAlice -> Bob: Demo\n@enduml\n```",
    "```mermaid\ninvalid diagram\n```",
    "```dot\n\n```",
  ].join("\n\n");
  const preview = await renderMarkdownPreviewWithWasm(source);
  if (preview.mode !== "standard") throw new Error("expected continuous HTML");
  const { html, resources } = await preparePortableBody(preview.html, []);
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  expect(resources.map(({ source }) => source)).toEqual(["図 4", "図 5"]);
  expect(resources.every(({ issue }) => issue)).toBe(true);
  expect(root.querySelectorAll(".kmark-portable-missing")).toHaveLength(2);
  expect(root.querySelectorAll(".kmark-generated-svg-source")).toHaveLength(0);
  for (const scheme of ["light", "dark"]) {
    expect(root.querySelectorAll(`[data-kmark-color-scheme="${scheme}"] .kmark-generated-svg-rendered > svg, [data-kmark-color-scheme="${scheme}"] .kmark-persistent-generated-svg-diagram > svg`)).toHaveLength(3);
  }
  const ids = Array.from(root.querySelectorAll("[id]"), (element) => element.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(html).not.toContain("invalid diagram");
});
