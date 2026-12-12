import { EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { DesktopMarkdownInput, type MarkdownEditorHandle } from "../../../src/ui/components/DesktopMarkdownInput";
import { useBrowserShortcutGuard } from "../../../src/ui/hooks/useBrowserShortcutGuard";
import type { ComponentProps } from "react";
import { initializeKmarkWeb } from "../../../src/wasm/kmarkWeb";
import { KMARK_PARAM_SPECS } from "../../../src/features/kmark-completion/schema/kmarkParamSpecs";

beforeAll(async () => { await initializeKmarkWeb(); });
let dispose = () => {};
afterEach(() => dispose());

function GuardedEditor(props: ComponentProps<typeof DesktopMarkdownInput>) {
  useBrowserShortcutGuard();
  return <DesktopMarkdownInput {...props} />;
}

async function mount(content: string, mobile = false) {
  const host = document.createElement("div");
  host.className = "edit-section__editor";
  host.style.cssText = "height:440px;width:960px";
  document.body.append(host);
  const root = createRoot(host);
  const transactions: unknown[] = [];
  let handle!: MarkdownEditorHandle;
  dispose = () => {
    flushSync(() => root.unmount());
    host.remove();
  };
  flushSync(() => root.render(
    <GuardedEditor
      document={{ key: "test", content }} appThemeId="vscode-dark" editFontId="Consolas"
      showMobileInputHelperBar={mobile} blurOnEscapeWhenSelectionEmpty={mobile}
      lineWrappingEnabled showLineNumbers multiCursorModifier="alt"
      onTransaction={(change) => transactions.push(change)}
      onEditorHandleChange={(next) => { if (next !== null) handle = next; }}
    />,
  ));
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  const button = (name: string) => {
    const element = document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
    expect(element, name).not.toBeNull();
    return element!;
  };
  await vi.waitFor(() => expect(document.querySelector('[aria-label="書式設定"]')).not.toBeNull());
  const select = (...ranges: [number, number][]) => {
    view.focus();
    view.dispatch({ selection: EditorSelection.create(ranges.map(([a,b]) => EditorSelection.range(a,b))) });
  };
  const shortcut = (key: string, options: KeyboardEventInit = {}) => {
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", {
      key, ctrlKey: true, bubbles: true, cancelable: true, ...options,
    }));
  };
  return { host, view, handle, transactions, button, select, shortcut };
}

test("toolbar keeps reverse and multiple selections; each edit has one undo step", async () => {
  const { view, handle, transactions, button, select } = await mount("前 🎨 中 後ろ");
  select([4, 2], [7, 9]);
  button("太字").click();
  expect(transactions).toHaveLength(1);
  const styled = handle.getSnapshot();
  expect(styled).toBe("前 **🎨** 中 **後ろ**");
  expect(view.state.selection.ranges.map(r => view.state.sliceDoc(r.from, r.to))).toEqual(["🎨", "後ろ"]);
  expect(view.state.selection.main.anchor).toBeGreaterThan(view.state.selection.main.head);
  await vi.waitFor(() => expect(button("太字").getAttribute("aria-pressed")).toBe("true"));
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe("前 🎨 中 後ろ");
  await vi.waitFor(() => expect(button("やり直す").disabled).toBe(false));
  button("やり直す").click();
  expect(handle.getSnapshot()).toBe(styled);
});

test("format shortcut waits for text, retains typing position and cancels on cursor move", async () => {
  const { view, handle, select, shortcut, transactions } = await mount("前後");
  select([1, 1]);
  shortcut("b");
  expect(transactions).toHaveLength(0);
  view.dispatch({ ...view.state.replaceSelection("a"), userEvent: "input.type" });
  view.dispatch({ ...view.state.replaceSelection("b"), userEvent: "input.type" });
  expect(handle.getSnapshot()).toBe("前**ab**後");
  shortcut("z");
  expect(handle.getSnapshot()).toBe("前後");
  shortcut("z", { shiftKey: true });
  expect(handle.getSnapshot()).toBe("前**ab**後");
  shortcut("u");
  select([0, 0]);
  view.dispatch({ ...view.state.replaceSelection("x"), userEvent: "input.type" });
  expect(handle.getSnapshot()).not.toContain("underline");
  expect(handle.getSnapshot()).toMatch(/^x前/u);
});

