import { afterEach, expect, test } from "vitest";
import "../../../src/App.css";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";

const body = document.createElement("div");
body.className = "markdown-body";
body.style.padding = "0";
afterEach(() => body.remove());

async function renderTable(directive: string) {
  const source = [
    "<!-- k " + directive + " align:left table_layout:auto -->",
    "| A | B | C |",
    "| --- | :---: | ---: |",
    "| x | yz | < |",
    "| ^ | y | z |",
  ].join("\n");
  const preview = await renderMarkdownPreview(source, null, "standard");
  if (preview.mode !== "standard") throw new Error("Expected a standard preview");
  body.innerHTML = preview.html;
  body.style.width = "480px";
  document.body.append(body);
  return body.querySelector("table")!;
}

function expectWidths(table: HTMLTableElement, expected: number[]) {
  const widths = Array.from(table.rows[0].cells, cell => cell.getBoundingClientRect().width);
  expect(widths).toHaveLength(expected.length);
  // A collapsed table border can consume a CSS pixel of the available width.
  widths.forEach((width, i) => expect(Math.abs(width - expected[i]), "column " + i).toBeLessThanOrEqual(1));
}

test("mixed lengths reserve a fixed column, then split the remainder without disturbing merged cells or alignment", async () => {
  const table = await renderTable("ratio:80px:1:3");
  expect(getComputedStyle(table).tableLayout).toBe("fixed");
  expectWidths(table, [80, 100, 300]);
  body.style.width = "640px";
  expectWidths(table, [80, 140, 420]);
  expect(Array.from(table.rows[0].cells, cell => getComputedStyle(cell).textAlign)).toEqual(["left", "center", "right"]);
  expect(table.rows[1].cells[0].rowSpan).toBe(2);
  expect(table.rows[1].cells[1].colSpan).toBe(2);
  expect(Math.abs(table.rows[1].cells[1].getBoundingClientRect().width - 560)).toBeLessThanOrEqual(1);
});

test("fixed tracks size the table in CSS pixels and pure weights scale to the available width", async () => {
  const fixed = await renderTable("ratio:72pt:100px:25.4mm");
  expectWidths(fixed, [96, 100, 96]);
  expect(Math.abs(fixed.getBoundingClientRect().width - 292)).toBeLessThanOrEqual(1);
  const equal = await renderTable("ratio:1:1:1");
  expectWidths(equal, [160, 160, 160]);
});

test("a table moves as one block without changing its column ratios or alignment", async () => {
  const preview = await renderMarkdownPreview([
    "<!-- k height:220px -->", "<!-- k { layout:row ratio:1:1 height:fit margin:auto 0 0 auto -->",
    "<!-- k width:240px ratio:1:2:1 align:left valign:top -->",
    "| A | B | C |", "| --- | :---: | ---: |", "| x | y | z |", "",
    "Next", "<!-- } -->",
  ].join("\n"), null, "standard");
  if (preview.mode !== "standard") throw new Error("Expected a standard preview");
  body.innerHTML = preview.html;
  body.style.width = "640px";
  document.body.append(body);
  const table = body.querySelector("table")!;
  const slot = table.closest(".kmark-ratio-slot")!.getBoundingClientRect();
  const box = table.getBoundingClientRect();
  expect(box.right).toBeCloseTo(slot.right, 0);
  expect(box.bottom).toBeCloseTo(slot.bottom, 0);
  expectWidths(table, [60, 120, 60]);
  expect(Array.from(table.rows[1].cells, cell => getComputedStyle(cell).textAlign)).toEqual(["left", "center", "right"]);
  expect(getComputedStyle(table.rows[1].cells[0]).verticalAlign).toBe("top");
});

test("invalid or mismatched tracks keep normal table layout and Markdown alignment", async () => {
  for (const value of ["1,2", "1,0,1", "1,2em,2"]) {
    const table = await renderTable("ratio:" + value);
    expect(table.querySelector("colgroup")).toBeNull();
    expect(getComputedStyle(table).tableLayout).toBe("auto");
    expect(getComputedStyle(table.rows[0].cells[2]).textAlign).toBe("right");
  }
});
