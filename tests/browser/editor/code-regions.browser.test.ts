import { EditorState } from "@codemirror/state";
import { expect, test } from "vitest";
import { codeBlocks, codeContext, commentTokens, defaultIndent, indentation } from "../../../src/features/code/regions";

test("code regions preserve source positions, quotes, long delimiters and the primary info token", () => {
  const doc = "前😀\n\n> ````  ts title\n> let a = '🎨'\n>     b\n> ```\n> `````\nEnd";
  const state = EditorState.create({ doc });
  const [block] = codeBlocks(state.doc);
  expect(block).toMatchObject({
    from: doc.indexOf(">"), to: doc.indexOf("\nEnd"), language: "ts",
    infoFrom: doc.indexOf("ts title"), infoTo: doc.indexOf(" title"),
    bodyFrom: doc.indexOf("let"), bodyTo: doc.indexOf("> `````"),
    closed: true, fence: "````",
  });
  expect(block.lines.map(r => doc.slice(r.from, r.to))).toEqual(["let a = '🎨'", "    b", "```"]);
  const part = (pos: number) => codeContext(state, pos)?.part;
  expect(part(block.from + 3)).toBe("delimiter");
  expect(part(block.infoFrom - 2)).toBe("info");
  expect(part(block.infoTo)).toBe("info");
  expect(part(block.bodyFrom)).toBe("body");
  expect(part(block.bodyTo - 1)).toBe("body");
  expect(part(block.bodyTo)).toBe("delimiter");
  expect(part(block.to)).toBe("delimiter");
  expect(part(block.to + 1)).toBeUndefined();
});

test("a caret at EOF can edit an empty info token, an unfinished fence and indented code", () => {
  for (const [doc, part] of [
    ["```", "info"], ["~~~python", "info"], ["~~~\n", "body"],
    ["```\ntext\n", "body"], ["    text", "body"], ["~~~\n~~~", "delimiter"],
  ]) {
    const state = EditorState.create({ doc });
    const result = codeContext(state, doc.length);
    expect(result?.part, doc).toBe(part);
    if (part === "body" && doc.endsWith("\n")) {
      const lines = result!.block.lines;
      expect(lines[lines.length - 1]).toEqual({ from: doc.length, to: doc.length });
    }
  }
});

test("existing code takes precedence over preferences and defaults, with distinct comment syntaxes", () => {
  const doc = "```python\nif ok:\n  run()\n```\n\n~~~go\npackage main\n~~~";
  const state = EditorState.create({ doc });
  const [py, go] = codeBlocks(state.doc);
  const configured = { useTabs: false, width: 6 };
  expect(indentation(state, py, "python", configured)).toEqual({ useTabs: false, width: 2 });
  expect(indentation(state, go, "go", configured)).toEqual(configured);
  expect(indentation(state, go, "go")).toEqual({ useTabs: true, width: 4 });
  expect(defaultIndent("make").useTabs).toBe(true);
  expect(defaultIndent("python")).toEqual({ useTabs: false, width: 4 });
  expect(commentTokens("csharp")).toEqual({ line: "//", block: { open: "/*", close: "*/" } });
  expect(commentTokens("mermaid")).toEqual({ line: "%%" });
  expect(commentTokens("html")).toEqual({ block: { open: "<!--", close: "-->" } });
  expect(commentTokens("json")).toEqual({});
});

test("index follows immutable CodeMirror text snapshots across edits in a long plain document", () => {
  const state = EditorState.create({ doc: "ordinary words\n".repeat(5000) });
  expect(codeBlocks(state.doc)).toEqual([]);
  const from = state.doc.line(3000).from;
  const next = state.update({ changes: { from, insert: "~~~js\nx\n~~~\n" } }).state;
  const blocks = codeBlocks(next.doc);
  expect(blocks).toHaveLength(1);
  expect(codeContext(next, from + 6)?.block).toBe(blocks[0]);
  expect(codeBlocks(next.update({ selection: { anchor: from } }).state.doc)).toBe(blocks);
  expect(codeBlocks(state.doc)).toEqual([]);
});
