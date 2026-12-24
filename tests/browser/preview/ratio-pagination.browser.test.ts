import { expect, test, vi } from "vitest";
import "../../../src/App.css";
import { paginateA4RenderedPage } from "../../../src/adapters/browser/browserA4Pagination";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { syncA4PageLayout } from "../../../src/adapters/browser/browserPageLayout";
import {
  DEFAULT_PAGE_CHROME_CONFIG,
  DEFAULT_PAGE_NUMBER_CONFIG,
  DEFAULT_PREVIEW_TEXT_STYLE,
  type RenderedPreviewPage,
} from "../../../src/domain/preview";
import { printMarkdownDocument } from "../../../src/infra/printDocument";
import { mountPreview } from "../support/mountPreview";

const pageStyle = {
  width: "600px", height: "600px",
  marginTop: "40px", marginRight: "40px", marginBottom: "40px", marginLeft: "40px",
};

function page(html: string): RenderedPreviewPage {
  return {
    html, pageStyle, textStyle: DEFAULT_PREVIEW_TEXT_STYLE,
    pageNumberConfig: DEFAULT_PAGE_NUMBER_CONFIG, pageChromeConfig: DEFAULT_PAGE_CHROME_CONFIG,
  };
}

function before(height: number): string {
  return `<p style="height:${height}px;margin:0">before</p>`;
}

/** Fixed HTML fixtures exercise the pagination adapter independently of the source parser. */
function column(items: string[], tracks = "1,2", explicitHeight = ""): string {
  const rows = tracks.split(",");
  const fixed = rows.filter((row) => row.endsWith("px"));
  const template = rows.map((row) => row.endsWith("px")
    ? `calc(${row} * var(--kmark-ratio-shrink,1))`
    : `minmax(0,${row}fr)`).join(" ");
  return `<div class="kmark-scope" data-kmark-ratio="column" data-kmark-tracks="${tracks}"
    data-kmark-static-height="${fixed.reduce((sum, row) => sum + parseFloat(row), 0)}"
    data-kmark-ratio-fixed="${rows.length === fixed.length}" data-kmark-ratio-height="${explicitHeight}"
    style="display:grid;grid-template-rows:${template};--kmark-ratio-shrink:1;
      gap:calc(10px * var(--kmark-ratio-shrink,1));height:${explicitHeight || "auto"}">${items.map((item) =>
      `<div class="kmark-ratio-slot"><div class="kmark-ratio-content">${item}</div></div>`).join("")}</div>`;
}

function mountMeasured(html: string, zoom = 1, style: RenderedPreviewPage["pageStyle"] = pageStyle): HTMLElement {
  const host = document.createElement("div");
  host.style.transform = `scale(${zoom})`;
  host.innerHTML = `<div class="preview-section__page-frame" style="width:${style.width};height:${style.height};
    padding:${style.marginTop} ${style.marginRight} ${style.marginBottom} ${style.marginLeft}">
    <main class="preview-section__page markdown-body markdown-body--a4">${html}</main></div>`;
  document.body.append(host);
  return host;
}

function heights(root: ParentNode, zoom = 1): number[] {
  return Array.from(root.querySelectorAll(".kmark-ratio-slot"), (slot) =>
    Math.round(slot.getBoundingClientRect().height / zoom));
}

test("rendered 1:2 grid after 40mm on A4 allocates 72mm and 144mm with one 7mm gap", async () => {
  const rendered = await renderMarkdownPreview(
    "<!-- k { layout:col ratio:1:2 gap:7mm -->\nOne\n\nTwo\n<!-- } -->", null, "a4",
  );
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const mm = 96 / 25.4;
  const parts = paginateA4RenderedPage({
    ...rendered.pages[0],
    html: before(40 * mm) + rendered.pages[0].html,
    pageStyle: {
      width: "210mm", height: "297mm",
      marginTop: "16mm", marginRight: "16mm", marginBottom: "18mm", marginLeft: "16mm",
    },
  });
  expect(parts).toHaveLength(1);
  const host = mountMeasured(parts[0].html, 0.75, parts[0].pageStyle);
  try {
    expect(syncA4PageLayout(host)).toBe(false);
    expect(heights(host, mm * 0.75)).toEqual([72, 144]);
    const grid = host.querySelector(".kmark-scope")!.getBoundingClientRect();
    expect(grid.height / (mm * 0.75)).toBeCloseTo(223, 1);
  } finally {
    host.remove();
  }
});

