import { history, undoDepth } from "@codemirror/commands";
import { EditorSelection, EditorState, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { KmarkFormatting } from "../../../src/adapters/editor/codeMirrorKmarkFormatting";
import type { FormatHistoryItem } from "../../../src/domain/formatHistory";
import type { BlockInsert } from "../../../src/domain/kmarkFormat";
import { markdownTableCommands } from "../../../src/features/table-assist/adapter/codeMirrorMarkdownTableEditExtension";
import { createWebEditorDocument, initializeKmarkWeb, markWebEditorDocumentSaved, snapshotWebEditorDocument } from "../../../src/wasm/kmarkWeb";

beforeAll(async () => { await initializeKmarkWeb(); });
let dispose = () => {};
afterEach(() => dispose());

function editor(doc: string) {
  const formatting = new KmarkFormatting();
  const items: FormatHistoryItem[] = [];
  const stop = formatting.subscribeHistory(item => items.push(item));
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({ doc, extensions: [history(), formatting.extension] }),
  });
  formatting.attach(view);
  dispose = () => {
    stop();
    formatting.attach(null);
    view.destroy();
  };
  const source = () => view.state.doc.toString();
  const select = (start: number, end = start) => view.dispatch({ selection: EditorSelection.single(start, end) });
  const type = (text: string) => view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type" });
  return { items, formatting, source, select, type, view, stop };
}

const compactTable = "<!-- k align:center ratio:3:2 -->\n|名前|数|\n|-|-|\n|山田|12|";
const alignedTable = "<!-- k align:center ratio:3:2 -->\n| 名前 | 数  |\n| ---- | --- |\n| 山田 | 12  |";

test("open aligns every table once and preserves CRLF, code, unmarked numbers and the preview mirror", async () => {
  const combine = (a: string, b: string) => [a, "~~~\n" + compactTable + "\n~~~", b].join("\n\n");
  const raw = combine(compactTable, "|a|b|\n|:-|-:|\n|1|2|");
  const aligned = combine(alignedTable, "| a    |    b |\n| :--- | ---: |\n| 1    |    2 |");
  for (const [source, previewMirror, content, isDirty] of [
    [raw, false, aligned, true], [aligned, false, aligned, false], [raw, true, raw, false],
  ] as const) {
    const document = await createWebEditorDocument({
      content: source.replace(/\n/gu, "\r\n"), revision: 4, isDirty: false, previewMirror,
    });
    try {
      expect(snapshotWebEditorDocument(document)).toMatchObject({
        content, isDirty, revision: 4, lineEnding: "crlf", documentLengthUtf16: content.length,
      });
      markWebEditorDocumentSaved(document);
      expect(snapshotWebEditorDocument(document).isDirty).toBe(false);
    } finally {
      document.free();
    }
  }
});

test("pasting a table aligns the entire document in one undo step with list repairs", () => {
  const original = compactTable + "\n\n";
  const { view, select, source, formatting } = editor(original);
  select(original.length);
  const paste = "9. 🍀\n\nx|y\n-|-:\na|7";
  view.dispatch({ ...view.state.replaceSelection(paste), userEvent: "input.paste" });
  const expected = alignedTable + "\n\n1. 🍀\n\n| x   |    y |\n| --- | ---: |\n| a   |    7 |";
  expect(source()).toBe(expected);
  expect(view.state.selection.main.head).toBe(expected.length);
  expect(undoDepth(view.state)).toBe(1);
  formatting.history("undo");
  expect(source()).toBe(original);
  formatting.history("redo");
  expect(source()).toBe(expected);
});

test("a completed separator aligns both tables without formatting partial input or fenced examples", () => {
  const original = compactTable + "\n\n";
  const { select, source, type } = editor(original);
  select(original.length);
  const literal = "~~~\n|x|y|\n|-|-|\n~~~\n\n";
  type(literal);
  expect(source()).toBe(original + literal);
  const partial = "|a|b|\n|:-:|-";
  for (const ch of partial) type(ch);
  expect(source()).toBe(original + literal + partial);
  type("|");
  expect(source()).toBe(alignedTable + "\n\n" + literal + "|   a   | b   |\n| :---: | --- |");
});

