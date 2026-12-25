import { redo, undo } from "@codemirror/commands";
import { EditorSelection, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { markdownTableCommands } from "../../../src/features/table-assist/adapter/codeMirrorMarkdownTableEditExtension";
import { DesktopMarkdownInput } from "../../../src/ui/components/DesktopMarkdownInput";
import { initializeKmarkWeb } from "../../../src/wasm/kmarkWeb";

beforeAll(async () => { await initializeKmarkWeb(); });
let dispose = () => {};
afterEach(() => dispose());

const table = "| Key | Label | Rate |\n| :--- | ----- | ---: |\n| X | Y | Z |";

test("manual table edits wait for a valid separator, preserve nested ratios and undo with the source", async () => {
  const input = "📄\n<!-- k { layout:row ratio:3:2 -->\nA\n\n<!-- k ratio:80px:2:5 -->\n" + table + "\n<!-- } -->";
  const { view, text } = await mount(input);
  view.dispatch({ changes: { from: text().indexOf("Label"), insert: "New | " }, userEvent: "input.type" });
  expect(text()).toBe(input.replace("Label", "New | Label"));
  const partial = text();
  const at = text().indexOf("-----");
  view.dispatch({ changes: { from: at, insert: "--- | " }, selection: {anchor: at + 6}, userEvent: "input.paste" });
  const result = partial.replace("-----", "--- | -----").replace("80px:2:5", "80px:1:2:5");
  expect(text()).toBe(result);
  expect(view.state.selection.main.head).toBe(result.indexOf("-----"));
  expect(undo(view)).toBe(true);
  expect(text()).toBe(partial);
  expect(redo(view)).toBe(true);
  expect(text()).toBe(result);
});

test("layout ratios follow inserted, reordered and removed blocks without changing other groups", async () => {
  const start = "<!-- k { layout:col ratio:2:30mm:4 -->\n";
  const input = start + "A\n\nB\n\nC\n<!-- } -->";
  const { view, text } = await mount(input);
  view.dispatch({changes: {from: text().indexOf("B"), insert: "追加\n\n"}, userEvent: "input.paste"});
  expect(text()).toContain("layout:col ratio:2:1:30mm:4");
  expect(undo(view)).toBe(true);
  expect(text()).toBe(input);
  view.dispatch({changes: {from: start.length, to: text().indexOf("C") + 1, insert: "B\n\nC\n\nA"}, userEvent: "move"});
  expect(text()).toContain("layout:col ratio:30mm:4:2");
  view.dispatch({changes: {from: text().indexOf("C"), to: text().indexOf("A")}, userEvent: "delete"});
  expect(text()).toContain("layout:col ratio:30mm:2");
});

test.each(["ratio:1:2 wrap:true", "ratio:9:2:3", "ratio:1:0", "use:split"])("layout edits preserve %s", async params => {
  const input = "<!-- k define:split ratio:3:2 -->\n\n<!-- k { layout:row " + params + " -->\nA\n\nB\n<!-- } -->";
  const { view, text } = await mount(input);
  view.dispatch({ changes: { from: input.indexOf("B"), insert: "C\n\n" }, userEvent: "input.type" });
  expect(text()).toBe(input.replace("B", "C\n\nB"));
});

test("source reloads never repair the supplied ratio", async () => {
  const input = "<!-- k { ratio:1:2 -->\nA\n\nB\n<!-- } -->";
  const { view, text } = await mount(input);
  view.dispatch({ changes: { from: input.indexOf("B"), insert: "C\n\n" }, annotations: Transaction.remote.of(true) });
  expect(text()).toBe(input.replace("B", "C\n\nB"));
});

test("a Japanese block updates the layout only after composition commit, with a single undo", async () => {
  const input = "<!-- k { ratio:2:3 -->\nA\n\n\n\nB\n<!-- } -->";
  const { view, select, text } = await mount(input);
  const at = input.indexOf("A") + 3;
  select([at, at]);
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", {bubbles: true}));
  view.dispatch({...view.state.replaceSelection("ついか"), userEvent: "input.type.compose.start"});
  view.dispatch({changes: {from: at, to: at + 3, insert: "追加"}, userEvent: "input.type.compose"});
  expect(text()).toContain("ratio:2:3");
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", {bubbles: true, data: "追加"}));
  await vi.waitFor(() => expect(text()).toContain("ratio:2:1:3"));
  expect(undo(view)).toBe(true);
  expect(text()).toBe(input);
});

test("adjacent media keep one weight through incomplete Markdown", async () => {
  const input = "<!-- k { layout:row ratio:2:3 -->\n![](a)\n\n![](b)\n<!-- } -->";
  const { view, text } = await mount(input);
  for (const ch of " ![](c)") {
    view.dispatch({changes: {from: text().indexOf("\n<!-- }"), insert: ch}, userEvent: "input.type"});
    expect(text()).toContain("ratio:2:3 -->");
  }
});

test("adding and removing a blank line synchronizes the block weights in one undo step", async () => {
  const input = "<!-- k { layout:row ratio:20mm:3 -->\n# Title\n![](a)\nCaption\n\nLast\n<!-- } -->";
  const { view, text } = await mount(input);
  const split = input.replace("20mm:3", "20mm:1:3").replace("\nCaption", "\n\nCaption");
  view.dispatch({changes: {from: input.indexOf("Caption"), insert: "\n"}, userEvent: "input.type"});
  expect(text()).toBe(split);
  expect(undo(view)).toBe(true);
  expect(text()).toBe(input);
  expect(redo(view)).toBe(true);
  expect(text()).toBe(split);
  const start = text().indexOf("Caption") - 1;
  view.dispatch({changes: {from: start, to: start + 1}, userEvent: "delete"});
  expect(text()).toBe(input);
});

test("an old image ratio stays untouched on open and unrelated edits", async () => {
  const input = "<!-- k { ratio:2:3 -->\n![](a)\n![](b)\n<!-- } -->";
  const { view, text } = await mount(input);
  expect(text()).toBe(input);
  view.dispatch({changes: {from: input.indexOf("![](b)"), insert: "Caption\n"}, userEvent: "input.type"});
  expect(text()).toBe(input.replace("![](b)", "Caption\n![](b)"));
});

test("a layout running to the end of the document also follows edits", async () => {
  const input = "<!-- k { layout:row ratio:2:3 -->\nA\n\nB";
  const { view, text } = await mount(input);
  view.dispatch({changes: {from: input.length, insert: "\n\nC"}, userEvent: "input.paste"});
  expect(text()).toContain("ratio:2:3:1");
});

async function mount(content: string, mobile = false) {
  const host = document.createElement("div");
  host.className = "edit-section__editor";
  host.style.cssText = `height:440px;width:${mobile ? 360 : 960}px`;
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => {
    flushSync(() => root.unmount());
    host.remove();
  };
  flushSync(() => root.render(
    <DesktopMarkdownInput document={{ key: "test", content }} appThemeId="vscode-dark" editFontId="Consolas"
      showMobileInputHelperBar={mobile} blurOnEscapeWhenSelectionEmpty={mobile}
      lineWrappingEnabled showLineNumbers multiCursorModifier="alt" onTransaction={() => {}} />
  ));
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  const button = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const select = (...ranges: [number, number][]) => {
    view.focus();
    view.dispatch({ selection: EditorSelection.create(ranges.map(([a, b]) => EditorSelection.range(a, b))) });
  };
  const text = () => view.state.doc.toString();
  await vi.waitFor(() => expect(button("左揃え")).not.toBeNull());
  return { view, button, select, text };
}

test("moving between cells, pasting numbers and leaving the table keep its inherited alignment", async () => {
  const prefix = "<!-- k align:center ratio:2:3 -->\n";
  const input = prefix + "|SKU|Qty|\n|-|-:|\n|1|2|\n\nBody";
  const { view, select, text } = await mount(input);
  const at = input.indexOf("|1|") + 1;
  select([at, at]);
  expect(markdownTableCommands["table.next"](view)).toBe(true);
  expect(text()).toBe(prefix + "| SKU |  Qty |\n| --- | ---: |\n| 1   |    2 |\n\nBody");
  const cell = text().indexOf("1   |");
  select([cell, cell]);
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", "1234\t45");
  view.contentDOM.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  expect(text()).toBe(prefix + "| SKU  |  Qty |\n| ---- | ---: |\n| 1234 |   45 |\n\nBody");
  const last = text().indexOf("1234") + 4;
  view.dispatch({ changes: { from: last, insert: "5" }, selection: { anchor: last + 1 }, userEvent: "input.type" });
  select([text().length, text().length]);
  await vi.waitFor(() => expect(text()).toBe(prefix + "| SKU   |  Qty |\n| ----- | ---: |\n| 12345 |   45 |\n\nBody"));
});

test("table alignment edits only the selected column markers and keeps reverse selection through undo", async () => {
  const { view, button, select, text } = await mount(table);
  const from = table.indexOf("Y");
  const to = table.indexOf("Z") + 1;
  select([to, from]);
  await vi.waitFor(() => expect(button("右揃え").getAttribute("aria-pressed")).toBe("mixed"));
  button("中央揃え").click();
  expect(text()).toBe(table.replace("----- | ---:", ":-----: | :---:"));
  const { anchor, head } = view.state.selection.main;
  expect(view.state.sliceDoc(head, anchor)).toBe("Y | Z");
  await vi.waitFor(() => expect(button("中央揃え").getAttribute("aria-pressed")).toBe("true"));
  expect(undo(view)).toBe(true);
  expect(text()).toBe(table);
  expect(view.state.selection.main).toMatchObject({ anchor: to, head: from });
});

test("table alignment inherits the table setting until Markdown overrides it, including disjoint selections", async () => {
  const input = "<!-- kmark align:center -->\n" + table;
  const { view, button, select, text } = await mount(input);
  select([input.indexOf("Y"), input.indexOf("Y")]);
  await vi.waitFor(() => expect(button("中央揃え").getAttribute("aria-pressed")).toBe("true"));
  select([input.indexOf("X"), input.indexOf("X") + 1], [input.indexOf("Z"), input.indexOf("Z") + 1]);
  await vi.waitFor(() => expect(button("中央揃え").getAttribute("aria-pressed")).toBe("mixed"));
  button("左揃え").click();
  expect(text()).toBe(input.replace("---: |", ":--- |"));
  expect(view.state.selection.ranges.map(r => view.state.sliceDoc(r.from, r.to))).toEqual(["X", "Z"]);
});

test("compact table alignment uses Markdown on the separator itself", async () => {
  const { button, select, text } = await mount(table, true);
  select([table.indexOf("-----"), table.indexOf("-----")]);
  await vi.waitFor(() => expect(button("列の配置")?.offsetWidth).toBeGreaterThan(0));
  button("列の配置").click();
  const choice = () => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
    .find(element => element.textContent === "右揃え");
  await vi.waitFor(() => expect(choice()).toBeDefined());
  choice()!.click();
  expect(text()).toBe(table.replace("-----", "-----:"));
});

test("the details panel changes the table default while preserving Markdown overrides", async () => {
  const { button, select, text } = await mount(table);
  select([table.indexOf("Z"), table.indexOf("Z")]);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  for (const selector of ['[data-group="paragraph"]', '[data-parameter="align"]', '[data-value="center"]']) {
    flushSync(() => document.querySelector<HTMLButtonElement>(".kmark-format-panel " + selector)!.click());
  }
  document.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(text()).toMatch(/\balign:center\b/u);
  expect(text()).toContain(table);
  await vi.waitFor(() => expect(button("右揃え").getAttribute("aria-pressed")).toBe("true"));
  const middle = text().indexOf("Y");
  select([middle, middle]);
  await vi.waitFor(() => expect(button("中央揃え").getAttribute("aria-pressed")).toBe("true"));
});

test("table commands preserve indented pipes, escaped pipes and custom dash lengths", async () => {
  const input = "  | A | B |  \n  | ----- | ------ |  \n  | X\\|Y | Z |  ";
  const { view, select, text } = await mount(input);
  select([input.indexOf("Y"), input.indexOf("Y")]);
  expect(markdownTableCommands["table.alignCenter"](view)).toBe(true);
  expect(text()).toBe(input.replace("-----", ":-----:"));
});

test("changing column alignment preserves the next typed character's formatting", async () => {
  const { view, button, select, text } = await mount(table);
  select([table.indexOf("Y"), table.indexOf("Y")]);
  button("太字").click();
  button("中央揃え").click();
  view.dispatch({ ...view.state.replaceSelection("A"), userEvent: "input.type" });
  expect(text()).toBe(table.replace("-----", ":-----:").replace("Y", "**A**Y"));
  expect(undo(view)).toBe(true);
  expect(text()).toBe(table.replace("-----", ":-----:"));
});

test.each([
  ["table.addColumnRight", "1:2:1:40pt", ["X", "Y", "", "Z"], ""],
  ["table.deleteColumn", "1:40pt", ["X", "Z"], "Z"],
  ["table.moveColumnLeft", "2:1:40pt", ["Y", "X", "Z"], "Y"],
] as const)("%s edits the table ratio in one undo step", async (command, ratio, cells, selected) => {
  const input = "<!-- kmark ratio:1,2,40pt -->\n" + table;
  const { view, select, text } = await mount(input);
  select([input.indexOf("Y"), input.indexOf("Y")]);
  expect(markdownTableCommands[command](view)).toBe(true);
  expect(text()).toContain("ratio:" + ratio + " -->");
  expect(view.state.doc.line(4).text.split("|").slice(1, -1).map(cell => cell.trim())).toEqual(cells);
  const { from, to } = view.state.selection.main;
  expect(view.state.sliceDoc(from, to)).toBe(selected);
  expect(undo(view)).toBe(true);
  expect(text()).toBe(input);
});

test("pasting extra columns grows only the local table ratio inside a layout", async () => {
  const input = "<!-- kmark { layout:row ratio:3,2 -->\n<!-- kmark ratio:12px:2:3 -->\n" + table +
    "\n\nBody\n<!-- kmark } -->";
  const { view, select, text } = await mount(input);
  select([input.indexOf("Z"), input.indexOf("Z")]);
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", "東京\t大阪\t札幌");
  view.contentDOM.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  expect(text()).toContain("layout:row ratio:3,2");
  expect(text()).toContain("ratio:12px:2:3:1:1");
  expect(text()).toMatch(/東京\s*\|\s*大阪\s*\|\s*札幌/u);
  expect(undo(view)).toBe(true);
  expect(text()).toBe(input);
});

test.each([
  "",
  "<!-- kmark define:cols ratio:1,2,3 -->\n<!-- kmark use:cols -->\n",
  "<!-- kmark ratio:1,2 -->\n",
])("column edits leave absent, shared, and mismatched ratios untouched (%s)", async prefix => {
  const input = prefix + table;
  const { view, select, text } = await mount(input);
  select([input.indexOf("Y"), input.indexOf("Y")]);
  expect(markdownTableCommands["table.moveColumnRight"](view)).toBe(true);
  expect(text().slice(0, text().indexOf("|"))).toBe(prefix);
  expect(text()).toMatch(/X\s*\|\s*Z\s*\|\s*Y/u);
});