test.each(["nested", "wrap"])("centers six paragraphs in a 3 x 2 %s layout on screen and in print", async mode => {
  const source = [
    "<!-- k width:480px height:240px -->",
    ...(mode === "nested" ? [
      "<!-- k { layout:col ratio:1:1 -->",
      "<!-- k { layout:row(align:center valign:center) ratio:1:1:1 -->", "A", "", "B", "", "C", "<!-- } -->", "",
      "<!-- k { layout:row ratio:1:1:1 layout_align:center layout_valign:center -->", "D", "", "E", "", "F", "<!-- } -->",
    ] : [
      "<!-- k { layout:row ratio:1:1:1 wrap:true layout(align:center valign:center) -->",
      "A", "", "B", "", "C", "", "D", "", "E", "", "F",
    ]),
    "<!-- } -->",
  ].join("\n");
  const rendered = await renderMarkdownPreview(source, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const sheet = page(rendered.pages[0].html);
  const parts = paginateA4RenderedPage(sheet);
  expect(parts).toHaveLength(1);
  const check = (root: ParentNode) => {
    const grid = root.querySelector("[data-kmark-ratio]")!;
    const bounds = grid.getBoundingClientRect();
    const blocks = grid.querySelectorAll("p");
    expect(blocks).toHaveLength(6);
    blocks.forEach((p, i) => {
      const rect = p.getBoundingClientRect();
      const slot = p.closest(".kmark-ratio-slot")!.getBoundingClientRect();
      expect(slot.width).toBeCloseTo(160, 1);
      expect(slot.height).toBeCloseTo(120, 1);
      expect(rect.width).toBeLessThan(40);
      expect(rect.height).toBeLessThan(40);
      const range = p.ownerDocument.createRange();
      range.selectNodeContents(p);
      const text = range.getBoundingClientRect();
      expect(Math.abs(text.left + text.width / 2 - bounds.left - (i % 3 + 0.5) * 160)).toBeLessThan(2);
      expect(Math.abs(text.top + text.height / 2 - bounds.top - (Math.floor(i / 3) + 0.5) * 120)).toBeLessThan(4);
    });
  };
  const host = mountMeasured(parts[0].html);
  try {
    check(host);
    await printMarkdownDocument({ displayMode: "a4", title: "3 x 2", pages: [sheet] }, {
      async printWindow(frame) { check(frame.document); },
    });
  } finally {
    host.remove();
  }
});

test.each(["fixed", "fit"])("a nested column keeps its own %s height rule on repeated paper layout", async mode => {
  const rendered = await renderMarkdownPreview([
    "<!-- k width:480px height:360px -->", "<!-- k { layout:row ratio:1:1 -->",
    ...(mode === "fit" ? ["<!-- k height:fit margin:auto -->"] : []),
    "<!-- k { layout:col ratio:" + (mode === "fixed" ? "100px:100px" : "1:1") + " -->",
    "A", "", "B", "<!-- } -->", "", "C", "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const host = mountMeasured(rendered.pages[0].html);
  try {
    const column = host.querySelector('[data-kmark-ratio="column"]')!;
    const initial = column.getBoundingClientRect().height;
    for (let pass = 0; pass < 2; pass++) {
      expect(syncA4PageLayout(host)).toBe(false);
      const box = column.getBoundingClientRect();
      const area = column.parentElement!.getBoundingClientRect();
      if (mode === "fit") {
        expect(box.height).toBeLessThan(100);
        expect(box.height).toBeCloseTo(initial, 1);
        expect(box.top - area.top).toBeCloseTo((area.height - box.height) / 2, 1);
      } else {
        expect(box.height).toBeCloseTo(360, 1);
        expect(column.children[0].getBoundingClientRect().height).toBeCloseTo(100, 1);
      }
    }
  } finally {
    host.remove();
  }
});

test("the first and continuation sheets of a long table retain its fixed and weighted columns", async () => {
  const rows = Array.from({ length: 55 }, (_, i) => "| " + i + " | name | notes |");
  const rendered = await renderMarkdownPreview([
    "<!-- k ratio:80px:1:3 -->", "| # | Item | Notes |", "| --- | :---: | ---: |", ...rows,
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const parts = paginateA4RenderedPage({ ...rendered.pages[0], pageStyle });
  expect(parts.length).toBeGreaterThan(1);
  let total = 0;
  for (const part of parts) {
    const host = mountMeasured(part.html, 1);
    try {
      const table = host.querySelector("table")!;
      expect(table.querySelectorAll("colgroup col")).toHaveLength(3);
      const [fixed, second, third] = Array.from(table.rows[0].cells, c => c.getBoundingClientRect().width);
      expect(Math.abs(fixed - 80)).toBeLessThan(1);
      expect(Math.abs(second * 3 - third)).toBeLessThan(2);
      total += table.tBodies[0].rows.length;
    } finally {
      host.remove();
    }
  }
  expect(total).toBe(rows.length);
});

test("paper reserves the current page remainder and shrinks prose and tables without losing rows", () => {
  const rows = Array.from({ length: 90 }, (_, i) => `<tr><td>row ${i}</td></tr>`).join("");
  const group = column([`<p>${"content ".repeat(350)}</p>`, `<table><tbody>${rows}</tbody></table>`]);
  const pages = paginateA4RenderedPage(page(before(120) + group + "<p>after</p>"));
  expect(pages).toHaveLength(2);
  expect(pages[0].html).toContain("before");
  expect(pages[0].html).toContain("row 89");
  expect(pages[1].html).toContain("after");
  for (const zoom of [1, 0.65, 1.5]) {
    const host = mountMeasured(pages[0].html, zoom);
    try {
      for (let pass = 0; pass < 2; pass += 1) {
        expect(syncA4PageLayout(host)).toBe(false);
        expect(heights(host, zoom)).toEqual([130, 260]);
        expect(host.querySelectorAll("tr")).toHaveLength(90);
        for (const slot of host.querySelectorAll(".kmark-ratio-slot")) {
          const item = slot.querySelector("p, table")!.getBoundingClientRect();
          expect(item.height).toBeGreaterThan(0);
          expect(item.bottom).toBeLessThanOrEqual(slot.getBoundingClientRect().bottom + 0.1);
        }
      }
    } finally {
      host.remove();
    }
  }
});

test("wrapping repeats vertical tracks across columns and preserves alignment after shrinking", async () => {
  for (const align of ["center", "right"]) {
    const rendered = await renderMarkdownPreview(
      `<!-- k { layout:col ratio:1:2 gap:10px wrap:true margin:${align === "center" ? "0 auto" : "0 0 0 auto"} -->\n`
      + "content ".repeat(250) + "\n\nSecond\n\nThird\n<!-- } -->", null, "a4",
    );
    if (rendered.mode !== "a4") throw new Error("Expected paper mode");
    const parts = paginateA4RenderedPage(page(before(120) + rendered.pages[0].html));
    expect(parts).toHaveLength(1);
    const host = mountMeasured(parts[0].html);
    try {
      expect(heights(host)).toEqual([130, 260, 130]);
      const slots = host.querySelectorAll(".kmark-ratio-slot");
      const first = slots[0].getBoundingClientRect();
      const third = slots[2].getBoundingClientRect();
      expect(third.top).toBeCloseTo(first.top, 1);
      expect(third.left).toBeGreaterThan(first.right);
      const content = slots[0].querySelector("p")!.getBoundingClientRect();
      const anchor = (rect: DOMRect) => align === "center" ? rect.left + rect.width / 2 : rect.right;
      expect(anchor(content)).toBeCloseTo(anchor(first), 0);
    } finally {
      host.remove();
    }
  }
});

test.each(["row", "col"])("an explicit 100% fills the %s track, and a default block fits its text in print too", async axis => {
  const vertical = axis === "col";
  const size = vertical ? "height" : "width";
  const start = vertical ? "top" : "left";
  const placement = "layout(align:center valign:center) valign:center align:center";
  const rendered = await renderMarkdownPreview([
    `<!-- k { layout:${axis} ratio:1:2 gap:10px ${placement} -->`,
    `<!-- k ${size}:100% border_size:1px padding:4px -->`, "A", "",
    "<!-- k border_size:1px padding:4px -->", "B",
    "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const source = page(rendered.pages[0].html);
  const check = (root: ParentNode) => {
    const slots = root.querySelectorAll(".kmark-ratio-slot");
    expect(slots).toHaveLength(2);
    const [first, second] = Array.from(slots, slot => slot.getBoundingClientRect());
    expect(second[size]).toBeCloseTo(2 * first[size], 0);
    for (const [index, slot] of slots.entries()) {
      const frame = slot.getBoundingClientRect();
      const p = slot.querySelector("p")!;
      const box = p.getBoundingClientRect();
      const range = p.ownerDocument.createRange();
      range.selectNodeContents(p);
      const text = range.getBoundingClientRect();
      if (index === 0) expect(box[size]).toBeCloseTo(frame[size], 0);
      else expect(box[size]).toBeLessThan(frame[size] / 2);
      const center = frame[start] + frame[size] / 2;
      expect(box[start] + box[size] / 2).toBeCloseTo(center, 0);
      expect(Math.abs(text[start] + text[size] / 2 - center)).toBeLessThan(4);
    }
  };
  const preview = mountPreview();
  try {
    preview.render({ mode: "a4", pages: [source], defaultPageStyle: pageStyle, defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE });
    await vi.waitFor(() => {
      expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull();
      check(preview.host);
    });
    await printMarkdownDocument({ displayMode: "a4", title: "Track sizing", pages: [source] }, {
      async printWindow(frame) { check(frame.document); },
    });
  } finally {
    preview.dispose();
  }
});

test.each(["row", "column"])("paper and print place each %s block after shrinking and remeasurement", async axis => {
  const slotWidth = axis === "row" ? 255 : 520;
  const rendered = await renderMarkdownPreview([
    `<!-- k height:${axis === "row" ? 200 : 410}px -->`,
    `<!-- k { layout:${axis} ratio:1:1 gap:10px -->`,
    "<!-- k width:160px height:400px layout_align:right layout_valign:bottom -->", "Tall", "",
    `<!-- k width:${2 * slotWidth}px height:100px layout(align:left valign:bottom) -->`, "Wide",
    "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const source = { ...rendered.pages[0], pageStyle };
  const parts = paginateA4RenderedPage(source);
  expect(parts).toHaveLength(1);
  function assertPositions(root: ParentNode) {
    const slots = root.querySelectorAll(".kmark-ratio-slot");
    expect(slots).toHaveLength(2);
    // Each 200px high slot forces a 50% scale on a different axis.
    const tallSlot = slots[0].getBoundingClientRect();
    const wideSlot = slots[1].getBoundingClientRect();
    const tall = slots[0].querySelector("p")!.getBoundingClientRect();
    const wide = slots[1].querySelector("p")!.getBoundingClientRect();
    expect(tall.width / tallSlot.width).toBeCloseTo(80 / slotWidth, 3);
    expect(tall.height).toBeCloseTo(tallSlot.height, 0);
    expect(tall.right).toBeCloseTo(tallSlot.right, 0);
    expect(wide.height / wideSlot.height).toBeCloseTo(50 / 200, 3);
    expect(wide.width).toBeCloseTo(wideSlot.width, 0);
    expect(wide.bottom).toBeCloseTo(wideSlot.bottom, 0);
  }
  const measured = mountMeasured(parts[0].html, 0.75);
  try {
    for (let pass = 0; pass < 3; pass++) {
      expect(syncA4PageLayout(measured)).toBe(false);
      assertPositions(measured);
    }
    // Once the blocks fit, neither scale nor translation may survive the previous pass.
    const blocks = measured.querySelectorAll<HTMLElement>(".kmark-ratio-content > p");
    blocks[0].style.height = "120px";
    blocks[1].style.width = "180px";
    expect(syncA4PageLayout(measured)).toBe(false);
    for (const [index, block] of blocks.entries()) {
      expect(block.parentElement!.style.transform).toBe("");
      const slot = block.closest(".kmark-ratio-slot")!.getBoundingClientRect();
      const rect = block.getBoundingClientRect();
      expect(rect.bottom).toBeCloseTo(slot.bottom, 1);
      if (index === 0) expect(rect.right).toBeCloseTo(slot.right, 1);
      else expect(rect.left).toBeCloseTo(slot.left, 1);
    }
  } finally {
    measured.remove();
  }

  const preview = mountPreview();
  try {
    preview.render({ mode: "a4", pages: [source], defaultPageStyle: pageStyle, defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE });
    await vi.waitFor(() => {
      expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull();
      assertPositions(preview.host);
    });
    await printMarkdownDocument({ displayMode: "a4", title: "Block placement", pages: [source] }, {
      async printWindow(frame) {
        assertPositions(frame.document);
      },
    });
  } finally {
    preview.dispose();
  }
});

test("a ratio column advances intact only when the current sheet has no space", () => {
  const group = column(["<p>first</p>", "<p>second</p>"]);
  const full = paginateA4RenderedPage(page(before(490) + '<h3 style="height:30px;margin:0">title</h3>' + group));
  expect(full).toHaveLength(2);
  expect(full[0].html).toContain("title");
  expect(full[0].html).not.toContain("first");
  expect(full[1].html).toContain("second");
  const tiny = paginateA4RenderedPage(page(before(518) + group));
  expect(tiny).toHaveLength(1);
  const host = mountMeasured(tiny[0].html);
  try {
    for (const item of host.querySelectorAll(".kmark-ratio-content p")) {
      expect(item.getBoundingClientRect().height).toBeGreaterThan(0);
      expect(item.getBoundingClientRect().bottom).toBeLessThanOrEqual(host.querySelector("main")!.getBoundingClientRect().top + 520.1);
    }
  } finally {
    host.remove();
  }
});

test("column height limits, fixed lengths and nested slots use the nearest available box", () => {
  const items = ["<p>one</p>", "<p>two</p>"];
  const cases: [string, number[]][] = [
    [column(items, "90px,1"), [90, 300]],
    [column(items, "1,2", "310px"), [100, 200]],
    [column(items, "1,2", "900px"), [130, 260]],
    [column(items, "90px,50px"), [90, 50]],
    [column(items, "290px,500px"), [145, 250]],
    [column([column(items, "1,1"), "two"]), [130, 60, 60, 260]],
  ];
  for (const [group, expected] of cases) {
    const parts = paginateA4RenderedPage(page(before(120) + group));
    expect(parts).toHaveLength(1);
    const host = mountMeasured(parts[0].html);
    try {
      expect(heights(host)).toEqual(expected);
      expect(syncA4PageLayout(host)).toBe(false);
      expect(heights(host)).toEqual(expected);
    } finally {
      host.remove();
    }
  }
});

const svg = '<div data-kmark-generated-svg-page-fit="contain"><div class="kmark-generated-svg-rendered">'
  + '<svg viewBox="0 0 100 200" style="display:block;width:var(--kmark-page-fit-contain-width,100%);height:auto">'
  + '<rect width="100" height="200"/></svg></div></div>';

test("fixed overflow with a fitted diagram has stable positive fractional space on repeated reflows", () => {
  const host = mountMeasured(before(120) + column([svg, "second"], "1,800px"));
  try {
    expect(syncA4PageLayout(host)).toBe(false);
    const initial = heights(host);
    expect(initial[0]).toBeGreaterThan(0);
    expect(initial[1]).toBeGreaterThan(0);
    for (let pass = 0; pass < 3; pass += 1) {
      expect(syncA4PageLayout(host)).toBe(false);
      expect(heights(host)).toEqual(initial);
    }
  } finally {
    host.remove();
  }
});

test("a bounded row fits wide code in both the paper layout and print document", async () => {
  const rendered = await renderMarkdownPreview([
    "<!-- k height:240px -->", "<!-- k { layout:row ratio:1:1 -->",
    "```text", "wide".repeat(60), "```", "", "Other", "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const pages = paginateA4RenderedPage(page(rendered.pages[0].html));
  expect(pages).toHaveLength(1);
  const check = (root: ParentNode) => {
    const pre = root.querySelector("pre")!;
    const code = pre.querySelector("code")!.getBoundingClientRect();
    const slot = pre.closest(".kmark-ratio-slot")!.getBoundingClientRect();
    expect(pre.scrollWidth).toBeLessThanOrEqual(pre.clientWidth + 1);
    expect(code.width).toBeGreaterThan(0);
    expect(code.right).toBeLessThanOrEqual(slot.right + 0.1);
  };
  const host = mountMeasured(pages[0].html);
  try {
    check(host);
    await printMarkdownDocument({ displayMode: "a4", title: "Wide code", pages }, {
      async printWindow(frame) { check(frame.document); },
    });
  } finally {
    host.remove();
  }
});

test("fixed tracks account for borders and padding, and wide code fits without horizontal clipping", async () => {
  const rendered = await renderMarkdownPreview(
    "<!-- k padding:8px border_size:2px -->\n<!-- k { layout:col ratio:180px:90px gap:10px -->\n"
    + "\n```text\n" + "wide".repeat(140) + "\n```\n\nTwo\n<!-- } -->", null, "a4",
  );
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const parts = paginateA4RenderedPage(page(before(120) + rendered.pages[0].html + "<p>after</p>"));
  expect(parts).toHaveLength(1);
  const host = mountMeasured(parts[0].html);
  try {
    expect(heights(host)).toEqual([180, 90]);
    const grid = host.querySelector(".kmark-scope")!.getBoundingClientRect();
    expect(grid.height).toBeCloseTo(300, 0);
    const code = host.querySelector("code")!.getBoundingClientRect();
    const slot = host.querySelector(".kmark-ratio-slot")!.getBoundingClientRect();
    expect(code.width).toBeGreaterThan(0);
    expect(code.right).toBeLessThanOrEqual(slot.right + 0.1);
  } finally {
    host.remove();
  }
});

test.each(["row", "column"])("page_fit_contain uses the whole %s slot before right/bottom placement", async axis => {
  const rendered = await renderMarkdownPreview([
    `<!-- k height:${axis === "row" ? 100 : 200}px -->`,
    `<!-- k { layout:${axis} ratio:1:1 margin:auto 0 0 auto -->`,
    "<!-- k width:page_fit_contain height:page_fit_contain -->",
    "![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='80'%20height='40'/%3E)",
    "", "Second", "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const host = mountMeasured(rendered.pages[0].html);
  try {
    const img = host.querySelector("img")!;
    await img.decode();
    for (let pass = 0; pass < 3; pass++) {
      expect(syncA4PageLayout(host)).toBe(false);
      const slot = host.querySelector(".kmark-ratio-slot")!.getBoundingClientRect();
      const box = img.getBoundingClientRect();
      expect(box.width).toBeCloseTo(200, 0);
      expect(box.height).toBeCloseTo(100, 0);
      expect(box.right).toBeCloseTo(slot.right, 0);
      expect(box.bottom).toBeCloseTo(slot.bottom, 0);
    }
  } finally {
    host.remove();
  }
});

test("page_fit subtracts individual media margins and keeps its alignment in print", async () => {
  const rendered = await renderMarkdownPreview([
    "<!-- k height:180px -->",
    "<!-- k { layout:row(align:right valign:bottom) ratio:1:1 align:right valign:top -->",
    "<!-- k width:page_fit height:page_fit margin(top:7px right:13px bottom:11px left:5px) padding_left:4px -->",
    "![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='80'%20height='40'/%3E)",
    "", "Second", "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const sheet = page(rendered.pages[0].html);
  const host = mountMeasured(sheet.html);
  function check(root: ParentNode) {
    const slot = root.querySelector(".kmark-ratio-slot")!.getBoundingClientRect();
    const img = root.querySelector("img")!;
    const box = img.getBoundingClientRect();
    for (const [actual, expected] of [
      [box.left - slot.left, 5], [box.top - slot.top, 7],
      [slot.right - box.right, 13], [slot.bottom - box.bottom, 11],
    ]) expect(actual).toBeCloseTo(expected, 0);
    const style = img.ownerDocument.defaultView!.getComputedStyle(img);
    expect(style.objectPosition).toBe("100% 0%");
    expect(style.paddingLeft).toBe("4px");
  }
  try {
    await host.querySelector("img")!.decode();
    for (let pass = 0; pass < 3; pass++) {
      expect(syncA4PageLayout(host)).toBe(false);
      check(host);
    }
    await printMarkdownDocument({ displayMode: "a4", title: "Image insets", pages: [sheet] }, {
      async printWindow(frame) { check(frame.document); },
    });
  } finally {
    host.remove();
  }
});

test("nested columns resolve percentage height before applying the margin limit", async () => {
  const rendered = await renderMarkdownPreview([
    "<!-- k height:400px -->", "<!-- k { layout:col ratio:1:1 -->",
    ...[50, 100].flatMap(percent => [
      `<!-- k height:${percent}% margin_top:20px margin_bottom:20px -->`,
      "<!-- k { layout:col ratio:1:1 -->", "A", "", "B", "<!-- } -->", "",
    ]),
    "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const host = mountMeasured(rendered.pages[0].html, 0.75);
  try {
    for (let pass = 0; pass < 3; pass++) {
      expect(syncA4PageLayout(host)).toBe(false);
      const inner = host.querySelectorAll(".kmark-ratio-content > .kmark-scope");
      expect(Array.from(inner, grid => Math.round(grid.getBoundingClientRect().height / 0.75))).toEqual([100, 160]);
    }
  } finally {
    host.remove();
  }
});

test("a bottom-aligned nested layout uses the full slot as its percentage basis on every pass", async () => {
  const rendered = await renderMarkdownPreview([
    "<!-- k height:320px -->",
    "<!-- k { layout:row(align:right valign:bottom) ratio:1:1 -->",
    "<!-- k width:50% height:50% -->",
    "<!-- k { layout:col ratio:1:1 -->", "A", "", "B", "<!-- } -->", "", "C", "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected paper mode");
  const host = mountMeasured(rendered.pages[0].html);
  try {
    for (let pass = 0; pass < 3; pass++) {
      expect(syncA4PageLayout(host)).toBe(false);
      const slot = host.querySelector(".kmark-ratio-slot")!.getBoundingClientRect();
      const inner = host.querySelector('[data-kmark-ratio="column"]')!.getBoundingClientRect();
      expect(inner.width).toBeCloseTo(slot.width / 2, 1);
      expect(inner.height).toBeCloseTo(slot.height / 2, 1);
      expect(inner.bottom).toBeCloseTo(slot.bottom, 1);
      expect(inner.right).toBeCloseTo(slot.right, 1);
    }
  } finally {
    host.remove();
  }
});

test("page_fit_contain follows its slot in both live preview and the print document", async () => {
  const source = page(before(120) + column([svg, "second"]));
  const preview = mountPreview();
  function assertLayout(root: ParentNode): void {
    const slots = root.querySelectorAll(".kmark-ratio-slot");
    expect(slots).toHaveLength(2);
    const bounds = slots[0].getBoundingClientRect();
    const image = slots[0].querySelector("svg")!.getBoundingClientRect();
    expect(image.height).toBeCloseTo(bounds.height, 0);
    expect(image.width).toBeCloseTo(bounds.height / 2, 0);
    expect(root.querySelectorAll(".preview-section__page-frame")).toHaveLength(1);
  }
  try {
    preview.render({ mode: "a4", pages: [source], defaultPageStyle: pageStyle, defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE });
    await vi.waitFor(() => {
      expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull();
      assertLayout(preview.host);
    });
    await printMarkdownDocument({ displayMode: "a4", title: "Ratio", pages: [source] }, {
      async printWindow(printWindow) {
        assertLayout(printWindow.document);
      },
    });
  } finally {
    preview.dispose();
  }
});

test("an image loaded after initial layout is refitted without changing its aspect or the slot heights", async () => {
  const source = page(before(120) + column(['<img style="display:block" alt="late">', "second"]));
  const preview = mountPreview();
  try {
    preview.render({ mode: "a4", pages: [source], defaultPageStyle: pageStyle, defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE });
    await vi.waitFor(() => {
      expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull();
    });
    const image = preview.host.querySelector("img")!;
    const initial = heights(preview.host);
    image.src = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%221200%22/%3E";
    await image.decode();
    await vi.waitFor(() => {
      expect(heights(preview.host)).toEqual(initial);
      const slot = preview.host.querySelector(".kmark-ratio-slot")!.getBoundingClientRect();
      const bounds = image.getBoundingClientRect();
      expect(bounds.height).toBeCloseTo(slot.height, 0);
      expect(bounds.width).toBeCloseTo(slot.height / 6, 0);
      expect(image.naturalHeight / image.naturalWidth).toBe(6);
      expect(getComputedStyle(image).objectFit).toBe("contain");
    });
    // A style-only change does not dispatch another load event.
    image.style.width = "10px";
    await vi.waitFor(() => {
      const frame = preview.host.querySelector(".preview-section__page-frame")!.getBoundingClientRect();
      expect(image.getBoundingClientRect().width).toBeCloseTo(10 * frame.width / 600, 1);
    });
  } finally {
    preview.dispose();
  }
});
