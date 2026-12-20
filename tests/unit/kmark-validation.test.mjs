import assert from "node:assert/strict";
import { test } from "vitest";
import { collectKmarkDirectiveOccurrences } from "../../src/features/kmark-completion/core/scanKmarkDirectives.ts";
import { validateKmarkDocument } from "../../src/features/kmark-completion/core/validateKmarkDirective.ts";
import { warningText } from "../../src/features/kmark-completion/adapter/kmarkWarningText.ts";

test("ratio syntax and track count warnings preserve UTF-16 ranges and locale", () => {
  const table = "\r\n| A | B |\r\n| --- | --- |\r\n| x | y |";
  assert.deepEqual(validateKmarkDocument("<!--k table(ratio:1, 80px) -->" + table), []);
  assert.deepEqual(validateKmarkDocument("<!--k { layout:col(ratio:1:2) -->\nA\n\nB\n<!--k } -->"), []);
  for (const source of [
    "📄\r\n<!--k table(ratio:1:1:1) -->" + table,
    "📄\n<!--k { layout:col ratio:1:1:1 -->\nA\n\nB\n<!--k } -->",
  ]) {
    const warnings = validateKmarkDocument(source);
    assert.equal(warnings.length, 1, source);
    const { range, message } = warnings[0];
    assert.equal(source.slice(range.start, range.end), "ratio:1:1:1");
    assert.equal(message, "Ratio count mismatch. Expected 2, found 3.");
    for (const language of ["ja", "en", "zh", "ko", "vi"]) {
      assert.match(warningText(message, language), /2.*3/u);
      if (language !== "en") assert.notEqual(warningText(message, language), message);
    }
  }
  const invalid = validateKmarkDocument("<!--k ratio:1:0:1 -->" + table);
  assert.equal(invalid.length, 1);
  assert.match(invalid[0].message, /Invalid value for ratio/u);
});

test("standalone ratio applies only to a table and all grouped forms share the same key", () => {
  for (const directive of ["ratio:1:2", "table(ratio:1:2)", "layout(ratio:1:2)", "table_ratio:1:2", "layout_ratio:1:2"]) {
    const source = "<!-- k " + directive + " -->\nBody";
    const warnings = validateKmarkDocument(source);
    assert.equal(warnings.length, 1, source);
    assert.match(warnings[0].message, /Parameter not applicable here/u);
    assert.match(source.slice(warnings[0].range.start, warnings[0].range.end), /ratio$/u);
  }
  const duplicates = validateKmarkDocument("<!-- k table(ratio:1:1) ratio:1:2 -->\n| A | B |\n| - | - |");
  assert.deepEqual(duplicates.map(w => w.message), ["Duplicate parameter: ratio"]);
  assert.deepEqual(validateKmarkDocument("<!-- k /* ratio:1:1 */ -->\nBody"), []);
});

test("validation skips fenced directives and resolves definitions across CRLF", () => {
  const markdown = [
    "<!-- k define:hero -->",
    "`<!-- k use:missing -->`",
    "~~~md",
    "<!-- k use:missing -->",
    "~~~",
    "<!-- k use:hero -->",
    "<!-- k { -->",
    "<!-- k } -->",
  ].join("\r\n");
  assert.equal(collectKmarkDirectiveOccurrences(markdown).length, 4);
  assert.deepEqual(validateKmarkDocument(markdown), []);
});

test("scanner ignores fenced directives but finds multiline and adjacent comments", () => {
  assert.equal(
    collectKmarkDirectiveOccurrences("```md\n<!-- k use:missing -->\n```\n<!-- k use:hero -->").length,
    1,
  );
  assert.equal(
    collectKmarkDirectiveOccurrences("<!--\nk use:hero\n--> <!-- k use:hero -->").length,
    2,
  );
});
