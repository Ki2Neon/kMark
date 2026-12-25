import { EditorSelection } from "@codemirror/state";
import { currentCompletions, startCompletion } from "@codemirror/autocomplete";
import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../../src/App.css";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { createBrowserMarkdownDocumentPrinter } from "../../../src/adapters/browser/browserMarkdownDocumentPrinter";
import { prepareA4PrintPreview } from "../../../src/ui/components/prepareA4PrintPreview";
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

async function mount(content: string, mobile = false, syntax?: ComponentProps<typeof DesktopMarkdownInput>["syntax"]) {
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
  const redraw = (key: string, helper: boolean, text: string) => flushSync(() => root.render(
    <GuardedEditor key={helper ? "mobile" : "desktop"}
      syntax={syntax}
      document={{ key, content: text }} appThemeId="vscode-dark" editFontId="Consolas"
      showMobileInputHelperBar={helper} blurOnEscapeWhenSelectionEmpty={helper}
      lineWrappingEnabled showLineNumbers multiCursorModifier="alt"
      onTransaction={(change) => transactions.push(change)}
      onEditorHandleChange={(next) => { if (next !== null) handle = next; }}
    />,
  ));
  redraw("test", mobile, content);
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
  return { host, view, handle, transactions, button, select, shortcut, redraw };
}

test("list Enter splits, exits and rejoins numbered tasks in a single edit", async () => {
  const { view, select, shortcut, handle, transactions } = await mount("1. [x] ABC\n2. [ ] D");
  select([8, 8]);
  shortcut("Enter", { ctrlKey: false });
  expect(handle.getSnapshot()).toBe("1. [x] A\n2. [ ] BC\n3. [ ] D");
  expect(view.state.selection.main.head).toBe("1. [x] A\n2. [ ] ".length);
  expect(transactions).toHaveLength(1);
  select([8, 8]);
  shortcut("Enter", { ctrlKey: false });
  expect(handle.getSnapshot()).toBe("1. [x] A\n2. [ ] \n3. [ ] BC\n4. [ ] D");
  shortcut("Enter", { ctrlKey: false });
  expect(handle.getSnapshot()).toBe("1. [x] A\n\n1. [ ] BC\n2. [ ] D");
  view.dispatch({ changes: { from: 8, to: 9 }, userEvent: "delete.backward" });
  expect(handle.getSnapshot()).toBe("1. [x] A\n2. [ ] BC\n3. [ ] D");
  shortcut("z");
  expect(handle.getSnapshot()).toBe("1. [x] A\n\n1. [ ] BC\n2. [ ] D");
  shortcut("z", { shiftKey: true });
  expect(handle.getSnapshot()).toBe("1. [x] A\n2. [ ] BC\n3. [ ] D");
});

test("list Tab and Shift+Tab renumber parent and child independently", async () => {
  const { view, select, shortcut, handle } = await mount("1. A\n2. B\n3. C");
  select([9, 9]);
  shortcut("Tab", { ctrlKey: false });
  expect(handle.getSnapshot()).toBe("1. A\n   1. B\n2. C");
  expect(view.state.selection.main.head).toBe(12);
  shortcut("Tab", { ctrlKey: false, shiftKey: true });
  expect(handle.getSnapshot()).toBe("1. A\n2. B\n3. C");
  expect(view.state.selection.main.head).toBe(9);
});

test.each([true, false])("underline completion matches the editor mode (%s)", async (underscoreUnderline) => {
  const { view, select } = await mount("under", false, { underscoreUnderline, doubleUnderscoreUnderline: false });
  select([5, 5]);
  startCompletion(view);
  await vi.waitFor(() => {
    const option = currentCompletions(view.state).find(item => item.label === "underline");
    expect(option?.detail).toBe(underscoreUnderline ? "_text_" : "<u>text</u>");
  });
});

test("typing an underscore wraps the selection once and keeps the body selected", async () => {
  const { view, select, handle } = await mount("word");
  select([0, 4]);
  view.contentDOM.dispatchEvent(new InputEvent("beforeinput", {
    data: "_", inputType: "insertText", bubbles: true, cancelable: true,
  }));
  expect(handle.getSnapshot()).toBe("_word_");
  expect(view.state.selection.main.from).toBe(1);
  expect(view.state.selection.main.to).toBe(5);
});

test("underline writes a single underscore pair and coexists with nested bold and HTML", async () => {
  const { host, button, select, handle, view } = await mount("日本語 <u>HTML</u> **_both_**");
  select([3, 0]);
  button("下線").click();
  expect(handle.getSnapshot()).toBe("_日本語_ <u>HTML</u> **_both_**");
  expect(view.state.selection.main.anchor).toBe(4);
  expect(view.state.selection.main.head).toBe(1);
  await vi.waitFor(() => {
    expect(host.querySelector(".cm-kmark-underline")?.textContent).toBe("_日本語_");
    expect(host.querySelector(".cm-kmark-bold .cm-kmark-underline")?.textContent).toContain("both");
    expect(button("下線").getAttribute("aria-pressed")).toBe("true");
  });
  button("下線").click();
  expect(handle.getSnapshot()).toBe("日本語 <u>HTML</u> **_both_**");
});

test("overwriting a mixed selection keeps both new underline delimiters", async () => {
  const { select, view, button, handle } = await mount("_abc_ def");
  select([9, 0]);
  button("下線").click();
  expect(handle.getSnapshot()).toBe("_abc def_");
  expect(view.state.selection.main.anchor).toBe(8);
  expect(view.state.selection.main.head).toBe(1);
  view.dispatch({ ...view.state.replaceSelection("new"), userEvent: "input.type" });
  expect(handle.getSnapshot()).toBe("_new_");
});

test("escaped comment boundaries preserve the source and explain why", async () => {
  const { select, button, handle } = await mount("C:\\Temp");
  select([3, 7]);
  button("下線").click();
  expect(handle.getSnapshot()).toBe("C:\\Temp");
  await vi.waitFor(() => expect(document.querySelector(".kmark-tools__notice")?.textContent).toContain("バックスラッシュ"));
});

test("standard Markdown keeps italics and Ctrl+U writes a paired HTML underline", async () => {
  const { host, button, handle, select, shortcut } = await mount("text _old_ __bold__", false, {
    underscoreUnderline: false, doubleUnderscoreUnderline: true,
  });
  select([6, 9]);
  await vi.waitFor(() => expect(button("斜体").getAttribute("aria-pressed")).toBe("true"));
  expect(host.querySelector(".cm-kmark-italic")?.textContent).toBe("_old_");
  select([0, 4]);
  shortcut("u");
  expect(handle.getSnapshot()).toBe("<u>text</u> _old_ __bold__");
  shortcut("u");
  expect(handle.getSnapshot()).toBe("text _old_ __bold__");
});