test("Ctrl+U reaches CodeMirror through the app guard and Ctrl+Z restores selected source", async () => {
  const { view, handle, select, shortcut } = await mount("本文後");
  select([0, 2]);
  shortcut("u");
  expect(handle.getSnapshot()).toMatch(/underline:true.*-->本文<!--/u);
  expect(document.activeElement).toBe(view.contentDOM);
  shortcut("z");
  expect(handle.getSnapshot()).toBe("本文後");
  expect(view.state.selection.main.to).toBe(2);
  shortcut("z", { shiftKey: true });
  expect(handle.getSnapshot()).toMatch(/underline:true.*-->本文<!--/u);
  const outside = new KeyboardEvent("keydown", { key: "u", ctrlKey: true, bubbles: true, cancelable: true });
  document.body.dispatchEvent(outside);
  expect(outside.defaultPrevented).toBe(true);
});

test("turning bold off at the closing delimiter keeps the next input outside the span", async () => {
  const { view, handle, select, shortcut } = await mount("**ab**");
  select([4, 4]);
  shortcut("b");
  view.dispatch({ ...view.state.replaceSelection("x"), userEvent: "input.type" });
  expect(handle.getSnapshot()).toBe("**ab**x");
  expect(view.state.selection.main.head).toBe(7);
  shortcut("z");
  expect(handle.getSnapshot()).toBe("**ab**");
  expect(view.state.selection.main.head).toBe(4);
});

test("pending character formatting survives paragraph alignment at the same caret", async () => {
  const { button, handle, view, select } = await mount("本文");
  select([0, 0]);
  button("太字").click();
  button("中央揃え").click();
  view.dispatch({ ...view.state.replaceSelection("A"), userEvent: "input.type" });
  expect(handle.getSnapshot()).toContain("text_align:center");
  expect(handle.getSnapshot()).toContain("**A**本文");
});

test("mixed selection merges Markdown and clear removes nested direct formatting", async () => {
  const { handle, button, select } = await mount("**太字** 標準");
  select([2, 9]);
  await vi.waitFor(() => expect(button("太字").getAttribute("aria-pressed")).toBe("mixed"));
  button("太字").click();
  expect(handle.getSnapshot()).toBe("**太字 標準**");
  await vi.waitFor(() => expect(button("太字").getAttribute("aria-pressed")).toBe("true"));
  button("斜体").click();
  expect(handle.getSnapshot()).toBe("***太字 標準***");
  button("取り消し線").click();
  expect(handle.getSnapshot()).toBe("***~~太字 標準~~***");
  button("直接書式をクリア").click();
  expect(handle.getSnapshot()).toBe("太字 標準");
});

test("mobile toggles split existing Markdown around a selection and retain the text", async () => {
  const { handle, view, button, select } = await mount("**abc**", true);
  select([3, 4]);
  button("太字").click();
  expect(handle.getSnapshot()).toBe("**a**b**c**");
  expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("b");
  button("太字").click();
  expect(handle.getSnapshot()).toBe("**abc**");
});

test("panel never applies edits to a stale selection after a remote change", async () => {
  const { handle, button, select } = await mount("sample");
  select([0, 3]);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  handle.applyRemoteContent("updated");
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).toBeNull());
  expect(handle.getSnapshot()).toBe("updated");
});

test("mobile kmark shortcut preserves selected text and shares the formatting bar", async () => {
  const { select, handle } = await mount("abc def", true);
  select([0, 3]);
  const helper = document.querySelector(".mobile-input-helper-bar")!;
  expect(helper.querySelector('[aria-label="太字"]')).not.toBeNull();
  [...helper.querySelectorAll("button")].find(button => button.textContent === "kmark")!.click();
  expect(handle.getSnapshot()).toMatch(/-->abc<!--.*--> def/u);
});

function selectOption(label: string, value: string) {
  const element = document.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  element.value = value;
  flushSync(() => element.dispatchEvent(new Event("change", { bubbles: true })));
}

