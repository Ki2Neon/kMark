import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { expect, test } from "vitest";
import "../../../src/App.css";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { printMarkdownDocument } from "../../../src/infra/printDocument";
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

function ganttSource(spacing: string): string {
  return [
    "<!-- k mermaid_gantt_font_size:12px mermaid_gantt_text_line_height:1.5 " + spacing + " -->",
    // Make the last bar reach the right edge so only its left side has room.
    "~~~mermaid", '%%{init: {"gantt":{"rightPadding":5}}}%%', "gantt", "  dateFormat YYYY-MM-DD", "  section Plan",
    "  Review :a, 2026-01-01, 3d", "  Finish :b, 2026-01-04, 3d", "~~~",
  ].join("\n");
}

function ganttLabels(root: ParentNode) {
  const tasks = [...root.querySelectorAll<SVGRectElement>("rect.task")];
  const labels = [...root.querySelectorAll<SVGTextElement>("text")].filter(el => ["Review", "Finish"].includes(el.textContent!.trim()));
  expect(tasks).toHaveLength(2);
  expect(labels).toHaveLength(2);
  return tasks.map((task, index) => {
    const attr = (node: SVGElement, name: string) => Number(node.getAttribute(name));
    return {
      x: attr(task, "x"), y: attr(task, "y"), width: attr(task, "width"), height: attr(task, "height"),
      labelX: attr(labels[index], "x"), labelY: attr(labels[index], "y"), label: labels[index],
    };
  });
}

test("Gantt padding moves labels within date boundaries and moves overflow outside in preview and print", async () => {
  const render = async (spacing: string) => {
    const result = await renderMarkdownPreview(ganttSource(spacing), null, "standard");
    if (result.mode !== "standard") throw new Error("Expected standard preview");
    const template = document.createElement("template");
    template.innerHTML = result.html;
    return { html: result.html, bars: ganttLabels(template.content) };
  };
  const base = await render("mermaid_gantt_bar_padding_y:4");
  const inset = await render("mermaid(gantt(bar(padding(left:12 x:4 top:10 y:4))))");
  for (const [i, bar] of inset.bars.entries()) {
    expect(bar.width).toBe(base.bars[i].width);
    expect(bar.x).toBe(base.bars[i].x);
    expect(bar.height).toBe(32);
    expect(bar.labelY).toBeCloseTo(bar.y + bar.height / 2 + 3);
    expect(bar.labelX).toBeCloseTo(bar.x + bar.width / 2 + 4);
  }
  const overflow = await render("mermaid_gantt_bar_padding_x:5000 mermaid_gantt_bar_padding_bottom:10");
  const verify = (bars: ReturnType<typeof ganttLabels>) => {
    expect(bars[0].label.classList.contains("taskTextOutsideRight")).toBe(true);
    expect(bars[1].label.classList.contains("taskTextOutsideLeft")).toBe(true);
    expect(bars[0].labelX).toBeGreaterThan(bars[0].x + bars[0].width);
    expect(bars[1].labelX).toBeLessThan(bars[1].x);
    for (const [i, bar] of bars.entries()) {
      expect(bar.width).toBe(base.bars[i].width);
      expect(bar.labelY).toBeCloseTo(bar.y + bar.height / 2 - 3);
    }
  };
  verify(overflow.bars);
  await printMarkdownDocument({ displayMode: "standard", title: "Gantt", html: overflow.html }, {
    async printWindow(frame) { verify(ganttLabels(frame.document)); },
  });
  const fraction = await render("mermaid_gantt_bar_padding_left:.5");
  expect(fraction.bars[0].labelX).toBeCloseTo(base.bars[0].labelX + 0.25);
  const fixed = await render("mermaid_gantt_bar_height:30 mermaid_gantt_bar_padding_top:36");
  expect(fixed.bars[0].height).toBe(30);
  expect(fixed.bars[0].labelY).toBeLessThan(fixed.bars[0].y + 30);
  const replace = await render("mermaid_init_merge:replace mermaid_gantt_bar_padding_x:5000");
  expect(replace.bars[0].label.classList.contains("taskText")).toBe(true);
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
