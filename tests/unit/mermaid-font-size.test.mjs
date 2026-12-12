import assert from "node:assert/strict";
import { test } from "vitest";
import { parseMermaidFontSizeNumber as px } from "../../src/adapters/browser/browserMermaidFontSize.ts";

test("Gantt font sizes convert physical CSS lengths to CSS pixels", () => {
  for (const length of ["72pt", "6pc", "1in", "25.4mm", "2.54cm", "96px", "96", 96]) {
    assert.ok(Math.abs(px(length) - 96) < 1e-9, String(length));
  }
  assert.equal(px("10.5pt"), 14);
  assert.equal(px(".5pc"), 8);
  for (const invalid of ["", "0pt", "-1", "20abc", "Infinity", NaN, undefined, "9px;color:red"]) {
    assert.equal(px(invalid), undefined);
  }
});