test("all published fields are reachable, page changes respect scope and undo", async () => {
  const input = "前\n<!-- --- -->\n対象\n<!-- --- -->\n次";
  const { handle, button, select, transactions } = await mount(input);
  select([input.indexOf("対象"), input.indexOf("対象") + 2]);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  const fields = new Set<string>();
  const groups = document.querySelector<HTMLSelectElement>('select[aria-label="書式の分類"]')!.options;
  for (const group of [...groups]) {
    selectOption("書式の分類", group.value);
    const options = document.querySelector<HTMLSelectElement>('select[aria-label="パラメータ"]')!.options;
    for (const option of [...options]) fields.add(option.value);
  }
  expect(fields).toEqual(new Set(KMARK_PARAM_SPECS.map(spec => spec.name)));
  selectOption("書式の分類", "page");
  selectOption("パラメータ", "page_direction");
  selectOption("適用範囲", "section");
  const field = document.querySelector<HTMLSelectElement>(".kmark-field__value select")!;
  field.value = "horizontal";
  flushSync(() => field.dispatchEvent(new Event("change", { bubbles: true })));
  document.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(transactions).toHaveLength(1);
  const parts = handle.getSnapshot().split("<!-- --- -->");
  expect(parts[1]).toContain("page_direction:horizontal");
  expect(parts[0]).toBe("前\n");
  expect(parts[2]).toBe("\n次");
  await vi.waitFor(() => expect(button("元に戻す").disabled).toBe(false));
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe(input);
});

test("composition is formatted after commit only, one undo restores the original", async () => {
  const { view, button, handle, select } = await mount("前後");
  select([1, 1]);
  button("下線").click();
  button("太字").click();
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  view.dispatch({ ...view.state.replaceSelection("かな"), userEvent: "input.type.compose.start" });
  expect(handle.getSnapshot()).toBe("前かな後");
  view.dispatch({
    changes: { from: 1, to: 3, insert: "仮名" },
    selection: { anchor: 3 },
    userEvent: "input.type.compose",
  });
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "仮名" }));
  await vi.waitFor(() => expect(handle.getSnapshot()).toBe("前<!-- kmark { underline:true -->**仮名**<!-- kmark } -->後"));
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe("前後");
});

test("formatting never replaces a selected block when using a kmark shortcut", async () => {
  const { handle, select, shortcut } = await mount("冒頭\n\n最初\n\n次\n\n最後");
  select([4, 9]);
  shortcut("?", { shiftKey: true, code: "Slash" });
  expect(handle.getSnapshot()).toMatch(/^冒頭\n\n<!--.+-->\n最初\n\n次\n<!--.+-->\n\n最後$/u);
});

test("palette applies inline color only to selected text and leaves existing directives intact", async () => {
  const input = "<!-- kmark { underline:true -->\n前欲しい文字後\n<!-- kmark } -->";
  const { button, select, handle, view } = await mount(input);
  const at = input.indexOf("欲");
  select([at, at + 5]);
  button("文字色").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-field__palette")).not.toBeNull());
  flushSync(() => button("#1d4ed8").click());
  document.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(handle.getSnapshot()).toBe(input.replace("欲しい文字", "<!-- kmark { color:#1d4ed8 -->欲しい文字<!-- kmark } -->"));
  expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("欲しい文字");
  button("下線").click();
  expect(handle.getSnapshot()).toContain("underline:false");
  button("直接書式をクリア").click();
  expect(handle.getSnapshot()).toBe(input);
  await vi.waitFor(() => expect(button("下線").getAttribute("aria-pressed")).toBe("true"));
});

test("migration runs only on explicit action and can be undone in one edit", async () => {
  const input = "<!-- kmark w:8mm h:5mm -->\n![写真](a.png)\n\n`<!-- kmark h:2mm -->`";
  const { handle, button, transactions } = await mount(input);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel__footer")).not.toBeNull());
  expect(handle.getSnapshot()).toBe(input);
  const migrate = [...document.querySelectorAll<HTMLButtonElement>(".kmark-format-panel__footer button")]
    .find(element => element.textContent === "文書の旧記法を変換")!;
  migrate.click();
  expect(transactions).toHaveLength(1);
  expect(handle.getSnapshot()).toBe(input.replace("w:8mm h:5mm", "width:8mm height:5mm"));
  await vi.waitFor(() => expect(button("元に戻す").disabled).toBe(false));
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe(input);
});

test("no accidental formatting in code, with a broken offset or while a selection is being composed", async () => {
  const input = "🎨 `sample`";
  const { handle, button, select, shortcut } = await mount(input);
  select([1, 1]);
  await vi.waitFor(() => expect(button("太字").disabled).toBe(true));
  shortcut("b");
  select([5, 5]);
  await vi.waitFor(() => expect(button("斜体").disabled).toBe(true));
  shortcut("i");
  expect(handle.getSnapshot()).toBe(input);
  select([0, 2]);
  await vi.waitFor(() => expect(button("太字").disabled).toBe(false));
});

