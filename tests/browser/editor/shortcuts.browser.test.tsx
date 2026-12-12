import { currentCompletions } from "@codemirror/autocomplete";
import { EditorView } from "@codemirror/view";
import { useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../../src/App.css";
import type { ShortcutOverrides } from "../../../src/domain/shortcuts";
import { setUiLanguage } from "../../../src/i18n";
import { DesktopMarkdownInput, type MarkdownEditorHandle } from "../../../src/ui/components/DesktopMarkdownInput";
import { useBrowserShortcutGuard } from "../../../src/ui/hooks/useBrowserShortcutGuard";
import { ShortcutProvider, useShortcutCommands, useShortcuts } from "../../../src/ui/shortcuts";

let dispose = () => {};
afterEach(() => { dispose(); setUiLanguage("ja"); });

function button(label: string) {
  const element = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  expect(element, label).not.toBeNull();
  return element!;
}

function action(label: string) {
  const match = [...document.querySelectorAll<HTMLButtonElement>(".shortcut-dialog button")]
    .find(element => element.textContent === label);
  expect(match, label).toBeDefined();
  return match!;
}

async function mount(content = "word", initial: ShortcutOverrides = {}, fail = false) {
  const host = document.createElement("div");
  host.className = "edit-section__editor";
  host.style.cssText = "width:960px;height:430px";
  document.body.append(host);
  const root = createRoot(host);
  let handle!: MarkdownEditorHandle;
  const events: string[] = [];
  function Surface() {
    useBrowserShortcutGuard();
    const { label } = useShortcuts();
    useShortcutCommands({
      "file.save": () => events.push("save"),
      "file.saveAs": () => events.push("saveAs"),
      "help.manual": () => events.push("manual"),
      "view.menu": () => events.push("menu"),
      "edit.find": () => handle.openSearch(),
      "edit.replace": () => handle.openReplace(),
      "view.preview": () => events.push("preview"),
    });
    return <>
      <input aria-label="設定入力" />
      <span id="save-shortcut">{label("file.save")}</span>
      <DesktopMarkdownInput document={{ key: "test", content }} appThemeId="vscode-dark" editFontId="Consolas"
        onEditorHandleChange={next => { if (next) handle = next; }} onTransaction={() => {}}
        lineWrappingEnabled showLineNumbers multiCursorModifier="alt" />
    </>;
  }
  function Harness() {
    const [overrides, change] = useState(initial);
    return <ShortcutProvider overrides={overrides} onChange={async value => {
      if (fail) throw new Error("保存先なし");
      change(value);
    }}><Surface /></ShortcutProvider>;
  }
  dispose = () => { flushSync(() => root.unmount()); host.remove(); };
  flushSync(() => root.render(<Harness />));
  await vi.waitFor(() => expect(host.querySelector(".kmark-tools")).not.toBeNull());
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  view.focus();
  return { view, events, handle, host };
}

async function settings() {
  await userEvent.keyboard("{F2}k");
  await vi.waitFor(() => expect(document.querySelector(".shortcut-dialog[open]")).not.toBeNull());
}

test("toolbar menu and global commands share the dispatcher and leave form fields and IME alone", async () => {
  const { view, events, host } = await mount();
  expect(host.querySelector(".kmark-tools button")).toBe(button("メニュー"));
  await userEvent.click(button("メニュー"));
  await userEvent.keyboard("{Control>}{Shift>}b{/Shift}s{Shift>}s{/Shift}{/Control}{F1}{F8}{F2}h");
  expect(events).toEqual(["menu", "menu", "save", "saveAs", "manual", "preview", "manual"]);
  host.querySelector<HTMLInputElement>("input")!.focus();
  await userEvent.keyboard("{Control>}s{/Control}");
  view.focus();
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }));
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  expect(events).toHaveLength(7);
});

test("F2 shows available options and cancels on Escape, blur and timeout", async () => {
  const { view, events } = await mount();
  await userEvent.keyboard("{F2}");
  await vi.waitFor(() => expect(document.querySelector(".shortcut-prefix")?.textContent).toContain("フォント"));
  await userEvent.keyboard("{Escape}h");
  expect(events).toEqual([]);
  await userEvent.keyboard("{F2}");
  view.contentDOM.blur();
  await vi.waitFor(() => expect(document.querySelector(".shortcut-prefix")).toBeNull());
  view.focus();
  await userEvent.keyboard("{F2}");
  await vi.waitFor(() => expect(document.querySelector(".shortcut-prefix")).toBeNull(), { timeout: 3800 });
  await userEvent.keyboard("h");
  expect(events).toEqual([]);
});

