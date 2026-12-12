import { beforeAll, expect, test } from "vitest";
import { editKmarkFormat, inspectKmarkFormat } from "../../src/adapters/browser/browserRustCore";
import { initializeKmarkWeb } from "../../src/wasm/kmarkWeb";
import { elapsedMilliseconds, reportPerformance } from "./support/report";

beforeAll(initializeKmarkWeb);

test.each([50, 100, 200])("format inspection reuses source index across %i sections", sections => {
  const markdown = [
    "<!-- kmark define:main font_weight:bold -->",
    ...Array.from({ length: sections }, () =>
      "<!-- kmark { use:main -->\n\n" + "本文😀 **マーク** ".repeat(100) + "\n\n<!-- kmark } -->"),
  ].join("\n<!-- --- -->\n");
  const end = markdown.lastIndexOf("本文");
  const input = (anchor: number) => ({ markdown, ranges: [{ anchor, head: anchor + 2 }], mainIndex: 0 });
  const start = performance.now();
  const first = inspectKmarkFormat(input(end));
  const indexMs = elapsedMilliseconds(start);
  expect(first.params.font_weight.value).toBe("bold");
  const move = performance.now();
  for (let n = 0; n < 100; n++) {
    const offset = end - "本文😀 **マーク** ".length * n;
    expect(inspectKmarkFormat(input(offset)).params.font_weight.value).toBe("bold");
  }
  const move100Ms = elapsedMilliseconds(move);
  const edit = performance.now();
  const result = editKmarkFormat({ ...input(end), action: "set", values: { color: "red" } });
  const editMs = elapsedMilliseconds(edit);
  expect(result.error).toBeNull();
  expect(result.changes).toHaveLength(2);
  expect(result.changes[0].from).toBe(end);
  reportPerformance("kmark-format", "chromium-headless", {
    sections, length: markdown.length, indexMs, move100Ms, editMs,
  });
});