test("narrow and full-width edit panels keep the controls inside the editor", async () => {
  const { host } = await mount("本文");
  const toolbar = host.querySelector<HTMLElement>(".kmark-tools")!;
  const detail = host.querySelector<HTMLButtonElement>('[aria-label="詳細設定"]')!;
  for (const width of [180, 210, 250, 280, 330, 370, 445, 470, 555, 620, 640, 745, 805, 840, 1080]) {
    host.style.width = width + "px";
    expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
    expect(detail.getBoundingClientRect().right).toBeLessThanOrEqual(host.getBoundingClientRect().right);
    const alignment = width < 555 ? "段落の配置" : "中央揃え";
    expect(host.querySelector<HTMLElement>(`[aria-label="${alignment}"]`)!.offsetWidth).toBeGreaterThan(0);
  }
});

test("editing an existing page group through the panel preserves nested values, comments and selections", async () => {
  const input = [
    "<!-- kmark",
    "  page(",
    "    direction:vertical",
    "    margin:15mm(top:10mm /* right:2mm */)",
    '    header:true(left:"仕様書😀")',
    "    // number:bottom-right",
    "  )",
    "-->",
    "本文",
  ].join("\n");
  const { view, handle, select, button, transactions } = await mount(input);
  select([input.length, input.length - 2]);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  selectOption("書式の分類", "page");
  selectOption("パラメータ", "page_direction");
  const field = document.querySelector<HTMLSelectElement>(".kmark-field__value select")!;
  expect(field.value).toBe("vertical");
  field.value = "horizontal";
  flushSync(() => field.dispatchEvent(new Event("change", { bubbles: true })));
  document.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(transactions).toHaveLength(1);
  expect(handle.getSnapshot()).toBe(input.replace("vertical", "horizontal"));
  const { from, to, anchor, head } = view.state.selection.main;
  expect(view.state.sliceDoc(from, to)).toBe("本文");
  expect(anchor).toBeGreaterThan(head);
  await vi.waitFor(() => expect(button("元に戻す").disabled).toBe(false));
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe(input);
});

test("layout panel counts image slots and creates one vertical grid with a single undo", async () => {
  const input = "![](a.png)\n![](b.png)\n\nAfter";
  const { select, button, handle, transactions } = await mount(input);
  select([0, input.indexOf("\n\n")]);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  selectOption("書式の分類", "layout");
  selectOption("パラメータ", "ratio");
  selectOption("適用範囲", "column");
  const panel = document.querySelector(".kmark-format-panel")!;
  expect(panel.textContent).toContain("対象数 2");
  const preset = [...panel.querySelectorAll("button")].find(b => b.textContent === "1,2")!;
  flushSync(() => preset.click());
  panel.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(handle.getSnapshot()).toMatch(/layout:column ratio:1,2 -->\n!\[\]\(a.png\)\n!\[\]\(b.png\)\n<!-- kmark \} -->\n\nAfter/u);
  expect(transactions).toHaveLength(1);
  await vi.waitFor(() => expect(button("元に戻す").disabled).toBe(false));
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe(input);
});

test("table and enclosing grid keep independent ratios, including equal size and clear", async () => {
  const input = "<!-- k { layout:row ratio:1,2 -->\nA\n\n<!-- k ratio:80px,2,3 -->\n| A | B | C |\n| - | - | - |\n<!-- } -->";
  const { select, button, handle } = await mount(input);
  const open = async () => {
    const position = handle.getSnapshot().indexOf("B |");
    select([position, position]);
    button("詳細設定").click();
    await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
    selectOption("書式の分類", "table");
    selectOption("パラメータ", "ratio");
    return document.querySelector(".kmark-format-panel")!;
  };
  const panel = await open();
  const field = panel.querySelector<HTMLInputElement>(".kmark-field__value input")!;
  expect(field.value).toBe("80px,2,3");
  selectOption("適用範囲", "row");
  expect(field.value).toBe("1,2");
  selectOption("適用範囲", "table");
  flushSync(() => [...panel.querySelectorAll("button")].find(b => b.textContent === "均等分割")!.click());
  expect(field.value).toBe("1,1,1");
  panel.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(handle.getSnapshot()).toContain("ratio:1,1,1");
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).toBeNull());
  const next = await open();
  [...next.querySelectorAll("button")].find(b => b.textContent === "指定を削除")!.click();
  expect(handle.getSnapshot()).toContain("layout:row ratio:1,2");
  expect(handle.getSnapshot()).not.toContain("ratio:1,1,1");
});