test("toolbar commands survive shortcut removal, rebound actions preserve selection, and help inserts at its end", async () => {
  const { view, handle } = await mount("word!", {
    "format.bold": [], "format.italic": ["Mod+B"], "format.underline": ["F4 U"],
  });
  view.dispatch({ selection: { anchor: 4, head: 0 } });
  await userEvent.keyboard("{Control>}b{/Control}");
  expect(handle.getSnapshot()).toContain("font_style:italic");
  await userEvent.keyboard("{F4}u");
  expect(handle.getSnapshot()).toContain("underline:true");
  await userEvent.click(button("太字"));
  expect(handle.getSnapshot()).toContain("font_weight:bold");
  expect(button("太字").title).not.toContain("Ctrl+B");
  await userEvent.keyboard("{Control>}z{/Control}");
  expect(handle.getSnapshot()).not.toContain("font_weight");
  const before = handle.getSnapshot();
  expect(handle.insertHelpExample("例\r\n次")).toBe(true);
  expect(handle.getSnapshot()).toBe(before.replace("word", "word例\n次"));
  await userEvent.keyboard("{Control>}z{/Control}");
  expect(handle.getSnapshot()).toBe(before);
  handle.setExternalReloadLocked(true);
  expect(handle.insertHelpExample("ignored")).toBe(false);
  expect(handle.getSnapshot()).toBe(before);
});

test("page and font keys open the matching panel and parameter help sends its canonical ID", async () => {
  await mount();
  await userEvent.keyboard("{F2}p");
  const selected = () => document.querySelector<HTMLSelectElement>('select[aria-label="パラメータ"]')?.value;
  await vi.waitFor(() => expect(selected()).toBe("page_size"));
  const details: string[] = [];
  window.addEventListener("kmark-context-help", event => details.push((event as CustomEvent<string>).detail), { once: true });
  await userEvent.click(document.querySelector<HTMLButtonElement>('.kmark-format-panel button[title="この項目のヘルプ"]')!);
  expect(details).toEqual(["param.page_size"]);
  await userEvent.keyboard("{F2}f");
  await vi.waitFor(() => expect(document.querySelector(".kmark-field__key")?.textContent).toContain("font_family"));
});

test("recording supports a second binding, prefix conflict cancellation, reassignment and reset", async () => {
  const { events, view } = await mount();
  await settings();
  await userEvent.click(button("上書き保存 に割り当てを追加"));
  await userEvent.keyboard("{F2}h");
  expect(document.querySelector(".shortcut-warning")?.textContent).toContain("競合");
  await userEvent.click(action("キャンセル"));
  await userEvent.click(button("上書き保存 に割り当てを追加"));
  await userEvent.keyboard("{F2}");
  expect(document.querySelectorAll(".shortcut-warning li").length).toBeGreaterThan(4);
  await userEvent.keyboard("h");
  await userEvent.click(action("再割り当て"));
  await vi.waitFor(() => expect(document.querySelector("#save-shortcut")?.textContent).toBe("Ctrl+S / F2 → H"));
  await userEvent.click(button("ショートカット設定を閉じる"));
  view.focus();
  await userEvent.keyboard("{F2}h{Control>}s{/Control}");
  expect(events).toEqual(["save", "save"]);
  await settings();
  await userEvent.click(button("上書き保存 の Ctrl+S を解除"));
  await vi.waitFor(() => expect(document.querySelector("#save-shortcut")?.textContent).toBe("F2 → H"));
  await userEvent.click(action("すべて既定に戻す"));
  await userEvent.click(action("既定に戻す"));
  await vi.waitFor(() => expect(document.querySelector("#save-shortcut")?.textContent).toBe("Ctrl+S"));
});

test("a failed preference save leaves the effective shortcut unchanged", async () => {
  await mount("sample", {}, true);
  await settings();
  await userEvent.click(button("上書き保存 の Ctrl+S を解除"));
  await vi.waitFor(() => expect(document.querySelector(".shortcut-warning")?.textContent).toContain("保存先なし"));
  expect(document.querySelector("#save-shortcut")?.textContent).toBe("Ctrl+S");
});

test("find and replace work from within the search panel, and remapping suppresses old defaults", async () => {
  const { view } = await mount("sample", { "edit.find": ["F4"] });
  await userEvent.keyboard("{Control>}f{/Control}");
  expect(view.dom.querySelector(".cm-search")).toBeNull();
  await userEvent.keyboard("{F4}");
  await vi.waitFor(() => expect(view.dom.querySelector(".cm-search")).not.toBeNull());
  await userEvent.keyboard("sam{Control>}{Shift>}f{/Shift}{/Control}");
  expect(document.activeElement).toBe(view.dom.querySelector("input[name=replace]"));
});