test("legacy italics require confirmation, ignore code and undo as one edit", async () => {
  const input = "_旧_ _語_ __bold__ `_code_`";
  const { button, handle, transactions } = await mount(input);
  const click = async (text: string) => {
    const item = () => [...document.querySelectorAll<HTMLButtonElement>(".kmark-format-panel button")]
      .find(node => node.textContent === text);
    await vi.waitFor(() => expect(item()).toBeDefined());
    item()!.click();
  };
  button("詳細設定").click();
  await click("旧斜体記法を変換");
  await click("キャンセル");
  expect(transactions).toHaveLength(0);
  button("詳細設定").click();
  await click("旧斜体記法を変換");
  await click("2件を変換");
  expect(handle.getSnapshot()).toBe("*旧* *語* __bold__ `_code_`");
  expect(transactions).toHaveLength(1);
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe(input);
});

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
  expect(handle.getSnapshot()).toBe("<u>本文</u>後");
  expect(document.activeElement).toBe(view.contentDOM);
  shortcut("z");
  expect(handle.getSnapshot()).toBe("本文後");
  expect(view.state.selection.main.to).toBe(2);
  shortcut("z", { shiftKey: true });
  expect(handle.getSnapshot()).toBe("<u>本文</u>後");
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

test("paragraph alignment leaves the block and enclosing layout in place", async () => {
  const input = "<!-- k { layout:row ratio:1:2 valign:center -->\n<!-- k margin:auto 0 0 auto align:left -->\n本文\n\n次\n<!-- } -->";
  const { button, handle, select } = await mount(input);
  select([input.indexOf("本文"), input.indexOf("本文")]);
  await vi.waitFor(() => expect(button("左揃え").getAttribute("aria-pressed")).toBe("true"));
  button("右揃え").click();
  expect(handle.getSnapshot()).toBe(input.replace("align:left", "align:right"));
});

test("pending character formatting survives paragraph alignment at the same caret", async () => {
  const { button, handle, view, select } = await mount("本文");
  select([0, 0]);
  button("太字").click();
  button("中央揃え").click();
  view.dispatch({ ...view.state.replaceSelection("A"), userEvent: "input.type" });
  expect(handle.getSnapshot()).toMatch(/\balign:center\b/u);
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
  expect(helper.querySelector('[role="switch"]')).toBeNull();
  expect(helper.querySelector('[aria-label="太字"]')).not.toBeNull();
  [...helper.querySelectorAll("button")].find(button => button.textContent === "kmark")!.click();
  expect(handle.getSnapshot()).toMatch(/-->abc<!--.*--> def/u);
});

function pick(selector: string) {
  const button = document.querySelector<HTMLButtonElement>(".kmark-format-panel " + selector);
  expect(button, selector).not.toBeNull();
  flushSync(() => button!.click());
}

function selectOption(label: string, value: string) {
  if (label === "書式の分類") return pick(`[data-group="${value}"]`);
  if (label === "パラメータ") return pick(`[data-parameter="${value}"]`);
  if (label === "適用範囲" && ["column", "row", "table"].includes(value)) return pick(`[data-value="${value}"]`);
  const element = document.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  element.value = value;
  flushSync(() => element.dispatchEvent(new Event("change", { bubbles: true })));
}

function insertCategory(button: (name: string) => HTMLButtonElement, label: string) {
  flushSync(() => button("挿入").click());
  const entry = Array.from(document.querySelectorAll<HTMLButtonElement>(".kmark-insert__menu button"))
    .find(node => node.textContent === label);
  expect(entry).toBeDefined();
  flushSync(() => entry!.click());
  return document.querySelector<HTMLFormElement>("form.kmark-insert")!;
}

function changeField(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })));
}

test.each(["横並び", "縦並び"])("insert a 2 x 3 grid in %s order, keep selected blocks and undo in one step", async label => {
  const source = "A\n\nB\n\nC";
  const { select, handle, view, button } = await mount(source);
  select([0, source.length]);
  await vi.waitFor(() => expect(button("挿入").disabled).toBe(false));
  await new Promise(resolve => requestAnimationFrame(resolve));
  const form = insertCategory(button, label);
  const grid = form.querySelector<HTMLElement>('[role="grid"]')!;
  for (const key of ["ArrowDown", "ArrowRight", "ArrowRight", "Enter"]) {
    flushSync(() => grid.dispatchEvent(new KeyboardEvent("keydown", {key, bubbles: true, cancelable: true})));
  }
  expect(handle.getSnapshot()).toContain(label === "横並び"
    ? "layout:col ratio:1:1 -->\n<!-- kmark { layout:row ratio:1:1:1 -->\nA\n\nB\n\nC"
    : "layout:row ratio:1:1:1 -->\n<!-- kmark { layout:col ratio:1:1 -->\nA\n\nB");
  expect(handle.getSnapshot()).not.toMatch(/gap:|wrap:/u);
  expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("項目4");
  flushSync(() => button("元に戻す").click());
  expect(handle.getSnapshot()).toBe(source);
});

test("table options validate the track count, then insert the requested dimensions", async () => {
  const { button, handle } = await mount("");
  const form = insertCategory(button, "表");
  flushSync(() => form.querySelector<HTMLButtonElement>(".kmark-insert__bar button")!.click());
  const [rows, columns] = form.querySelectorAll<HTMLInputElement>('input[type="number"]');
  changeField(rows, "3");
  changeField(columns, "2");
  const ratio = form.querySelector<HTMLInputElement>('[name="ratio"]')!;
  changeField(ratio, "1:2:3");
  flushSync(() => form.requestSubmit());
  expect(form.querySelector('[role="alert"]')).toBeTruthy();
  expect(handle.getSnapshot()).toBe("");
  changeField(ratio, "1:2");
  flushSync(() => form.requestSubmit());
  expect(handle.getSnapshot().split("\n")).toHaveLength(5);
  expect(handle.getSnapshot()).toContain("<!-- kmark ratio:1:2 -->\n| 列1 | 列2 |");
});

test("table insertion keeps ratio opt-in and resizes the chosen widths", async () => {
  const { button, handle } = await mount("");
  const form = insertCategory(button, "表");
  flushSync(() => form.querySelector<HTMLButtonElement>(".kmark-insert__bar button")!.click());
  const columns = form.querySelectorAll<HTMLInputElement>('input[type="number"]')[1];
  changeField(columns, "3");
  const ratio = form.querySelector<HTMLInputElement>('[name="ratio"]')!;
  expect(ratio.value).toBe("");
  expect(ratio.placeholder).toBe("1:1:1");
  flushSync(() => [...form.querySelectorAll("button")].find(b => b.textContent === "均等分割")!.click());
  expect(ratio.value).toBe("1:1:1");
  changeField(ratio, "80px:2:4");
  changeField(columns, "4");
  expect(ratio.value).toBe("80px:2:4:1");
  changeField(columns, "2");
  expect(ratio.value).toBe("80px:2");
  flushSync(() => form.requestSubmit());
  expect(handle.getSnapshot()).toContain("<!-- kmark ratio:80px:2 -->");
});

test("visiting insertion settings does not add a ratio to a plain table", async () => {
  const { button, handle } = await mount("");
  const form = insertCategory(button, "表");
  flushSync(() => form.querySelector<HTMLButtonElement>(".kmark-insert__bar button")!.click());
  changeField(form.querySelectorAll<HTMLInputElement>('input[type="number"]')[1], "3");
  form.querySelector<HTMLInputElement>('[name="ratio"]')!.focus();
  flushSync(() => form.requestSubmit());
  expect(handle.getSnapshot()).toMatch(/^\| 列1 \| 列2 \| 列3 \|/u);
});

