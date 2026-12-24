import { expect, test, vi } from "vitest";
import { commands } from "vitest/browser";
import "../../../src/App.css";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { fitPreviewTables } from "../../../src/adapters/browser/browserTableLayout";
import { printMarkdownDocument } from "../../../src/infra/printDocument";
import { mountPreview } from "../support/mountPreview";

test.each(["standard", "a4"] as const)("%s preview and print reserve one line for empty table cells", async (mode) => {
  // Force an entire continuation sheet of blank rows between page breaks.
  const emptyRows = mode === "a4" ? 70 : 1;
  const source = [
    ...(mode === "a4" ? ["<!-- k font_size:14px line_height:1.75 table_cell_padding_y:3px ratio:1:1 -->"] : []),
    "|   |   |",
    "| --- | --- |",
    "| A | B |",
    "| A |   |",
    "|   | < |",
    "| " + "word ".repeat(40) + "|   |",
    ...Array(emptyRows).fill("|    |    |"),
  ].join("\n");
  const rendered = await renderMarkdownPreview(source, null, mode);
  const verify = (root: ParentNode) => {
    const headers = root.querySelectorAll(".markdown-body thead tr");
    const rows = root.querySelectorAll<HTMLTableRowElement>(".markdown-body tbody tr");
    expect(headers.length).toBeGreaterThan(mode === "a4" ? 2 : 0);
    expect(rows).toHaveLength(4 + emptyRows);
    const line = rows[0].getBoundingClientRect().height;
    expect(line).toBeGreaterThan(0);
    expect(rows[2].cells[0].colSpan).toBe(2);
    expect(rows[3].getBoundingClientRect().height).toBeGreaterThan(line);
    for (const row of [...headers, rows[2], ...Array.from(rows).slice(4)]) {
      expect(row.textContent).toBe("");
      expect(row.getBoundingClientRect().height).toBeCloseTo(line, 0);
    }
    expect(rows[1].getBoundingClientRect().height).toBeCloseTo(line, 0);
  };

  const preview = mountPreview();
  try {
    preview.render(rendered);
    if (mode === "a4") {
      await vi.waitFor(() => expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull());
    }
    verify(preview.host);
    await commands.emulateMedia("print");
    await printMarkdownDocument(rendered.mode === "a4"
      ? { displayMode: "a4", title: "Empty rows", pages: rendered.pages }
      : { displayMode: "standard", title: "Empty rows", html: rendered.html }, {
      async printWindow(frame) {
        expect(frame.matchMedia("print").matches).toBe(true);
        verify(frame.document);
      },
    });
  } finally {
    await commands.emulateMedia("screen");
    preview.dispose();
  }
});

test("empty cells follow table_fit shrink and recover when the table fits again", () => {
  const root = document.createElement("div");
  root.className = "markdown-body";
  root.style.padding = "0";
  root.innerHTML = '<table data-kmark-table-fit="shrink" style="font-size:20px;line-height:1.5"><tbody>'
    + '<tr><td><span style="display:inline-block;width:18em">A</span></td></tr>'
    + '<tr><td></td></tr></tbody></table>';
  document.body.append(root);
  try {
    const rows = root.querySelectorAll("tr");
    const fit = (width: string) => {
      root.style.width = width;
      fitPreviewTables(root);
      const height = rows[0].getBoundingClientRect().height;
      expect(rows[1].getBoundingClientRect().height).toBeCloseTo(height, 0);
      return height;
    };
    const narrow = fit("320px");
    expect(fit("480px")).toBeGreaterThan(narrow);
  } finally {
    root.remove();
  }
});

test.each(["standard", "a4"] as const)("%s tables keep four different sides in preview and print", async mode => {
  const source = [
    "<!-- k table_cell_padding_left:12px table_cell_padding_x:8px table_cell_padding_bottom:6px table_cell_padding:2px table_fit:off -->",
    "| Head |\n| --- |\n| Text |",
  ].join("\n");
  const rendered = await renderMarkdownPreview(source, null, mode);
  const verify = (root: ParentNode) => {
    const cells = root.querySelectorAll("th, td");
    expect(cells).toHaveLength(2);
    for (const cell of cells) {
      expect(cell.ownerDocument.defaultView!.getComputedStyle(cell).padding).toBe("2px 8px 6px 12px");
    }
  };
  const preview = mountPreview();
  try {
    preview.render(rendered);
    if (mode === "a4") {
      await vi.waitFor(() => expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull());
    }
    verify(preview.host);
    await printMarkdownDocument(rendered.mode === "a4"
      ? { displayMode: "a4", title: "Cell padding", pages: rendered.pages }
      : { displayMode: "standard", title: "Cell padding", html: rendered.html }, {
      async printWindow(frame) { verify(frame.document); },
    });
  } finally {
    preview.dispose();
  }
});

test("table fitting preserves asymmetric padding across shrink, resize, repeated fit and off", () => {
  const root = document.createElement("div");
  root.className = "markdown-body";
  root.style.cssText = "width:320px;padding:0";
  root.innerHTML = '<table style="--kmark-table-cell-padding-left:8px;--kmark-table-cell-padding-right:24px;'
    + '--kmark-table-cell-padding-top:18px;--kmark-table-cell-padding-bottom:6px">'
    + '<tbody><tr><td><span style="display:inline-block;width:300px">Content</span></td></tr></tbody></table>';
  document.body.append(root);
  try {
    const table = root.querySelector("table")!;
    const cell = table.querySelector("td")!;
    const fit = (mode: string) => {
      table.dataset.kmarkTableFit = mode;
      fitPreviewTables(root);
      const css = getComputedStyle(cell);
      return [css.paddingTop, css.paddingRight, css.paddingBottom, css.paddingLeft].map(parseFloat);
    };
    expect(fit("off")).toEqual([18, 24, 6, 8]);
    expect(fit("shrink")).toEqual([6, 6, 2, 2]);
    const narrow = fit("auto");
    expect(narrow[3]).toBeGreaterThan(2);
    expect(narrow[3]).toBeLessThan(8);
    expect(narrow[1]).toBeCloseTo(narrow[3] * 3);
    expect(narrow[0]).toBeCloseTo(narrow[2] * 3);
    expect(fit("auto")).toEqual(narrow);
    root.style.width = "480px";
    expect(fit("auto")).toEqual([18, 24, 6, 8]);
    fit("shrink");
    expect(fit("off")).toEqual([18, 24, 6, 8]);
  } finally {
    root.remove();
  }
});