test.each(["toolbar", "grid"])("%s table insertion realigns prior tables and keeps the selection in the new one", (kind) => {
  const original = compactTable + "\n\n";
  const { view, select, source, formatting, items } = editor(original);
  select(original.length);
  if (kind === "toolbar") {
    expect(formatting.run({ action: "insertBlock", block: { kind: "table", rows: 2, columns: 2, label: "列" }, values: {} })).toBe(true);
  } else {
    markdownTableCommands["table.insert"](view);
    const grid = document.querySelector<HTMLElement>(".cm-markdownTableInsertDialog__grid")!;
    for (const key of ["ArrowDown", "ArrowRight", "Enter"]) {
      grid.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    }
  }
  expect(source().startsWith(alignedTable + "\n\n")).toBe(true);
  expect(view.state.selection.main.head).toBeGreaterThan(alignedTable.length);
  expect(items).toHaveLength(1);
  expect(undoDepth(view.state)).toBe(1);
  formatting.history("undo");
  expect(source()).toBe(original);
});

test("the grid preserves both boundaries when it replaces the only blank between tables", () => {
  const original = compactTable + "\n\n|X|\n|-|\n|1|";
  const { view, select, source, formatting } = editor(original);
  select(compactTable.length + 1);
  markdownTableCommands["table.insert"](view);
  document.querySelector<HTMLElement>(".cm-markdownTableInsertDialog__grid")!
    .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  const blocks = source().split("\n\n");
  expect(blocks).toHaveLength(3);
  expect(blocks[0]).toBe(alignedTable);
  expect(blocks[1]).toMatch(/^\| [^|]+1 *\|\n\| -+ \|$/u);
  expect(blocks[2]).toBe("| X   |\n| --- |\n| 1   |");
  expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(6);
  formatting.history("undo");
  expect(source()).toBe(original);
});

test("list normalization marks only an actually changed document dirty on open", async () => {
  const original = "7. A\r\n- [x] B\r\n\r\n9. C";
  const corrected = "1. A\n2. B\n\n1. C";
  for (const [content, previewMirror, expected, isDirty] of [
    [original, false, corrected, true],
    [corrected, false, corrected, false],
    [original, true, original.replace(/\r/gu, ""), false],
  ] as const) {
    const document = await createWebEditorDocument({ content, revision: 1, isDirty: false, previewMirror });
    try {
      expect(snapshotWebEditorDocument(document)).toMatchObject({
        content: expected, isDirty, documentLengthUtf16: expected.length,
        lineEnding: content === original ? "crlf" : "lf",
      });
      markWebEditorDocumentSaved(document);
      expect(snapshotWebEditorDocument(document).isDirty).toBe(false);
    } finally {
      document.free();
    }
  }
});

test("list markers follow their first sibling during paste and preserve unrelated literals", () => {
  const { view, source, formatting } = editor("");
  const pasted = "9. 🍀\n- [x] B\n  * [x] b1\n  9. b2\n4. C\n\n- [x] D\n4. E\n\n~~~\n3. test\n~~~";
  const corrected = "1. 🍀\n2. B\n   * [x] b1\n   * [ ] b2\n3. C\n\n- [x] D\n- [ ] E\n\n~~~\n3. test\n~~~";
  view.dispatch({ ...view.state.replaceSelection(pasted), userEvent: "input.paste" });
  expect(source()).toBe(corrected);
  expect(view.state.selection.main.head).toBe(corrected.length);
  formatting.history("undo");
  expect(source()).toBe("");
  formatting.history("redo");
  expect(source()).toBe(corrected);
});

test("list numbers correct mistakes immediately, preserving the caret and literal code", () => {
  const { view, source, select, type } = editor("1. あ\n2. 😀\n3. 末\n\n~~~\n9. literal\n~~~");
  select(5, 6);
  type("987");
  expect(source()).toBe("1. あ\n2. 😀\n3. 末\n\n~~~\n9. literal\n~~~");
  expect(view.state.selection.main.head).toBe(6);
  expect(undoDepth(view.state)).toBe(0);
  select(5, 11);
  type("");
  expect(source()).toBe("1. あ\n2. 末\n\n~~~\n9. literal\n~~~");
});

test("list typing keeps a numbered task nested while correcting a parent digit", () => {
  const { source, select, type } = editor("1. A\n   1. [x] Task\n2. B");
  select(1);
  type("1");
  expect(source()).toBe("1. A\n   1. [x] Task\n2. B");
});

