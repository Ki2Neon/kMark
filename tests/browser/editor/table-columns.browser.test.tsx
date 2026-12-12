import { undo } from "@codemirror/commands";
import { EditorSelection } from "@codemirror/state";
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
  const input = "<!-- kmark text_align:center -->\n" + table;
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
  const choose = (selector: string, value: string) => {
    const field = document.querySelector<HTMLSelectElement>(selector)!;
    field.value = value;
    flushSync(() => field.dispatchEvent(new Event("change", { bubbles: true })));
  };
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  choose('select[aria-label="書式の分類"]', "paragraph");
  choose('select[aria-label="パラメータ"]', "text_align");
  choose(".kmark-field__value select", "center");
  document.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(text()).toContain("text_align:center");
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
  ["table.addColumnRight", "1,2,1,40pt", ["X", "Y", "", "Z"], ""],
  ["table.deleteColumn", "1,40pt", ["X", "Z"], "Z"],
  ["table.moveColumnLeft", "2,1,40pt", ["Y", "X", "Z"], "Y"],
] as const)("%s edits the table ratio in one undo step", async (command, ratio, cells, selected) => {
  const input = "<!-- kmark table(ratio:1,2,40pt) -->\n" + table;
  const { view, select, text } = await mount(input);
  select([input.indexOf("Y"), input.indexOf("Y")]);
  expect(markdownTableCommands[command](view)).toBe(true);
  expect(text()).toContain("table(ratio:" + ratio + ")");
  expect(view.state.doc.line(4).text.split("|").slice(1, -1).map(cell => cell.trim())).toEqual(cells);
  const { from, to } = view.state.selection.main;
  expect(view.state.sliceDoc(from, to)).toBe(selected);
  expect(undo(view)).toBe(true);
  expect(text()).toBe(input);
});

test("pasting extra columns grows only the local table ratio inside a layout", async () => {
  const input = "<!-- kmark { layout:row ratio:3,2 -->\n<!-- kmark ratio:12px,2,3 -->\n" + table +
    "\n\nBody\n<!-- kmark } -->";
  const { view, select, text } = await mount(input);
  select([input.indexOf("Z"), input.indexOf("Z")]);
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", "東京\t大阪\t札幌");
  view.contentDOM.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  expect(text()).toContain("layout:row ratio:3,2");
  expect(text()).toContain("ratio:12px,2,3,1,1");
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
