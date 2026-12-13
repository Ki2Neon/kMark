import { closeBrackets } from "@codemirror/autocomplete";
import { history, undo } from "@codemirror/commands";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { kmarkInputExtension } from "../../../src/adapters/editor/codeMirrorKmarkInput";
import { DesktopMarkdownInput } from "../../../src/ui/components/DesktopMarkdownInput";
import { initializeKmarkWeb, renderMarkdownPreviewWithWasm } from "../../../src/wasm/kmarkWeb";

let dispose = () => {};
beforeAll(async () => { await initializeKmarkWeb(); });
afterEach(() => dispose());

function editor(doc: string, mobile = false) {
  const host = document.createElement("div");
  host.style.cssText = "height:420px;width:600px";
  document.body.append(host);
  let view: EditorView;
  if (mobile) {
    const root = createRoot(host);
    flushSync(() => root.render(
      <DesktopMarkdownInput
        document={{ key: "test", content: doc }} appThemeId="vscode-dark" editFontId="Consolas"
        showMobileInputHelperBar blurOnEscapeWhenSelectionEmpty lineWrappingEnabled
        showLineNumbers multiCursorModifier="alt"
        onTransaction={() => {}} onEditorHandleChange={() => {}}
      />,
    ));
    view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
    dispose = () => { flushSync(() => root.unmount()); host.remove(); };
  } else {
    view = new EditorView({
      parent: host, doc,
      extensions: [EditorState.allowMultipleSelections.of(true), history(), kmarkInputExtension(), closeBrackets()],
    });
    dispose = () => { view.destroy(); host.remove(); };
  }
  view.focus();
  const select = (anchor: number, head = anchor) => view.dispatch({ selection: EditorSelection.range(anchor, head) });
  const key = (key: string, options: KeyboardEventInit = {}) =>
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", {
      key, bubbles: true, cancelable: true, ctrlKey: key === "/", ...options,
    }));
  const input = (data: string, isComposing = false) =>
    view.contentDOM.dispatchEvent(new InputEvent("beforeinput", {
      data, inputType: "insertText", isComposing, bubbles: true, cancelable: true,
    }));
  return { host, view, select, key, input, text: () => view.state.doc.toString() };
}

test("Ctrl+/ normalizes partial selections, preserves quotes and URLs, and undoes once", () => {
  const group = 'header:true(left:"見出し🌸 // intact" font(size:10pt color:#666))';
  const original = "<!-- kmark {\n  page(size:A4 " + group + ")\n  color:rgb(1, 2, 3)\n-->\nbody\n<!-- k } -->";
  const { view, select, key, text } = editor(original);
  const name = original.indexOf("header");
  select(name + 3, name + 1);
  key("/");
  expect(text()).toBe(original.replace(group, "/* " + group + " */"));
  expect(view.state.selection.main.anchor).toBeGreaterThan(view.state.selection.main.head);
  key("/");
  expect(text()).toBe(original);
  select(original.indexOf("🌸"));
  key("/");
  expect(text()).toContain('/* left:"見出し🌸 // intact" */ font(');
  undo(view);
  expect(text()).toBe(original);
  select(original.indexOf("2, 3"));
  key("/");
  expect(text()).toContain("/* color:rgb(1, 2, 3) */");
});

test("multi-line settings and already disabled children survive a double toggle", () => {
  const body = "font(\n    size:12pt\n    /* style:italic */\n    weight:bold\n  )";
  const original = "<!-- k\n  " + body + "\n  // underline:true\n  color:red\n-->\n本文";
  const { select, key, text } = editor(original);
  select(original.indexOf("12pt"), original.indexOf("bold") + 1);
  key("/");
  expect(text()).toContain("/* size:12pt\n    /* style:italic */\n    weight:bold */");
  key("/");
  expect(text()).toBe(original);
  select(original.indexOf("font") + 2);
  key("/");
  expect(text()).toContain("/* " + body + " */");
  key("/");
  expect(text()).toBe(original);
  select(original.indexOf("underline"));
  key("/");
  expect(text()).toContain("  underline:true\n");
});

test("Ctrl+/ normalizes multiple cursors without duplicating an enclosing group", () => {
  const source = "<!-- k font(size:11pt weight:bold) color:red -->";
  const { view, key, text } = editor(source);
  view.dispatch({ selection: EditorSelection.create(["font", "size", "color"].map(token =>
    EditorSelection.cursor(source.indexOf(token) + 1))) });
  key("/");
  expect(text()).toBe("<!-- k /* font(size:11pt weight:bold) color:red */ -->");
  key("/");
  expect(text()).toBe(source);
  expect(view.state.selection.ranges).toHaveLength(3);
});

test("pairs and overtypes only generated characters, deletes pairs, and avoids IME and strings", () => {
  const source = '<!-- k page_header_left: font -->';
  const { select, input, text, key, view } = editor(source);
  select(source.indexOf(" font"));
  expect(input('"', true)).toBe(true);
  expect(text()).toBe(source);
  expect(input('"')).toBe(false);
  expect(text()).toContain('left:"" font');
  input("(");
  expect(text()).toContain('left:"(" font');
  input('"');
  expect(text()).toContain('left:"(" font');
  expect(view.state.selection.main.head).toBe(text().indexOf(" font"));
  select(text().indexOf("font") + 4);
  input("(");
  expect(text()).toContain("font()");
  key("Backspace");
  expect(text()).toContain("font -->");
  input("'");
  expect(text()).toContain("font''");
  key("Backspace");
  expect(text()).toContain("font -->");
});