test("list typing waits for a marker separator and moves beyond a new checkbox", () => {
  const { source, select, type, view } = editor("1. [x] A\n");
  select(source().length);
  for (const ch of "- B") type(ch);
  expect(source()).toBe("1. [x] A\n2. [ ] B");
  expect(view.state.selection.main.head).toBe(source().length);
});

test("list typing leaves a thematic break and an inline link intact", () => {
  const { source, select, type } = editor("1. A\n");
  select(source().length);
  for (const ch of "---") type(ch);
  expect(source()).toBe("1. A\n---");
  type("\n\n- B\n- ");
  for (const ch of "[x](path)") type(ch);
  expect(source()).toBe("1. A\n---\n\n- B\n- [x](path)");
});

test("list actions change the first item and keep the ordinal when toggling a task", () => {
  const { source, formatting, select } = editor("1) A\n2) B\n\n- C");
  select(3);
  formatting.run({ action: "markdown", decoration: "task" });
  expect(source()).toBe("1) [ ] A\n2) [ ] B\n\n- C");
  formatting.run({ action: "markdown", decoration: "task" });
  expect(source()).toBe("1) A\n2) B\n\n- C");
  formatting.history("undo");
  expect(source()).toBe("1) [ ] A\n2) [ ] B\n\n- C");
});

test("list numbering and layout ratios split and rejoin in one transaction", () => {
  const original = "<!-- k { layout:col ratio:2:4 -->\n1. A\n2. B\n3. C\n\nEnd\n<!-- } -->";
  const { source, view, formatting } = editor(original);
  const split = original.replace("2:4", "2:1:4").replace("2. B\n3. C", "\n1. B\n2. C");
  view.dispatch({ changes: { from: original.indexOf("2. B"), insert: "\n" }, userEvent: "input.type" });
  expect(source()).toBe(split);
  formatting.history("undo");
  expect(source()).toBe(original);
  formatting.history("redo");
  expect(source()).toBe(split);
  const end = split.indexOf("1. B");
  view.dispatch({ changes: { from: end - 1, to: end }, userEvent: "delete.backward" });
  expect(source()).toBe(original);
  formatting.history("undo");
  expect(source()).toBe(split);
});

test("list synchronization waits for IME commit and ignores remote snapshots", async () => {
  const { view, source, formatting } = editor("");
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  view.dispatch({ ...view.state.replaceSelection("9. 日本語"), userEvent: "input.type.compose.start" });
  expect(source()).toBe("9. 日本語");
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  await vi.waitFor(() => expect(source()).toBe("1. 日本語"));
  formatting.history("undo");
  expect(source()).toBe("");
  formatting.history("redo");
  expect(source()).toBe("1. 日本語");
  view.dispatch({ changes: { from: 0, to: 1, insert: "7" }, annotations: Transaction.remote.of(true) });
  expect(source()).toBe("7. 日本語");
});

test("editing and clearing a spacing axis preserves grouped overrides and supports undo and redo", () => {
  const original = "<!-- k padding:2mm(left:8mm) -->\nBody";
  const { formatting, source, select } = editor(original);
  select(original.indexOf("Body"));
  const fields = () => formatting.getSnapshot()!.inspection.params;
  expect(fields().padding_x.value).toBe("2mm");
  expect(formatting.run({ action: "set", scope: "block", values: { padding_x: "4mm" } })).toBe(true);
  const edited = source();
  expect(edited).toContain("x:4mm");
  expect(edited).toContain("left:8mm");
  expect(edited).not.toContain("padding_right");
  expect(fields().padding_right.value).toBe("4mm");
  expect(fields().padding_left.value).toBe("8mm");
  formatting.history("undo");
  expect(source()).toBe(original);
  formatting.history("redo");
  expect(source()).toBe(edited);
  expect(formatting.run({ action: "clear", scope: "block", keys: ["padding_x"] })).toBe(true);
  expect(fields().padding_right.value).toBe("2mm");
  expect(fields().padding_left.value).toBe("8mm");
  formatting.history("undo");
  expect(source()).toBe(edited);
});

