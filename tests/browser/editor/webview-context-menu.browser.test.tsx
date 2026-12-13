import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import "../../../src-tauri/src/infra/webview_context_menu.js";
import { createCodeMirrorMarkdownTableEditExtension } from "../../../src/features/table-assist/adapter/codeMirrorMarkdownTableEditExtension";
import { MarkdownPreview } from "../../../src/ui/components/MarkdownPreview";

function rightClick(target: Element, x = 0, y = 0) {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: x, clientY: y });
  target.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
}

test("WebView fallback cancels the native menu after target handlers without intercepting other events", () => {
  const input = document.body.appendChild(document.createElement("input"));
  try {
    const states: boolean[] = [];
    input.addEventListener("contextmenu", event => states.push(event.defaultPrevented));
    rightClick(input);
    rightClick(document.body);
    expect(states).toEqual([false]);
    for (const type of ["copy", "paste", "click"]) {
      expect(input.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }))).toBe(true);
    }
  } finally {
    input.remove();
  }
});

test("CodeMirror still opens one application menu for text and one for a table cell", () => {
  const source = "paragraph\n\n| A | B |\n| --- | --- |\n| item | value |";
  const view = new EditorView({
    doc: source,
    parent: document.body,
    extensions: [createCodeMirrorMarkdownTableEditExtension()],
  });
  try {
    for (const word of ["paragraph", "value"]) {
      const box = view.coordsAtPos(source.indexOf(word) + 1)!;
      rightClick(view.contentDOM, box.left, (box.top + box.bottom) / 2);
      const menus = view.dom.querySelectorAll(".cm-markdownTableContextMenu");
      expect(menus).toHaveLength(1);
      const items = menus[0].querySelectorAll('[role="menuitem"]');
      if (word === "paragraph") expect(items).toHaveLength(1);
      else expect(items.length).toBeGreaterThan(1);
      view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      expect(view.dom.querySelector(".cm-markdownTableContextMenu")).toBeNull();
    }
  } finally {
    view.destroy();
  }
});

test("the preview receives the original context menu position exactly once", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const open = vi.fn();
  try {
    flushSync(() => root.render(
      <MarkdownPreview displayMode="standard" html="<p>preview</p>" onPreviewContextMenu={open} />,
    ));
    rightClick(host.querySelector("p")!, 19, 27);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0].slice(0, 2)).toEqual([19, 27]);
  } finally {
    root.unmount();
    host.remove();
  }
});
