import { commands } from "vitest/browser";
import { expect, test } from "vitest";
import { preparePortableBody } from "../../src/adapters/browser/portableDocumentRenderer";
import type { PortableExportRequest } from "../../src/contracts/generated";
import { loadPortableViewerAssets } from "../../src/portable-viewer/loadPortableViewerAssets";
import { initializeKmarkWeb } from "../../src/wasm/kmarkWeb";

declare module "vitest/browser" {
  interface BrowserCommands {
    portableFixture(input: string | PortableExportRequest): Promise<string>;
  }
}

test.each(["local", "dummy"])("a moved portable HTML opens offline with %s media, diagrams, links and attachments", async kind => {
  await initializeKmarkWeb();
  const source = [
    "<!-- k border_size:2px -->\n# Portable\nShared caption",
    ...(kind === "dummy" ? [
      "<!-- kmark dummy_text:32(lang:en) -->",
      "<!-- kmark dummy_image:true -->",
      "<!-- kmark dummy_movie:true video_poster:photo.png -->",
      "<!-- kmark dummy_3d:true -->",
    ] : [
      "![Photo](photo.png)",
      "<!-- kmark video_poster:photo.png -->\n![Movie](sample.webm)",
      "![Model](model.obj)",
    ]),
    "[Attachment](../配布資料.bin)",
    "[Start](#portable) [External](https://example.org/guide)",
    "| A | B |\n| --- | --- |\n| one | two |\n|   |   |",
    "```js\nconst offline = true;\n```",
    "```mermaid\ngraph LR\nA --> B\n```",
    "```plantuml\n@startuml\nAlice -> Bob\n@enduml\n```",
    "```dot\ndigraph G { x -> y; }\n```",
  ].join("\n\n");
  const rawHtml = await commands.portableFixture(source);
  const body = await preparePortableBody(rawHtml, []);
  expect(body.resources.filter(item => item.issue)).toEqual([]);
  if (kind === "dummy") {
    expect(body.html).toContain("Alice was beginning");
    expect(body.resources.filter(item => item.source.startsWith("kmark-dummy:"))).toHaveLength(3);
  }
  const { css, script } = await loadPortableViewerAssets(true);
  expect(body.html).toContain('class="kmark-code-keyword"');
  expect(css).toContain(".kmark-code-keyword");
  const report = await commands.portableFixture({
    title: "Portable",
    filePath: null,
    html: body.html,
    resources: body.resources,
    css,
    runtime: script,
  });
  expect(report).toContain("offline");
});