test("toggle records its resolved value and replays as a set in a single undo step", () => {
  const { items, formatting, source, select, stop } = editor("one **two**");
  select(0, 3);
  expect(formatting.run({ action: "toggle", keys: ["font_weight"] })).toBe(true);
  expect(items).toEqual([{ kind: "format", scope: "inline", values: { font_weight: "bold" } }]);
  const original = source();
  const at = original.indexOf("two");
  select(at, at + 3);
  const item = items[0];
  if (item.kind !== "format") throw new Error("Expected format operation");
  expect(formatting.run({ action: "set", scope: item.scope, values: item.values }, formatting.currentRevision())).toBe(true);
  expect(formatting.getSnapshot()?.inspection.params.font_weight.value).toBe("bold");
  expect(items).toHaveLength(2);
  formatting.history("undo");
  expect(source()).toBe(original);
  formatting.history("redo");
  formatting.run({ action: "clear" });
  expect(items).toHaveLength(2);
  stop();
  formatting.run({ action: "toggle", keys: ["underline"] });
  expect(items).toHaveLength(2);
});

test("a multi-value typing format is recorded at commit without the typed text", () => {
  const { items, formatting, source, select, type } = editor("AB");
  const values = { color: "red", font_weight: "bold" };
  select(1);
  expect(formatting.run({ action: "set", scope: "inline", values })).toBe(true);
  expect(formatting.getSnapshot()?.pending).toEqual(values);
  expect(items).toEqual([]);
  type("secret");
  expect(items).toEqual([{ kind: "format", scope: "inline", values }]);
  expect(source()).toContain("color:red font_weight:bold");
  formatting.history("undo");
  expect(source()).toBe("AB");
  type("ordinary");
  expect(items).toHaveLength(1);
});

test("IME changes publish only the final applied format and remain one undo step", async () => {
  const { view, items, formatting, source, select } = editor("前後");
  select(1);
  formatting.run({ action: "toggle", keys: ["underline"] });
  formatting.run({ action: "toggle", keys: ["font_weight"] });
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  view.dispatch({ ...view.state.replaceSelection("かな"), userEvent: "input.type.compose.start" });
  view.dispatch({ changes: { from: 1, to: 3, insert: "仮名" }, selection: { anchor: 3 }, userEvent: "input.type.compose" });
  expect(items).toEqual([]);
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "仮名" }));
  await vi.waitFor(() => expect(items).toEqual([{
    kind: "format", scope: "inline", values: { underline: "true", font_weight: "bold" },
  }]));
  formatting.history("undo");
  expect(source()).toBe("前後");
  expect(items).toHaveLength(1);
});

test("incompatible, stale, protected and invalid requests do not change the document or history", () => {
  const original = "abc `literal`";
  const { items, formatting, source, select } = editor(original);
  const revision = formatting.currentRevision();
  select(1);
  expect(formatting.run({ action: "set", values: { color: "red" } }, revision)).toBe(false);
  expect(formatting.run({ action: "set", values: { color: "red", video_loop: "true" } })).toBe(false);
  expect(formatting.run({ action: "set", values: { color: "red", font_size: "-54abc" } })).toBe(false);
  expect(formatting.getSnapshot()?.pending).toEqual({});
  expect(formatting.run({ action: "set", values: { use: "unknown" } })).toBe(false);
  expect(formatting.run({ action: "set", scope: "selection", values: { page_direction: "vertical" } })).toBe(false);
  expect(formatting.run({ action: "set", scope: "block", values: { ratio: "1:1" } })).toBe(false);
  select(6);
  expect(formatting.run({ action: "set", scope: "inline", values: { color: "red" } })).toBe(false);
  expect(source()).toBe(original);
  expect(items).toEqual([]);
});

test("an inline history entry cannot become block formatting inside a code fence", () => {
  const original = "~~~js\nconst x = 1\n~~~";
  const { items, formatting, source, select } = editor(original);
  select(original.indexOf("x"));
  expect(formatting.run({ action: "set", scope: "inline", values: { color: "red" } })).toBe(false);
  expect(source()).toBe(original);
  expect(items).toEqual([]);
});

test("repeating a direct style and editing the source do not generate duplicate operations", () => {
  const { items, formatting, select } = editor("word");
  select(0, 4);
  const command = { action: "set", scope: "inline", values: { color: "red" } } as const;
  expect(formatting.run(command)).toBe(true);
  expect(formatting.run(command)).toBe(true);
  expect(items).toHaveLength(1);
  formatting.run({ action: "set", values: { define: "accent" } });
  formatting.run({ action: "migrate" });
  expect(items).toHaveLength(1);
});