test.each(["横並び", "縦並び"])("layout insertion follows the active %s track count", async label => {
  const { button, handle } = await mount("");
  const form = insertCategory(button, label);
  flushSync(() => form.querySelector<HTMLButtonElement>(".kmark-insert__bar button")!.click());
  const [rows, columns] = form.querySelectorAll<HTMLInputElement>('input[type="number"]');
  const ratio = form.querySelector<HTMLInputElement>('[name="ratio"]')!;
  expect(ratio.value).toBe("1");
  changeField(rows, "2");
  expect(ratio.value).toBe("1:1");
  changeField(columns, "3");
  expect(ratio.value).toBe(label === "横並び" ? "1:1:1" : "1:1");
  const placement = form.querySelector<HTMLSelectElement>('select[name="valign"]')!;
  expect([...placement.options].map(option => option.value)).toEqual(["", "top", "center", "bottom", "stretch"]);
  placement.value = "center";
  flushSync(() => placement.dispatchEvent(new Event("change", { bubbles: true })));
  const slot = form.querySelector<HTMLSelectElement>('select[name="layout_valign"]')!;
  expect([...slot.options].map(option => option.value)).toEqual(["", "top", "center", "bottom"]);
  slot.value = "bottom";
  flushSync(() => slot.dispatchEvent(new Event("change", { bubbles: true })));
  flushSync(() => form.requestSubmit());
  expect(handle.getSnapshot()).toContain("valign:center");
  expect(handle.getSnapshot().match(/layout_valign:bottom/gu)).toHaveLength(1);
  expect(handle.getSnapshot().split("\n")[0]).toContain("layout_valign:bottom");
});

test.each([
  ["画像","path/a (1).png","radius","3mm"],
  ["動画","path/a (1).mp4","video_poster","frame.png"],
  ["3D モデル","path/a (1).glb","3d_fov","50"],
])("insert %s with basic and advanced settings", async (label, path, key, value) => {
  const { button, handle } = await mount("");
  const form = insertCategory(button, label);
  const [file, alt] = form.querySelectorAll<HTMLInputElement>("fieldset > label input");
  changeField(file, path);
  changeField(alt, "Sample");
  changeField(form.querySelector<HTMLInputElement>('[name="width"]')!, "75mm");
  changeField(form.querySelector<HTMLInputElement>('[name="margin"]')!, "auto");
  form.querySelector("details")!.open = true;
  changeField(form.querySelector<HTMLInputElement>('details [name="' + key + '"]')!, value);
  flushSync(() => form.requestSubmit());
  expect(handle.getSnapshot()).toContain("![Sample](<" + path + ">)");
  expect(handle.getSnapshot()).toContain("width:75mm");
  expect(handle.getSnapshot()).toContain("margin:auto");
  expect(handle.getSnapshot()).toContain(key + ":" + value);
});

test("mobile sample inserts only its directive and supports the two Chinese scripts", async () => {
  const { button, handle } = await mount("", true);
  const form = insertCategory(button, "ダミー");
  const language = form.querySelectorAll("select")[1];
  expect(Array.from(language.options, o => o.value)).toEqual(["","ja","en","ko","vi","zh-Hans","zh-Hant"]);
  language.value = "zh-Hant";
  flushSync(() => language.dispatchEvent(new Event("change", { bubbles: true })));
  flushSync(() => form.requestSubmit());
  expect(handle.getSnapshot()).toBe("<!-- kmark dummy_text:400(lang:zh-Hant) -->");
});

test.each([
  ["dummy_text", 2, 2, "- <!-- kmark dummy_text:400 -->😀 tail"],
  ["dummy_image", 2, 4, "- <!-- kmark dummy_image:true --> tail"],
  ["dummy_movie", 2, 4, "- <!-- kmark dummy_movie:true --> tail"],
  ["dummy_3d", 2, 4, "- <!-- kmark dummy_3d:true --> tail"],
] as const)("insert %s at a list cursor or replace one selected emoji", async (key, from, to, expected) => {
  const source = "- 😀 tail";
  const { select, button, handle } = await mount(source);
  select([from, to]);
  await new Promise(resolve => requestAnimationFrame(resolve));
  const form = insertCategory(button, "ダミー");
  const kind = form.querySelector("select")!;
  kind.value = key;
  flushSync(() => kind.dispatchEvent(new Event("change", { bubbles: true })));
  flushSync(() => form.requestSubmit());
  expect(handle.getSnapshot()).toBe(expected);
  flushSync(() => button("元に戻す").click());
  expect(handle.getSnapshot()).toBe(source);
});

test("an invalid movie path leaves the editor intact and cancelling a valid file has no effect", async () => {
  const { button, handle } = await mount("original");
  const form = insertCategory(button, "動画");
  const field = form.querySelector<HTMLInputElement>(".kmark-insert__file input")!;
  changeField(field, "picture.png");
  flushSync(() => form.requestSubmit());
  expect(form.querySelector('[role="alert"]')?.textContent).toContain("メディアの種類");
  changeField(field, "movie.mp4");
  flushSync(() => button("書式設定を閉じる").click());
  expect(handle.getSnapshot()).toBe("original");
  expect(form.isConnected).toBe(false);
});

test("details applies consecutive edits without losing focus or accepting a later remote revision", async () => {
  const { button, select, handle, transactions } = await mount("word");
  select([0, 4]);
  await userEvent.click(button("詳細設定"));
  const panel = document.querySelector<HTMLElement>(".kmark-format-panel")!;
  const search = panel.querySelector<HTMLInputElement>('input[type="search"]')!;
  const apply = async (key: string) => {
    changeField(search, key);
    pick('[data-value="true"]');
    await userEvent.click(panel.querySelector<HTMLButtonElement>(".kmark-field__apply")!);
    expect(panel.isConnected).toBe(true);
    expect(panel.contains(document.activeElement)).toBe(true);
    expect(search.value).toBe(key);
    expect(panel.querySelector('[aria-selected="true"]')?.getAttribute("data-parameter")).toBe(key);
  };
  await apply("underline");
  const first = handle.getSnapshot();
  expect(first).toContain("underline:true");
  await apply("strike");
  expect(handle.getSnapshot()).toContain("strike:true");
  expect(transactions).toHaveLength(2);
  await userEvent.keyboard("{Escape}");
  expect(panel.isConnected).toBe(false);
  await userEvent.click(button("元に戻す"));
  expect(handle.getSnapshot()).toBe(first);
  await userEvent.click(button("元に戻す"));
  expect(handle.getSnapshot()).toBe("word");
  await userEvent.click(button("詳細設定"));
  pick(".kmark-field__apply");
  expect(document.querySelector(".kmark-format-panel")).not.toBeNull();
  handle.applyRemoteContent("updated");
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).toBeNull());
});