test("live language changes preserve the editor, selection, query, replacement, and undo", async () => {
  const { view, handle, host } = await mount("example");
  view.dispatch({ selection: { anchor: 5, head: 1 } });
  await userEvent.keyboard("{Control>}bf{/Control}");
  const before = handle.getSnapshot();
  const selection = view.state.selection;
  expect(before).toContain("font_weight:bold");
  await userEvent.keyboard("amp{Control>}{Shift>}f{/Shift}{/Control}new");
  const field = (name: string) => view.dom.querySelector<HTMLInputElement>(`.cm-search input[name=${name}]`)!;
  field("replace").setSelectionRange(1, 3, "backward");
  for (const [language, bold, find] of [["en", "Bold", "Find"], ["zh", "粗体", "查找"], ["ko", "굵게", "찾기"]] as const) {
    setUiLanguage(language);
    await vi.waitFor(() => expect(field("search").placeholder).toBe(find));
    expect(button(bold).disabled).toBe(false);
    const toolbar = host.querySelector<HTMLElement>(".kmark-tools")!;
    const column = host.querySelector<HTMLElement>(".kmark-editor-column")!;
    for (const width of [180, 210, 240, 310, 400, 500, 555, 580, 650, 780, 840, 960]) {
      column.style.flex = "0 0 " + width + "px";
      expect(toolbar.scrollWidth, language + "/" + width).toBeLessThanOrEqual(toolbar.clientWidth);
    }
    column.style.flex = "";
    expect(field("search").value).toBe("amp");
    expect(field("replace").value).toBe("new");
    expect(field("replace").selectionStart).toBe(1);
    expect(field("replace").selectionEnd).toBe(3);
    expect(field("replace").selectionDirection).toBe("backward");
    expect(document.activeElement).toBe(field("replace"));
    expect(EditorView.findFromDOM(host.querySelector(".cm-content")!)).toBe(view);
    expect(view.state.selection.eq(selection)).toBe(true);
    expect(handle.getSnapshot()).toBe(before);
  }
  await userEvent.keyboard("{Escape}{Control>}z{/Control}");
  expect(handle.getSnapshot()).toBe("example");
  await userEvent.keyboard("{F2}p");
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")?.textContent).toContain("용지"));
  expect(document.querySelector(".kmark-format-panel")?.textContent).not.toMatch(/[ぁ-んァ-ヶ]/u);
  await userEvent.keyboard("{Escape}");
  await settings();
  expect(document.querySelector(".shortcut-dialog")?.textContent).toContain("키보드 단축키");
  expect(document.querySelector(".shortcut-dialog")?.textContent).not.toMatch(/[ぁ-んァ-ヶ]/u);
});

test("table and kMark remaps suppress former defaults without interfering with prose", async () => {
  const source = "<!-- k underline:true -->\n\n| X | Y |\n| --- | --- |\n| a | b |";
  const { view, handle } = await mount(source, {
    "table.next": ["F4"], "kmark.complete": ["F6"], "kmark.comment": ["F9"],
  });
  view.dispatch({ selection: { anchor: source.indexOf("a |") } });
  await userEvent.keyboard("{F4}");
  expect(view.state.selection.main.from).toBeGreaterThan(source.indexOf("a |"));
  view.dispatch({ selection: { anchor: source.indexOf("true") + 2 } });
  await userEvent.keyboard("{Escape}{Control>} {/Control}");
  expect(currentCompletions(view.state)).toHaveLength(0);
  await userEvent.keyboard("{F6}");
  await vi.waitFor(() => expect(currentCompletions(view.state).map(c => c.label)).toContain("false"));
  await userEvent.keyboard("{Escape}{Control>}/{/Control}");
  expect(handle.getSnapshot()).toContain("underline:true");
  await userEvent.keyboard("{F9}");
  expect(handle.getSnapshot()).toContain("/* underline:true */");
});

test("table shortcuts use localized grid labels and keep table operations scoped", async () => {
  setUiLanguage("en");
  const { view, handle } = await mount("", { "table.insert": ["F7"], "table.addRowBelow": ["F2 A"] });
  await userEvent.keyboard("{F7}");
  const dialog = view.dom.querySelector(".cm-markdownTableInsertDialog");
  expect(dialog?.getAttribute("aria-label")).toContain("Table");
  await userEvent.keyboard("{ArrowDown}{ArrowRight}{Enter}");
  expect(handle.getSnapshot()).toContain("Column 1");
  expect(view.state.doc.lines).toBe(3);
  await userEvent.keyboard("{F2}a");
  expect(view.state.doc.lines).toBe(4);
  await userEvent.keyboard("{Control>}z{/Control}");
  expect(view.state.doc.lines).toBe(3);
});