test("ratio rechecks the current track count and keeps the inherited layout direction", () => {
  const original = "<!-- k { layout:col ratio:1:1 -->\nA\n\nB\n<!-- } -->";
  const { items, formatting, source, select } = editor(original);
  select(original.indexOf("A"));
  expect(formatting.run({ action: "set", scope: "scope", values: { ratio: "2:1:1" } })).toBe(false);
  expect(items).toEqual([]);
  expect(formatting.run({ action: "set", scope: "scope", values: { ratio: "2,1" } })).toBe(true);
  expect(items).toEqual([{ kind: "format", scope: "scope", values: { ratio: "2:1", layout: "column" } }]);
  formatting.history("undo");
  expect(source()).toBe(original);
});

const insertions: BlockInsert[] = [
  { kind: "table", rows: 2, columns: 3, label: "列" },
  { kind: "layout", rows: 2, columns: 3, label: "項目", vertical: true },
  { kind: "sample", key: "dummy_text", value: "400", language: "ko" },
  { kind: "media", media: "image", path: "images/figure.png", alt: "Figure" },
];
test.each(insertions)("validate and commit a $kind insertion only once", block => {
  const { items, formatting, source } = editor("");
  const values: Record<string, string> = {};
  if (block.kind === "media") values.width = "120px";
  if (block.kind === "layout") values.ratio = "1:2";
  const revision = formatting.currentRevision();
  expect(formatting.validateInsert({ action: "insertBlock", block, values }, revision)).toBeNull();
  expect(items).toEqual([]);
  expect(formatting.run({ action: "insertBlock", block, values }, revision)).toBe(true);
  expect(items).toEqual([{ kind: "insert", block, values }]);
  formatting.history("undo");
  expect(source()).toBe("");
  expect(items).toHaveLength(1);
});

test("a copied media replay promotes its source reference only on commit", () => {
  const { formatting, source, select, items } = editor("");
  const original = {
    item: {
      kind: "insert",
      block: { kind: "media", media: "image", path: "figures/cover.png", alt: "Cover" },
      values: { width: "120px" },
    },
    origin: "notes/original.md",
  } as const;
  const { block, values } = original.item;
  const copied = { ...block, path: "cover-2.png" };
  const command = { action: "insertBlock", block: copied, values } as const;
  const records: unknown[] = [];
  const stop = formatting.subscribeHistory((item, ref) => records.push(ref ?? item));
  const revision = formatting.currentRevision();
  expect(formatting.run(command, revision, original)).toBe(true);
  expect(source()).toContain("![Cover](cover-2.png)");
  expect(items).toEqual([{ kind: "insert", block: copied, values }]);
  expect(records).toEqual([original]);
  select(0);
  expect(formatting.run(command, revision, original)).toBe(false);
  formatting.history("undo");
  expect(source()).toBe("");
  expect(records).toEqual([original]);
  stop();
});

test("a Markdown column edit leaves table ratio, block placement and default cell alignment intact", () => {
  const original = "<!-- k ratio:2:1 margin:auto auto 0 align:right -->\n| A | B |\n| --- | :--- |\n| x | y |";
  const { items, formatting, source, select } = editor(original);
  select(original.indexOf("| A") + 2);
  expect(formatting.alignTable("center")).toBe(true);
  expect(source()).toBe(original.replace("| --- |", "| :---: |"));
  expect(items).toEqual([{ kind: "column", alignment: "center" }]);
  formatting.history("undo");
  expect(source()).toBe(original);
});

test("table commands report grid dimensions and column alignment without recording a no-op", () => {
  const { items, formatting, source, view } = editor("");
  markdownTableCommands["table.insert"](view);
  const grid = document.querySelector<HTMLElement>(".cm-markdownTableInsertDialog__grid")!;
  for (const key of ["ArrowDown", "ArrowRight", "Enter"]) {
    grid.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  }
  expect(items).toEqual([{ kind: "insert", block: { kind: "table", rows: 2, columns: 2, label: expect.any(String) }, values: {} }]);
  const original = source();
  expect(formatting.alignTable("center")).toBe(true);
  expect(formatting.alignTable("center")).toBe(true);
  expect(items.slice(1)).toEqual([{ kind: "column", alignment: "center" }]);
  formatting.history("undo");
  expect(source()).toBe(original);
  expect(items).toHaveLength(2);
});
