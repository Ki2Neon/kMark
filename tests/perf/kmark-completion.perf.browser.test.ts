import { CompletionContext } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { beforeAll, expect, test } from "vitest";
import { kmarkDirectiveAt } from "../../src/domain/kmarkScopeSyntax";
import { completionMarkdown, createCodeMirrorKmarkCompletionSource } from "../../src/features/kmark-completion/adapter/codeMirrorKmarkCompletionSource";
import { validateKmarkDocument } from "../../src/features/kmark-completion/core/validateKmarkDirective";
import { initializeKmarkWeb } from "../../src/wasm/kmarkWeb";
import { elapsedMilliseconds, reportPerformance } from "./support/report";

beforeAll(initializeKmarkWeb);

const MOVES = 100;

function documentWithGroups(sections: number, commentLines: number) {
  const comments = "    // direction:vertical is disabled here 😀\n".repeat(commentLines);
  return Array.from({ length: sections }, (_, index) => [
    "<!-- kmark {",
    "  page(",
    comments + "    size:A4 direction:horizontal",
    '    header:true(left:"章 ' + index + ' 😀" font(size:10pt color:#666))',
    "  )",
    "  font(size:12pt /* weight:bold */)",
    "-->",
    "本文😀 **マーク** ".repeat(100),
    "<!-- kmark } -->",
  ].join("\n")).join("\n\n");
}

// Run the same source as the caret extension without the intentional UI idle
// delay. Include the editor's UTF-16 selection updates and cache invalidation.
test.each([
  { sections: 50, commentLines: 1 },
  { sections: 100, commentLines: 1 },
  { sections: 200, commentLines: 1 },
  { sections: 1, commentLines: 2_000 },
])("caret completion, sections=$sections, comment lines per section=$commentLines", async ({ sections, commentLines }) => {
  const markdown = documentWithGroups(sections, commentLines);
  const values = Array.from(markdown.matchAll(/horizontal/gu), (match) => match.index!);
  const body = markdown.lastIndexOf("本文");
  expect(values).toHaveLength(sections);
  const source = createCodeMirrorKmarkCompletionSource();
  let state = EditorState.create({ doc: markdown });
  const query = (anchor: number) => {
    state = state.update({ selection: { anchor } }).state;
    if (!kmarkDirectiveAt(completionMarkdown(state.doc), anchor)) return null;
    return source(new CompletionContext(state, anchor, true));
  };

  const end = values[values.length - 1];
  const first = performance.now();
  const initial = await query(end + 3);
  const firstMs = elapsedMilliseconds(first);
  expect(initial?.options.map((option) => option.label)).toEqual(expect.arrayContaining(["horizontal", "vertical"]));

  const samples: number[] = [];
  for (let n = 0; n < MOVES; n++) {
    const offset = values[(n * 37) % values.length];
    const started = performance.now();
    const result = await query(offset + 1 + (n % 9));
    samples.push(performance.now() - started);
    expect(result?.from).toBe(offset);
    expect(result?.to).toBe(offset + "horizontal".length);
    expect(result?.options.some((option) => option.label === "vertical")).toBe(true);
  }
  samples.sort((left, right) => left - right);
  const prose = performance.now();
  let inactive = 0;
  for (let n = 0; n < MOVES; n++) {
    if (await query(body - n) === null) inactive++;
  }
  const prose100Ms = elapsedMilliseconds(prose);
  expect(inactive).toBe(MOVES);

  const edit = performance.now();
  state = state.update({ changes: { from: end, to: end + "horizontal".length, insert: "vertical" } }).state;
  const changed = await query(end + 3);
  const editMs = elapsedMilliseconds(edit);
  expect(changed?.from).toBe(end);
  expect(changed?.to).toBe(end + "vertical".length);
  expect(changed?.options.some((option) => option.label === "horizontal")).toBe(true);

  const validation = performance.now();
  const warnings = validateKmarkDocument(state.doc.toString());
  const validationMs = elapsedMilliseconds(validation);
  expect(warnings).toEqual([]);
  reportPerformance("kmark-caret-completion", "chromium-headless", {
    sections, commentLines, sourceLengthUtf16: markdown.length, firstMs,
    move100Ms: Number(samples.reduce((sum, ms) => sum + ms, 0).toFixed(3)),
    moveP95Ms: Number(samples[Math.ceil(MOVES * 0.95) - 1].toFixed(3)),
    prose100Ms, editMs, validationMs,
  });
});