test("the panel edits one mixed block from an image caret with a single undo and redo", async () => {
  const source = [
    "<!-- k { layout:row ratio:1:1 -->", "<!-- k width:80mm color:red -->",
    "# Heading", "Text", "<!-- k color:blue -->", "Local", "![pic](a.png)", "", "Other", "<!-- } -->",
  ].join("\n");
  const { button, select, handle, transactions } = await mount(source);
  const at = source.indexOf("pic");
  select([at, at]);
  await userEvent.click(button("詳細設定"));
  selectOption("書式の分類", "paragraph");
  selectOption("パラメータ", "width");
  const field = document.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!;
  expect(field.value).toBe("80mm");
  changeField(field, "60mm");
  pick(".kmark-field__apply");
  const edited = source.replace("80mm", "60mm");
  await vi.waitFor(() => expect(handle.getSnapshot()).toBe(edited));
  expect(transactions).toHaveLength(1);
  await userEvent.keyboard("{Escape}");
  await userEvent.click(button("元に戻す"));
  expect(handle.getSnapshot()).toBe(source);
  await userEvent.click(button("やり直す"));
  expect(handle.getSnapshot()).toBe(edited);
});

test("the layout category can place one paragraph without editing its siblings or content", async () => {
  const opening = "<!-- k { layout:row(align:center valign:center) ratio:1:1 align:left -->";
  const source = opening + "\nA\n\nB\n<!-- } -->";
  const { button, select, handle } = await mount(source);
  const start = source.indexOf("\nB") + 1;
  select([start, start + 1]);
  await userEvent.click(button("詳細設定"));
  selectOption("書式の分類", "layout");
  selectOption("パラメータ", "layout_align");
  pick('[data-value="right"]');
  pick(".kmark-field__apply");
  await vi.waitFor(() => expect(handle.getSnapshot()).toBe(source.replace("\nB", "\n<!-- kmark layout_align:right -->\nB")));
  await userEvent.keyboard("{Escape}");
  await userEvent.click(button("元に戻す"));
  expect(handle.getSnapshot()).toBe(source);
});

test.each(["image", "video"])("the %s category edits shared content alignment and spacing", async category => {
  const media = category === "image" ? "![pic](a.png)" : "![clip](a.mp4)";
  const { button, select, handle } = await mount(media);
  select([0, media.length]);
  await userEvent.click(button("詳細設定"));
  selectOption("書式の分類", category);
  for (const [name, value] of [["align", "right"], ["valign", "bottom"], ["padding_top", "4px"], ["margin_left", "auto"]]) {
    selectOption("パラメータ", name);
    if (name.endsWith("align")) pick('[data-value="' + value + '"]');
    else changeField(document.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!, value);
    pick(".kmark-field__apply");
    await vi.waitFor(() => expect(handle.getSnapshot()).toContain(name + ":" + value));
  }
  expect(handle.getSnapshot()).toContain(media);
  expect(handle.getSnapshot()).not.toContain("object_position");
});

