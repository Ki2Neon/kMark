import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { expect, test } from "vitest";
import "../../../src/App.css";
import { renderMermaidPreviewHtml } from "../../../src/adapters/browser/browserMermaidRenderer";
import { parseMermaidFontSizeNumber } from "../../../src/adapters/browser/browserMermaidFontSize";
import { DirtyIndicator } from "../../../src/ui/components/DirtyIndicator";
import {
  DEFAULT_PAGE_STYLE,
  DEFAULT_PREVIEW_TEXT_STYLE,
} from "../../../src/domain/preview";
import { mountPreview } from "../support/mountPreview";

test("Mermaid SVG is rendered into React preview DOM", async () => {
  const html = await renderMermaidPreviewHtml(
    '<div class="kmark-mermaid-block" data-kmark-mermaid-index="0"><div class="kmark-mermaid-rendered"></div><details class="kmark-mermaid-source"><pre><code>flowchart LR\nA--&gt;B</code></pre></details></div>',
    { revision: 1, strict: true, httpsHosts: [] },
  );
  const preview = mountPreview();
  try {
    preview.render({ mode: "standard", html, defaultPageStyle: DEFAULT_PAGE_STYLE,
      defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE });
    expect(preview.host.querySelector(".kmark-mermaid-rendered svg")).not.toBeNull();
  } finally {
    preview.dispose();
  }
});

test("Gantt relative sizes use the detached template's ancestor styles and viewport", () => {
  const template = document.createElement("template");
  template.innerHTML = '<div style="font-size: 12pt"><div style="font-size: 125%"></div></div>';
  const block = template.content.querySelector<HTMLElement>("div div")!;
  expect(parseMermaidFontSizeNumber("1.5em", block)).toBeCloseTo(30);
  expect(parseMermaidFontSizeNumber("50%", block)).toBeCloseTo(10);
  expect(parseMermaidFontSizeNumber("1rem", block)).toBeCloseTo(parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(parseMermaidFontSizeNumber("1vw", block)).toBeCloseTo(innerWidth / 100);
  expect(parseMermaidFontSizeNumber("1vh", block)).toBeCloseTo(innerHeight / 100);
  expect(parseMermaidFontSizeNumber("1vmax", block)).toBeCloseTo(Math.max(innerWidth, innerHeight) / 100);
  expect(parseMermaidFontSizeNumber("1vmin", block)).toBeCloseTo(Math.min(innerWidth, innerHeight) / 100);
});

test("Gantt converts points and honors the same init priority as other Mermaid diagrams", async () => {
  const render = async (mode: string, init = "") => {
    const html = await renderMermaidPreviewHtml(
      '<div class="kmark-mermaid-block" data-kmark-mermaid-index="0" data-kmark-mermaid-init-merge="' + mode
      + '" data-kmark-mermaid-gantt-font-size="12pt" data-kmark-mermaid-gantt-section-font-size="9pt">'
      + '<div class="kmark-mermaid-rendered"></div><details class="kmark-mermaid-source"><pre><code>' + init
      + "gantt\n  dateFormat YYYY-MM-DD\n  section Plan\n  Review :2026-01-01, 2d\n</code></pre></details></div>",
      { revision: 1, strict: true, httpsHosts: [] },
    );
    const template = document.createElement("template");
    template.innerHTML = html;
    expect(template.content.querySelector("svg")).not.toBeNull();
    return template.content.querySelector<HTMLElement>(".kmark-mermaid-block")!.style.getPropertyValue("--kmark-mermaid-font-size");
  };
  const init = '%%{init: {"gantt":{"fontSize":18}}}%%\n';
  expect(await render("merge")).toBe("16px");
  expect(await render("user-first", init)).toBe("18px");
  expect(await render("kmark-first", init)).toBe("16px");
  expect(await render("replace")).toBe("10px");
});

test("dirty indicator exposes saved and unsaved states in the browser", () => {
  const host = document.createElement("div");
  host.className = "editor-shell";
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(createElement(DirtyIndicator, { isDirty: true })));
    const indicator = host.querySelector<HTMLElement>(".editor-shell__dirty-indicator");
    expect(indicator).not.toBeNull();
    expect(indicator!.textContent).toBe("未保存の変更あり");
    expect(getComputedStyle(indicator!).opacity).toBe("1");
    flushSync(() => root.render(createElement(DirtyIndicator, { isDirty: false })));
    expect(indicator!.textContent).toBe("保存済み");
    expect(getComputedStyle(indicator!).opacity).toBe("0");
  } finally {
    flushSync(() => root.unmount());
    host.remove();
  }
});
