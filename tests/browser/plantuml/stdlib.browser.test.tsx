import { expect, test } from "vitest";
import "../../../src/App.css";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { mountPreview } from "../support/mountPreview";

async function renderPlantUml(source: string) {
  const result = await renderMarkdownPreview(`\`\`\`plantuml\n${source}\n\`\`\``, null, "standard", {
    revision: 1,
    documentKey: crypto.randomUUID(),
    plantumlRenderEpoch: 0,
    plantumlHttpsHosts: [],
    strictGeneratedSvg: true,
  });
  const preview = mountPreview();
  preview.render(result);
  return preview;
}

test("bundled PlantUML stdlib listing renders offline as SVG", async () => {
  const preview = await renderPlantUml("@startuml catalog\n' bundled libraries\nstdlib\n@enduml");
  try {
    const svg = preview.host.querySelector(".kmark-persistent-generated-svg-block svg");
    expect(svg).not.toBeNull();
    expect(svg!.textContent).toContain("Bundled PlantUML Standard Libraries");
    expect(svg!.textContent).toContain("AdaML");
    expect(svg!.textContent).not.toContain("Classy");
  } finally {
    preview.dispose();
  }
});

test("AdaML is read on demand as a local PlantUML document", async () => {
  const preview = await renderPlantUml([
    "@startuml", "!include <adaml/AdaML>", 'begin_package_spec("Parts")',
    'subprogram("Proc")', "end()", "@enduml",
  ].join("\n"));
  try {
    const svg = preview.host.querySelector(".kmark-persistent-generated-svg-block svg");
    expect(svg).not.toBeNull();
    expect(svg!.textContent).not.toMatch(/Fatal parsing error|cannot include|Syntax Error/iu);
    expect(svg!.textContent).toContain("Proc");
    expect(svg!.textContent).toContain("Parts");
  } finally {
    preview.dispose();
  }
});

test.each([
  ["bootstrap1.12.1/bootstrap", "bi-globe"],
  ["bootstrap1.13.1/bootstrap", "bi-globe"],
  ["cloudinsight/all", "server"],
  ["material2.1.19/document", "ma_document"],
  ["material7.4.47/Animal/all", "mdiBat"],
  ["tupadr3/font-awesome-6/house", "house"],
])("filtered %s still renders a local sprite", async (include, sprite) => {
  const preview = await renderPlantUml([
    "@startuml", `!include <${include}>`, `rectangle "<$${sprite}> Local diagram" as A`, "@enduml",
  ].join("\n"));
  try {
    const svg = preview.host.querySelector(".kmark-persistent-generated-svg-block svg");
    expect(svg).not.toBeNull();
    expect(svg!.textContent).not.toMatch(/Fatal parsing error|cannot include|Syntax Error/iu);
    expect(svg!.textContent).toContain("Local diagram");
    expect(svg!.textContent).not.toContain("<$");
    expect(svg!.querySelector("path, image, polygon")).not.toBeNull();
  } finally {
    preview.dispose();
  }
});

test.each(["missing/X", "classy/core", "material7.4.47/Animal/Linux"])("%s produces an error SVG without remote fallback", async include => {
  const preview = await renderPlantUml(`@startuml\n!include <${include}>\n@enduml`);
  try {
    const svg = preview.host.querySelector(".kmark-persistent-generated-svg-block svg");
    expect(svg).not.toBeNull();
    expect(svg!.textContent).toMatch(/Fatal parsing error|cannot include|Syntax Error/u);
  } finally {
    preview.dispose();
  }
});