test("image paragraph settings prioritize usable fields without moving the category icons", async () => {
  const image = "![pic](a.png)";
  const { button, select, redraw, handle } = await mount(image);
  select([0, image.length]);
  await userEvent.click(button("詳細設定"));
  const panel = document.querySelector<HTMLElement>(".kmark-format-panel")!;
  const categoryOrder = () => [...panel.querySelectorAll<HTMLElement>("[data-group]")].map(row => row.dataset.group);
  const before = categoryOrder();
  selectOption("書式の分類", "paragraph");
  const rows = [...panel.querySelectorAll<HTMLElement>("[data-parameter]")];
  const original = KMARK_PARAM_SPECS.filter(spec => spec.group === "paragraph");
  expect(rows.map(row => row.dataset.parameter)).toEqual([
    ...original.filter(spec => spec.contexts.includes("image")),
    ...original.filter(spec => !spec.contexts.includes("image")),
  ].map(spec => spec.name));
  expect(rows.slice(0, 4).map(row => row.dataset.parameter)).toEqual(["align", "valign", "page_valign", "width"]);
  expect(rows[0].getAttribute("aria-selected")).toBe("true");
  expect(getComputedStyle(rows[0]).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  selectOption("パラメータ", "page_valign");
  expect([...panel.querySelectorAll<HTMLElement>(".kmark-field__choices [data-value]")].map(b => b.dataset.value))
    .toEqual(["top", "center", "bottom"]);
  rows[0].focus();
  await userEvent.keyboard("{End}");
  expect(document.activeElement).toBe(rows[rows.length - 1]);
  expect(panel.querySelector<HTMLButtonElement>(".kmark-field__apply")?.disabled).toBe(true);
  expect(categoryOrder()).toEqual(before);
  expect(handle.getSnapshot()).toBe(image);
  redraw("next", false, "new text");
  await vi.waitFor(() => expect(panel.isConnected).toBe(false));
});

test("applying a pending typing style stays open until clicking outside", async () => {
  const { button, view, handle } = await mount("body");
  await userEvent.click(button("詳細設定"));
  const panel = document.querySelector<HTMLElement>(".kmark-format-panel")!;
  selectOption("パラメータ", "underline");
  pick('[data-value="true"]');
  await userEvent.click(panel.querySelector<HTMLButtonElement>(".kmark-field__apply")!);
  expect(panel.isConnected).toBe(true);
  expect(panel.textContent).toContain("次の入力");
  expect(handle.getSnapshot()).toBe("body");
  // The dialog covers the editor's center. Click the visible start of its first line.
  await userEvent.click(view.contentDOM.querySelector<HTMLElement>(".cm-line")!, { position: { x: 6, y: 6 } });
  expect(panel.isConnected).toBe(false);
});

test.each(["vscode-dark", "vscode-light"])("unavailable details remain navigable with a neutral outline (%s)", async theme => {
  const { button, handle } = await mount("word");
  const previous = document.documentElement.dataset.appTheme;
  document.documentElement.dataset.appTheme = theme;
  try {
    await userEvent.click(button("詳細設定"));
    const panel = document.querySelector<HTMLElement>(".kmark-format-panel")!;
    const groups = [...panel.querySelectorAll<HTMLButtonElement>("[data-group]")];
    expect(groups.map(b => b.dataset.group)).toEqual(["text", "paragraph", "layout", "heading", "toc",
      "table", "image", "video", "model", "mermaid", "page", "style", "dummy"]);
    expect(panel.querySelector('[role="switch"]')).toBeNull();
    expect(groups[0].hasAttribute("data-unavailable")).toBe(false);
    await userEvent.click(groups[0]);
    const active = panel.querySelector<HTMLButtonElement>('[data-parameter][aria-selected="true"]')!;
    for (const control of [groups[0], active]) {
      await userEvent.hover(panel.querySelector("header")!);
      const selectedColor = getComputedStyle(control).backgroundColor;
      expect(selectedColor).not.toBe("rgba(0, 0, 0, 0)");
      await userEvent.hover(control);
      expect(getComputedStyle(control).backgroundColor).toBe(selectedColor);
    }
    await userEvent.click(groups[5]);
    expect(panel.querySelector('[data-parameter="ratio"]')?.hasAttribute("data-unavailable")).toBe(true);
    await userEvent.keyboard("{ArrowRight}");
    expect(groups[6].getAttribute("aria-pressed")).toBe("true");
    expect(panel.querySelector('[data-parameter="object_position"]')).toBeNull();
    const item = panel.querySelector<HTMLButtonElement>('[data-parameter="align"]')!;
    await userEvent.click(item);
    for (const control of [groups[6], item]) {
      expect(control.disabled).toBe(false);
      expect(control.hasAttribute("data-unavailable")).toBe(true);
      expect(getComputedStyle(control).backgroundColor).toBe("rgba(0, 0, 0, 0)");
      expect(getComputedStyle(control).borderColor).toBe(theme === "vscode-dark" ? "rgb(255, 255, 255)" : "rgb(68, 68, 68)");
      expect(getComputedStyle(control).boxShadow).toBe("none");
    }
    expect(panel.querySelector<HTMLButtonElement>(".kmark-field__apply")?.disabled).toBe(true);
    expect(panel.querySelector('button[title="この項目のヘルプ"]')).not.toBeNull();
    flushSync(() => panel.querySelector("form")!.requestSubmit());
    expect(handle.getSnapshot()).toBe("word");
    selectOption("書式の分類", "style");
    expect(panel.querySelector('[data-parameter="use"]')?.hasAttribute("data-unavailable")).toBe(true);
    changeField(panel.querySelector<HTMLInputElement>('input[type="search"]')!, "font_size");
    const rows = [...panel.querySelectorAll<HTMLElement>("[data-parameter]")];
    const split = rows.findIndex(row => row.hasAttribute("data-unavailable"));
    expect(split).toBeGreaterThan(0);
    expect(rows.slice(split).every(row => row.hasAttribute("data-unavailable"))).toBe(true);
    expect(rows.some(row => row.dataset.parameter === "mermaid_font_size")).toBe(true);
    selectOption("パラメータ", "mermaid_font_size");
    const mermaid = panel.querySelector<HTMLButtonElement>('[data-group="mermaid"]')!;
    expect(mermaid.getAttribute("aria-current")).toBe("true");
    expect(getComputedStyle(mermaid).borderColor).toBe(theme === "vscode-dark" ? "rgb(255, 255, 255)" : "rgb(68, 68, 68)");
  } finally {
    if (previous === undefined) delete document.documentElement.dataset.appTheme;
    else document.documentElement.dataset.appTheme = previous;
  }
});

test.each([false, true])("one search above the details categories filters every group (mobile %s)", async mobile => {
  const { button } = await mount("text", mobile);
  await userEvent.click(button("詳細設定"));
  const panel = document.querySelector<HTMLElement>(".kmark-format-panel[data-details]")!;
  const search = panel.querySelector<HTMLInputElement>('input[type="search"]')!;
  const groups = panel.querySelector<HTMLElement>(".kmark-details__groups")!;
  expect(panel.querySelectorAll('input[type="search"]')).toHaveLength(1);
  expect(panel.querySelector(".kmark-details__picker input")).toBeNull();
  expect(search.getBoundingClientRect().bottom).toBeLessThanOrEqual(groups.getBoundingClientRect().top);
  selectOption("書式の分類", "image");
  changeField(search, "FONT_SIZE");
  const has = (key: string) => !!panel.querySelector(`[data-parameter="${key}"]`);
  expect(has("font_size")).toBe(true);
  expect(has("page_header_font_size")).toBe(true);
  expect(has("mermaid_font_size")).toBe(true);
  const currentGroups = () => [...groups.querySelectorAll<HTMLElement>('[aria-current="true"]')].map(b => b.dataset.group);
  await userEvent.click(panel.querySelector<HTMLElement>('[data-parameter="page_header_font_size"]')!);
  expect(currentGroups()).toEqual(["page"]);
  const pageGroup = groups.querySelector<HTMLButtonElement>('[data-group="page"]')!;
  const highlight = getComputedStyle(pageGroup).backgroundColor;
  expect(highlight).not.toBe("rgba(0, 0, 0, 0)");
  await userEvent.hover(pageGroup);
  expect(getComputedStyle(pageGroup).backgroundColor).toBe(highlight);
  expect(has("font_size")).toBe(true);
  expect(has("mermaid_font_size")).toBe(true);
  await userEvent.keyboard("{Home}");
  expect(document.activeElement?.getAttribute("data-parameter")).toBe("font_size");
  expect(currentGroups()).toEqual(["text"]);
  selectOption("パラメータ", "page_header_font_size");
  const selectedKey = () => panel.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')?.dataset.parameter;
  const value = () => panel.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!;
  changeField(value(), "13pt");
  expect(groups.querySelector('[aria-pressed="true"]')).toBeNull();
  await userEvent.click(pageGroup);
  expect(selectedKey()).toBe("page_header_font_size");
  expect(value().value).toBe("13pt");
  expect(currentGroups()).toEqual([]);
  expect(pageGroup.getAttribute("aria-pressed")).toBe("true");
  expect(search.value).toBe("FONT_SIZE");
  expect(has("font_size")).toBe(false);
  expect(has("page_header_font_size")).toBe(true);
  expect(has("mermaid_font_size")).toBe(false);
  await userEvent.click(pageGroup);
  expect(has("font_size")).toBe(true);
  expect(selectedKey()).toBe("page_header_font_size");
  expect(currentGroups()).toEqual(["page"]);
  expect(value().value).toBe("13pt");
  selectOption("書式の分類", "mermaid");
  expect(selectedKey()).toBe("mermaid_font_size");
  expect(has("page_header_font_size")).toBe(false);
  selectOption("書式の分類", "mermaid");
  expect(search.value).toBe("FONT_SIZE");
  expect(has("font_size")).toBe(true);
  expect(has("page_header_font_size")).toBe(true);
  changeField(search, "no_matching_key");
  expect(currentGroups()).toEqual([]);
  expect(panel.querySelector(".kmark-details__empty")).toBeTruthy();
  expect(panel.querySelector(".kmark-field")).toBeNull();
  changeField(search, "本文フォント");
  expect(has("page_font_family")).toBe(true);
  search.focus();
  await userEvent.keyboard("{Enter}");
  expect(document.activeElement?.getAttribute("data-parameter")).toBe("page_font_family");
  expect(currentGroups()).toEqual(["page"]);
});

test("details restores separate drafts, search, list scroll and scope across documents and mobile", async () => {
  const { button, redraw, host, handle } = await mount("first");
  host.id = "root";
  const open = () => flushSync(() => button("詳細設定").click());
  const search = () => document.querySelector<HTMLInputElement>('.kmark-format-panel input[type="search"]')!;
  const list = () => document.querySelector<HTMLElement>('.kmark-format-panel [role="listbox"]')!;
  const value = () => document.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!;
  const scope = () => document.querySelector<HTMLSelectElement>('select[aria-label="適用範囲"]')!;
  const close = () => flushSync(() => button("書式設定を閉じる").click());
  expect(host.querySelector('[data-panel="style"]')).toBeNull();
  expect(button("挿入").offsetWidth).toBe(button("太字").offsetWidth);
  open();
  selectOption("書式の分類", "text");
  selectOption("パラメータ", "font_size");
  changeField(value(), "12p");
  selectOption("適用範囲", "block");
  selectOption("パラメータ", "color");
  pick('button[aria-label="#1d4ed8"]');
  changeField(search(), "page_");
  selectOption("パラメータ", "page_margin");
  changeField(value(), "23mm");
  selectOption("適用範囲", "section");
  list().scrollTop = 110;
  expect(list().scrollTop).toBe(110);
  close();
  expect(handle.getSnapshot()).toBe("first");
  redraw("second", true, "second");
  await vi.waitFor(() => expect(document.querySelector(".kmark-tools--mobile")).not.toBeNull());
  open();
  expect(search().value).toBe("page_");
  expect(list().scrollTop).toBe(110);
  expect(value().value).toBe("23mm");
  expect(scope().value).toBe("section");
  expect(value().getBoundingClientRect().top).toBeGreaterThan(list().getBoundingClientRect().bottom);
  pick(".kmark-field__apply");
  expect(search().value).toBe("page_");
  expect(list().scrollTop).toBe(110);
  expect(value().value).toBe("23mm");
  expect(scope().value).toBe("section");
  close();
  redraw("third", false, "third");
  await vi.waitFor(() => expect(host.querySelector(".kmark-tools:not(.kmark-tools--mobile)")).not.toBeNull());
  open();
  expect(value().value).toBe("23mm");
  expect(scope().value).toBe("section");
  changeField(search(), "");
  selectOption("書式の分類", "text");
  selectOption("パラメータ", "font_size");
  expect(value().value).toBe("12p");
  expect(scope().value).toBe("block");
  expect(document.querySelector<HTMLButtonElement>(".kmark-field__apply")?.disabled).toBe(true);
  pick('[aria-label="現在値に戻す"]');
  expect(value().value).not.toBe("12p");
  expect(scope().value).toBe("auto");
  selectOption("パラメータ", "color");
  expect(value().value).toBe("#1d4ed8");
  selectOption("書式の分類", "style");
  expect(list().querySelector('[data-parameter="define"]')).not.toBeNull();
  close();
  open();
  expect(document.querySelector('[data-group="style"]')?.getAttribute("aria-pressed")).toBe("true");
});

test("details has keyboard category and option navigation, and fits a narrow viewport", async () => {
  const { button, host, handle } = await mount("word");
  flushSync(() => button("挿入").click());
  const menu = document.querySelector<HTMLElement>(".kmark-insert-panel")!;
  expect(menu.querySelector(".kmark-insert__menu svg")!.getAttribute("width")).toBe(button("太字").querySelector("svg")!.getAttribute("width"));
  expect(getComputedStyle(menu.querySelector(".kmark-insert__menu svg")!).color).toBe(getComputedStyle(button("太字")).color);
  flushSync(() => button("詳細設定").click());
  const panel = document.querySelector<HTMLElement>(".kmark-format-panel")!;
  expect(panel.querySelector(".kmark-field")!.getBoundingClientRect().left).toBeGreaterThan(
    panel.querySelector('[role="listbox"]')!.getBoundingClientRect().right,
  );
  panel.querySelector<HTMLElement>('[data-group="text"]')!.focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(document.activeElement?.getAttribute("data-group")).toBe("paragraph");
  const search = panel.querySelector<HTMLInputElement>('input[type="search"]')!;
  search.focus();
  await userEvent.keyboard("underline{ArrowDown}");
  expect(document.activeElement?.getAttribute("data-parameter")).toBe("underline");
  pick('[data-value="true"]');
  expect(panel.querySelector('[data-value="true"]')?.getAttribute("aria-pressed")).toBe("true");
  const { innerWidth, innerHeight } = window;
  try {
    host.style.width = "320px";
    await page.viewport(320, 640);
    await vi.waitFor(() => expect(panel.getBoundingClientRect().right).toBeLessThanOrEqual(320));
    expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
    expect(panel.querySelector(".kmark-field__apply")!.getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(panel.getBoundingClientRect().bottom);
    expect(panel.querySelector(".kmark-field")!.getBoundingClientRect().top).toBeGreaterThan(
      panel.querySelector('[role="listbox"]')!.getBoundingClientRect().bottom,
    );
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(panel.isConnected).toBe(false));
    expect(handle.getSnapshot()).toBe("word");
  } finally {
    await page.viewport(innerWidth, innerHeight);
  }
});

test.each([
  ["auto", "本文"],
  ["document", "<!-- kmark { page_margin:8mm -->\n本文\n<!-- kmark } -->"],
])("details writes a standalone document directive for %s and undoes it in one step", async (scope, input) => {
  const { handle, button, select, transactions, view, shortcut } = await mount(input);
  select([input.indexOf("本文"), input.indexOf("本文") + 2]);
  await userEvent.click(button("詳細設定"));
  selectOption("書式の分類", "page");
  selectOption("パラメータ", "page_margin");
  selectOption("適用範囲", scope);
  changeField(document.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!, "15mm");
  pick(".kmark-field__apply");
  expect(handle.getSnapshot()).toBe("<!-- kmark page_margin:15mm -->\n\n本文");
  expect(transactions).toHaveLength(1);
  expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("本文");
  await userEvent.keyboard("{Escape}");
  shortcut("z");
  expect(handle.getSnapshot()).toBe(input);
});

test.each([
  ["フォント", "document", "page_font_family", "Georgia", "Arial"],
  ["サイズ", "document", "page_font_size", "16pt", "9pt"],
  ["フォント", "header", "page_header_font_family", "Georgia", "Arial"],
  ["サイズ", "header", "page_header_font_size", "16pt", "9pt"],
  ["フォント", "heading", "page_heading_font_family", "Georgia", "Arial"],
] as const)("%s applies %s across page breaks and nested settings", async (label, scope, key, value, old) => {
  const input = `前\n<!-- --- -->\n<!-- kmark { ${key}:${old} page_margin:9mm -->\n対象\n<!-- kmark } -->\n<!-- --- -->\n後`;
  const { handle, button, select, transactions, view } = await mount(input);
  select([input.indexOf("対象"), input.indexOf("対象") + 2]);
  await userEvent.click(button(label));
  const field = () => document.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!;
  const selectScope = () => {
    const options = document.querySelector<HTMLSelectElement>('select[aria-label="適用範囲"]')!.options;
    const labels = [...options].map(o => o.text);
    expect(labels).toContain("文書全体");
    expect(labels).toContain("ヘッダー");
    expect(labels.includes("見出し")).toBe(label === "フォント");
    selectOption("適用範囲", scope);
    expect(document.querySelector(".kmark-field__key code")?.textContent).toBe(key);
  };
  selectScope();
  expect(field().value).toBe(old);
  changeField(field(), value);
  pick(".kmark-field__apply");
  const result = handle.getSnapshot();
  expect(transactions).toHaveLength(1);
  expect(result.slice(0, result.indexOf("前"))).toBe(`<!-- kmark ${key}:${value} -->\n\n`);
  expect(result.endsWith("後")).toBe(true);
  expect(result).toContain(value);
  expect(result).not.toContain(key + ":" + old);
  expect(result).toContain("page_margin:9mm");
  expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("対象");
  await userEvent.click(button(label));
  selectScope();
  expect(field().value).toBe(value);
  pick(".kmark-field__buttons button[type=button]");
  expect(handle.getSnapshot()).not.toContain(key + ":");
  await userEvent.keyboard("{Control>}zz{/Control}");
  expect(handle.getSnapshot()).toBe(input);
});

test("font targets keep edited values, validate units and work without a selection in details", async () => {
  const { button, handle } = await mount("本文");
  await userEvent.click(button("詳細設定"));
  selectOption("書式の分類", "text");
  const field = () => document.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!;
  const submit = () => document.querySelector<HTMLButtonElement>(".kmark-field__apply")!;
  selectOption("パラメータ", "font_size");
  changeField(field(), "1em");
  selectOption("適用範囲", "document");
  expect(field().value).toBe("1em");
  expect(submit().disabled).toBe(true);
  changeField(field(), "16pt");
  await userEvent.click(submit());
  expect(handle.getSnapshot()).toContain("page_font_size:16pt");
  selectOption("パラメータ", "font_family");
  changeField(field(), "Noto Serif JP");
  selectOption("適用範囲", "heading");
  await userEvent.click(submit());
  expect(handle.getSnapshot()).toContain('page_heading_font_family:"Noto Serif JP"');
  expect(handle.getSnapshot()).not.toContain("page_heading_font_size");
  await userEvent.keyboard("{Escape}");
  await userEvent.click(button("詳細設定"));
  expect(document.querySelector<HTMLSelectElement>('select[aria-label="適用範囲"]')?.value).toBe("heading");
  expect(field().value).toBe("Noto Serif JP");
  const help = vi.fn();
  window.addEventListener("kmark-context-help", help, { once: true });
  try {
    pick('button[title="この項目のヘルプ"]');
    expect(help).toHaveBeenCalledWith(expect.objectContaining({ detail: "param.page_heading_font_family" }));
  } finally {
    window.removeEventListener("kmark-context-help", help);
  }
});

test("document font targets reach every printed sheet and leave standard preview unchanged", async () => {
  const input = '<!-- kmark page_header_left:"Header" -->\n# First\n\nA\n<!-- --- -->\n## Second\n\nB';
  const { button, handle, select } = await mount(input);
  select([input.length, input.length]);
  const before = await renderMarkdownPreview(input, null, "standard");
  for (const [label, scope, value] of [
    ["フォント", "document", "Georgia"], ["サイズ", "document", "16pt"],
    ["フォント", "heading", "Arial"], ["フォント", "header", "Verdana"], ["サイズ", "header", "9pt"],
  ]) {
    await userEvent.click(button(label));
    selectOption("適用範囲", scope);
    changeField(document.querySelector<HTMLInputElement>('.kmark-field__value input[type="text"]')!, value);
    pick(".kmark-field__apply");
  }
  const source = handle.getSnapshot();
  const standard = await renderMarkdownPreview(source, null, "standard");
  expect(standard.defaultTextStyle).toEqual(before.defaultTextStyle);
  if (standard.mode !== "standard") throw new Error("Expected standard preview");
  expect(standard.html).not.toMatch(/Georgia|Arial|Verdana|16pt|9pt/);
  const paper = await renderMarkdownPreview(source, null, "a4");
  if (paper.mode !== "a4") throw new Error("Expected paper preview");
  expect(paper.pages).toHaveLength(2);
  for (const sheet of paper.pages) {
    expect(sheet.textStyle).toMatchObject({ fontFamily: "Georgia", fontSize: "16pt", headingFontFamily: "Arial" });
    expect(sheet.pageChromeConfig.header).toMatchObject({ enabled: true, left: "Header", fontFamily: "Verdana", fontSize: "9pt" });
  }
  const printer = createBrowserMarkdownDocumentPrinter({
    prepareA4Preview: prepareA4PrintPreview,
    async printWindow(win) {
      const frames = win.document.querySelectorAll<HTMLElement>(".kmark-print-page");
      expect(frames).toHaveLength(2);
      for (const frame of frames) {
        expect(frame.style.getPropertyValue("--kmark-font-family")).toBe("Georgia");
        expect(frame.style.getPropertyValue("--kmark-heading-font-family")).toBe("Arial");
        expect(frame.style.getPropertyValue("--kmark-font-size")).toBe("16pt");
        const header = frame.querySelector<HTMLElement>(".kmark-page-header")!;
        expect(header.style.fontSize).toBe("9pt");
        expect(header.style.fontFamily).toBe("Verdana");
      }
    },
  });
  await printer.print({ displayMode: "a4", sourceFileName: "type.md", pages: paper.pages });
});

test("all published fields are reachable, page changes respect scope and undo", async () => {
  const input = "前\n<!-- --- -->\n対象\n<!-- --- -->\n次";
  const { handle, button, select, transactions } = await mount(input);
  select([input.indexOf("対象"), input.indexOf("対象") + 2]);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  const fields = new Set<string>();
  const groups = document.querySelectorAll<HTMLButtonElement>('.kmark-format-panel [data-group]');
  expect(groups).toHaveLength(13);
  for (const group of groups) {
    expect(group.querySelector("svg")).not.toBeNull();
    selectOption("書式の分類", group.dataset.group!);
    for (const option of document.querySelectorAll<HTMLElement>('.kmark-format-panel [data-parameter]')) {
      fields.add(option.dataset.parameter!);
    }
  }
  expect(fields).toEqual(new Set(KMARK_PARAM_SPECS.map(spec => spec.name)));
  selectOption("書式の分類", "page");
  selectOption("パラメータ", "page_direction");
  selectOption("適用範囲", "section");
  pick('[data-value="horizontal"]');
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
  await vi.waitFor(() => expect(handle.getSnapshot()).toBe("前<u>**仮名**</u>後"));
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

test.each([false, true])("Markdown tools edit selected source in one undo step (mobile %s)", async mobile => {
  const { handle, button, select, view } = await mount("一😀\n二", mobile);
  select([5, 0]);
  await userEvent.click(button("見出し"));
  expect(document.querySelectorAll(".kmark-heading-panel button")).toHaveLength(6);
  await userEvent.click(button("見出し 3"));
  expect(handle.getSnapshot()).toBe("### 一😀\n### 二");
  expect(view.state.selection.main.anchor).toBeGreaterThan(view.state.selection.main.head);
  await userEvent.keyboard("{Control>}z{/Control}");
  expect(handle.getSnapshot()).toBe("一😀\n二");
  for (const [label, expected] of [
    ["箇条書き", "- 一😀\n- 二"], ["番号付きリスト", "1. 一😀\n2. 二"], ["タスクリスト", "- [ ] 一😀\n- [ ] 二"],
    ["引用", "> 一😀\n> 二"], ["コードブロック", "```\n一😀\n二\n```"], ["水平線", "一😀\n二\n\n---\n\n"],
    ["リンク", "[一😀]()\n二"], ["インラインコード", "`一😀`\n二"],
  ]) {
    select([0, label === "リンク" || label === "インラインコード" ? 3 : 5]);
    await userEvent.click(button(label));
    expect(handle.getSnapshot(), label).toBe(expected);
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(handle.getSnapshot(), label).toBe("一😀\n二");
  }
  for (const name of ["表", "画像", "動画", "3D モデル"]) {
    await userEvent.click(button(name));
    expect(document.querySelector(`.kmark-insert-panel[aria-label="${name}"] form`)).toBeTruthy();
    await userEvent.keyboard("{Escape}");
  }
});

test("toolbar media buttons switch directly between insertion forms and insert the selected media", async () => {
  const { button, handle } = await mount("");
  await userEvent.click(button("画像"));
  for (const [label, path, field] of [["動画", "clip.mp4", "video_loop"], ["3D モデル", "part.glb", "3d_view"]]) {
    await userEvent.click(button(label));
    const form = document.querySelector<HTMLFormElement>(`.kmark-insert-panel[aria-label="${label}"] form`)!;
    expect(form.querySelector(`[name="${field}"]`)).toBeTruthy();
    changeField(form.querySelector<HTMLInputElement>(".kmark-insert__file input")!, path);
    flushSync(() => form.requestSubmit());
    expect(handle.getSnapshot()).toContain(path);
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(handle.getSnapshot()).toBe("");
  }
});

test("desktop tools wrap as groups and keep every control across split positions", async () => {
  const { host } = await mount("本文");
  const toolbar = host.querySelector<HTMLElement>(".kmark-tools")!;
  const buttons = [...toolbar.querySelectorAll("button")].filter(button => button.offsetWidth);
  expect(buttons.map(button => button.getAttribute("aria-label"))).toContain("中央揃え");
  for (const width of [180, 210, 250, 280, 330, 370, 445, 470, 555, 620, 640, 745, 805, 840, 1080, 1440]) {
    host.style.width = width + "px";
    expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
    expect(toolbar.scrollHeight).toBeLessThanOrEqual(toolbar.clientHeight);
    expect(host.querySelector<HTMLElement>(".kmark-editor-host")!.clientHeight).toBeGreaterThan(80);
    const bounds = toolbar.getBoundingClientRect();
    for (const caption of toolbar.querySelectorAll(".kmark-tools__field span")) {
      expect(caption.scrollWidth, width + " " + caption.textContent).toBeLessThanOrEqual(caption.clientWidth);
    }
    for (const button of buttons) {
      const rect = button.getBoundingClientRect();
      expect(rect.width, width + " " + button.getAttribute("aria-label")).toBeGreaterThan(0);
      expect(rect.right).toBeLessThanOrEqual(bounds.right);
      expect(rect.bottom).toBeLessThanOrEqual(bounds.bottom);
    }
    for (const group of toolbar.querySelectorAll(".kmark-tools__history, .kmark-tools__fonts, .kmark-tools__emphasis, .kmark-tools__colors, .kmark-tools__alignment")) {
      expect(new Set([...group.querySelectorAll("button")].map(b => b.offsetTop)).size).toBe(1);
    }
    if (width === 180) expect(buttons[buttons.length - 1].offsetTop).toBeGreaterThan(buttons[0].offsetTop);
    if (width === 1440) expect(buttons[buttons.length - 1].offsetTop).toBe(buttons[0].offsetTop);
  }
});

test("an open details panel follows its wrapped button when a split moves and the toolbar scrolls", async () => {
  const { host, button, select, view } = await mount("sample");
  select([1, 4]);
  const selection = view.state.selection;
  const detail = button("詳細設定");
  detail.click();
  const toolbar = host.querySelector<HTMLElement>(".kmark-tools")!;
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  const panel = document.querySelector<HTMLElement>(".kmark-format-panel")!;
  const expectBelow = () => expect(panel.getBoundingClientRect().top)
    .toBeCloseTo(detail.getBoundingClientRect().bottom + 6, 0);
  expectBelow();
  const initialTop = detail.offsetTop;
  host.style.width = "180px";
  expect(detail.offsetTop).toBeGreaterThan(initialTop);
  await vi.waitFor(expectBelow);
  host.style.height = "135px";
  toolbar.scrollTop = toolbar.scrollHeight;
  expect(toolbar.scrollTop).toBeGreaterThan(0);
  await vi.waitFor(expectBelow);
  expect(view.state.selection.eq(selection)).toBe(true);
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
  expect(document.querySelector('[data-value="vertical"]')?.getAttribute("aria-pressed")).toBe("true");
  pick('[data-value="horizontal"]');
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

test("layout panel counts blank-separated image blocks and creates one vertical grid with a single undo", async () => {
  const input = "![](a.png)\n\n![](b.png)\n\nAfter";
  const { select, button, handle, transactions } = await mount(input);
  select([0, input.lastIndexOf("\n\n")]);
  button("詳細設定").click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  selectOption("書式の分類", "layout");
  selectOption("パラメータ", "ratio");
  selectOption("適用範囲", "column");
  const panel = document.querySelector(".kmark-format-panel")!;
  expect(panel.textContent).toContain("対象数 2");
  expect(panel.querySelector<HTMLInputElement>(".kmark-field__value input")!.value).toBe("1:1");
  const preset = [...panel.querySelectorAll("button")].find(b => b.textContent === "1:2")!;
  flushSync(() => preset.click());
  panel.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(handle.getSnapshot()).toMatch(/layout:column ratio:1:2 -->\n!\[\]\(a.png\)\n\n!\[\]\(b.png\)\n<!-- kmark \} -->\n\nAfter/u);
  expect(transactions).toHaveLength(1);
  await vi.waitFor(() => expect(button("元に戻す").disabled).toBe(false));
  button("元に戻す").click();
  expect(handle.getSnapshot()).toBe(input);
});

test("ratio drafts stay with their selection and untouched tables open at equal widths", async () => {
  const input = "| A | B | C |\n| - | - | - |\n\n| X | Y |\n| - | - |";
  const { select, button, handle } = await mount(input);
  const open = (letter: string) => {
    const position = input.indexOf(letter);
    select([position, position]);
    flushSync(() => button("詳細設定").click());
    selectOption("パラメータ", "ratio");
    return document.querySelector<HTMLInputElement>(".kmark-field__value input")!;
  };
  const first = open("A");
  expect(first.value).toBe("1:1:1");
  changeField(first, "2:3:4");
  selectOption("適用範囲", "row");
  expect(first.value).toBe("1");
  selectOption("適用範囲", "table");
  expect(first.value).toBe("2:3:4");
  flushSync(() => button("書式設定を閉じる").click());
  expect(open("X").value).toBe("1:1");
  pick(".kmark-field__apply");
  expect(handle.getSnapshot()).toContain("ratio:1:1 -->\n| X | Y |");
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
  expect(field.value).toBe("80px:2:3");
  selectOption("適用範囲", "row");
  expect(field.value).toBe("1:2");
  selectOption("適用範囲", "table");
  flushSync(() => [...panel.querySelectorAll("button")].find(b => b.textContent === "均等分割")!.click());
  expect(field.value).toBe("1:1:1");
  panel.querySelector<HTMLButtonElement>(".kmark-field__apply")!.click();
  expect(handle.getSnapshot()).toContain("ratio:1:1:1");
  await vi.waitFor(() => expect(button("元に戻す").disabled).toBe(false));
  expect(panel.isConnected).toBe(true);
  [...panel.querySelectorAll("button")].find(b => b.textContent === "指定を削除")!.click();
  expect(handle.getSnapshot()).toContain("layout:row ratio:1,2");
  expect(handle.getSnapshot()).not.toContain("ratio:1:1:1");
});