test("Enter aligns a generated close and highlights matching group and scope delimiters", () => {
  const source = "<!-- kmark {\n  page\n  /* color:red */\n  font(size:12pt)\n-->\n本文\n<!-- k } -->";
  const { host, view, select, key, input, text } = editor(source);
  select(source.indexOf("page") + 4);
  input("(");
  expect(host.querySelectorAll(".cm-kmark-match")).toHaveLength(2);
  expect(host.querySelector(".cm-kmark-key")?.textContent).toBe("size");
  expect(host.querySelector(".cm-kmark-number")?.textContent).toBe("12");
  expect(host.querySelector(".cm-kmark-unit")?.textContent).toBe("pt");
  expect(host.querySelector(".cm-kmark-comment")?.textContent).toBe("/* color:red */");
  key("Enter");
  expect(text()).toContain("  page(\n    \n  )");
  expect(view.state.selection.main.head).toBe(text().indexOf("    \n") + 4);
  select(text().indexOf("{") + 1);
  expect([...host.querySelectorAll(".cm-kmark-match")].map(e => e.textContent)).toEqual(["{", "}"]);
});

test("input ignores code, math, and ordinary text; the Markdown comment shortcut still works", () => {
  const source = "~~~md\n<!-- k font -->\n~~~\n$<!-- k font -->$\nordinary";
  const { select, key, input, text, host } = editor(source);
  for (const offset of [source.indexOf("font") + 4, source.lastIndexOf("font") + 4, source.length]) {
    select(offset);
    expect(input("(")).toBe(true);
  }
  expect(host.querySelector(".cm-kmark-key")).toBeNull();
  select(source.indexOf("font"));
  key("/");
  expect(text()).toBe(source);
  select(source.lastIndexOf("font"));
  key("/");
  expect(text()).toBe(source);
  select(source.length);
  key("/");
  expect(text()).toContain("<!-- ordinary -->");
  key("/");
  expect(text()).toBe(source);
});

test("mobile helper shares paired input and explicit completion with the editor", async () => {
  const source = "<!-- k font -->";
  const { select, text, host } = editor(source, true);
  const helper = document.querySelector(".mobile-input-helper-bar")!;
  const tap = (text: string) => {
    const button = [...helper.querySelectorAll("button")].find(button => button.textContent === text)!;
    button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    button.click();
  };
  select(source.indexOf("font") + 4);
  tap("(");
  expect(text()).toBe("<!-- k font() -->");
  tap("補完");
  await vi.waitFor(() => expect(host.querySelector(".cm-tooltip-autocomplete")).not.toBeNull());
  tap(")");
  expect(text()).toBe("<!-- k font() -->");
});

test("real keyboard events at the integrated editor keep kMark priority and one undo", async () => {
  const source = "<!-- k page -->\nbody";
  const { view, select, text } = editor(source, true);
  const open = source.indexOf("page") + 4;
  select(open);
  await userEvent.keyboard("(");
  expect(text()).toBe("<!-- k page() -->\nbody");
  await userEvent.keyboard("{Enter}");
  expect(text()).toBe("<!-- k page(\n  \n) -->\nbody");
  await userEvent.keyboard("size:A4");
  const original = text();
  select(text().indexOf("A4") + 1);
  await userEvent.keyboard("{Control>}/{/Control}");
  expect(text()).toContain("  /* size:A4 */\n");
  await userEvent.keyboard("{Control>}z{/Control}");
  expect(text()).toBe(original);
  select(text().indexOf(") -->"));
  await userEvent.keyboard(")");
  expect(text()).toBe(original);
  expect(view.state.selection.main.head).toBe(original.indexOf(") -->") + 1);
});

test("multi-cursor pairing and IME keydown do not corrupt neighboring entries", () => {
  const source = "<!-- k font page color:red -->";
  const { view, text, input, key } = editor(source);
  view.dispatch({ selection: EditorSelection.create(["font", "page"].map(token =>
    EditorSelection.cursor(source.indexOf(token) + token.length))) });
  input("(");
  const paired = "<!-- k font() page() color:red -->";
  expect(text()).toBe(paired);
  key("Enter", { isComposing: true });
  key("Backspace", { isComposing: true });
  key("/", { isComposing: true });
  expect(text()).toBe(paired);
  input(")");
  expect(text()).toBe(paired);
  expect(view.state.selection.ranges.map(r => paired[r.head - 1])).toEqual([")", ")"]);
});

test("quoted and bare URLs are toggled as complete values", () => {
  const source = '<!-- k page_header_left:"https://example/* a b" video_poster:https://example/b.png -->';
  const { text, select, key } = editor(source);
  select(source.indexOf("//") + 1, source.lastIndexOf("//") + 1);
  key("/");
  expect(text()).toBe('<!-- k /* page_header_left:"https://example/* a b" video_poster:https://example/b.png */ -->');
  key("/");
  expect(text()).toBe(source);
});

test("Ctrl+/ and the renderer agree on exactly which settings are disabled", async () => {
  const source = "<!-- kmark\n  font(size:18pt weight:bold)\n  color:#224455\n-->\n文書";
  const { select, text, key } = editor(source);
  const render = async () => {
    const preview = await renderMarkdownPreviewWithWasm(text());
    if (preview.mode !== "standard") throw new Error("Expected standard preview");
    return preview.html;
  };
  const before = await render();
  expect(before).toContain("18pt");
  expect(before).toContain("font-weight:bold");
  select(source.indexOf("weight") + 2);
  key("/");
  const after = await render();
  expect(after).not.toContain("font-weight:bold");
  expect(after).toContain("18pt");
  expect(after).toContain("#224455");
  key("/");
  expect(await render()).toBe(before);
});
