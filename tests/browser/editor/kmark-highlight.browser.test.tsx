import { EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { APP_THEME_OPTIONS, type AppThemeId } from "../../../src/domain/theme";
import { DesktopMarkdownInput } from "../../../src/ui/components/DesktopMarkdownInput";

let dispose = () => {};
afterEach(() => dispose());

function editor(content: string) {
  const host = document.createElement("div");
  host.style.cssText = "height:600px;width:900px;background:var(--surface)";
  document.body.append(host);
  const root = createRoot(host);
  const doc = { key: "highlight", content };
  const originalTheme = document.documentElement.dataset.appTheme;
  dispose = () => {
    flushSync(() => root.unmount());
    host.remove();
    if (originalTheme) document.documentElement.dataset.appTheme = originalTheme;
    else delete document.documentElement.dataset.appTheme;
  };
  function theme(appThemeId: AppThemeId) {
    document.documentElement.dataset.appTheme = appThemeId;
    flushSync(() => root.render(
      <DesktopMarkdownInput
        document={doc} appThemeId={appThemeId} editFontId="monospace"
        lineWrappingEnabled showLineNumbers multiCursorModifier="alt"
        onTransaction={() => {}} onEditorHandleChange={() => {}}
      />,
    ));
  }
  theme("vscode-dark");
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  return { host, view, theme };
}

function luminance(rgb: string) {
  const [r, g, b] = rgb.match(/\d+/gu)!.map(value => {
    const n = Number(value) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function textColor(span: Element) {
  // An outer span can have the right color while Markdown paints the text gray.
  const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
  return getComputedStyle(walker.nextNode()!.parentElement!).color;
}

test("Markdown comment styles cannot override actual inline or block tokens across all eight themes", () => {
  const source = [
    "<!-- kmark {",
    '  page(size:A4 header:true(left:"📄" font(size:11pt color:#aabbcc)))',
    "  /* disabled:1 */ use:card",
    "-->",
    "文章 <!-- k { color:red -->本文<!-- } -->",
    "<!-- k } -->",
  ].join("\n");
  const { host, view, theme } = editor(source);
  for (const { id } of APP_THEME_OPTIONS) {
    theme(id);
    const background = luminance(getComputedStyle(host).backgroundColor);
    const colors = new Set<string>();
    for (const role of [
      "boundary", "marker", "group", "key", "separator", "comment", "identifier", "enum",
      "boolean", "string", "number", "unit", "color", "depth-0", "depth-1", "depth-2",
    ]) {
      const spans = host.querySelectorAll(".cm-kmark-" + role);
      expect(spans.length, id + " " + role).toBeGreaterThan(0);
      const color = textColor(spans[0]);
      expect(colors.has(color), id + " " + role + " overlaps " + color).toBe(false);
      colors.add(color);
      for (const span of spans) expect(textColor(span), id + " " + role).toBe(color);
      const foreground = luminance(color);
      const contrast = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
      expect(contrast, id + " " + role).toBeGreaterThanOrEqual(4.5);
    }
    expect([...host.querySelectorAll(".cm-kmark-color")].map(node => node.textContent)).toEqual(["#aabbcc", "red"]);
    expect(view.state.doc.toString()).toBe(source);
  }
});

test("literal color swatches leave the text, selection and diagnostics intact during edits", async () => {
  const source = "<!-- k color:#036 /* color:bad */ text_background:var(--ink) -->\nBody";
  const { host, view } = editor(source);
  const swatch = () => host.querySelector<HTMLElement>(".cm-kmark-swatch");
  expect(host.querySelectorAll(".cm-kmark-swatch")).toHaveLength(1);
  expect(swatch()?.getAttribute("aria-hidden")).toBe("true");
  expect(swatch()?.style.backgroundColor).toBe("rgb(0, 51, 102)");
  expect(view.contentDOM.querySelector(".cm-line")?.textContent).toBe(source.split("\n")[0]);
  const from = source.indexOf("#036");
  view.dispatch({ changes: { from, to: from + 4 } });
  expect(swatch()).toBeNull();
  view.dispatch({ changes: { from, insert: "#036" } });
  expect(swatch()?.style.backgroundColor).toBe("rgb(0, 51, 102)");
  view.dispatch({ selection: EditorSelection.range(from, from + 4) });
  expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("#036");
  view.dispatch(view.state.replaceSelection("oops"));
  expect(swatch()).toBeNull();
  await vi.waitFor(() => {
    const warnings = host.querySelectorAll(".cm-kmarkValidationWarning");
    expect(warnings).toHaveLength(1);
    expect(warnings[0].textContent).toBe("oops");
    expect(getComputedStyle(warnings[0]).textDecorationStyle).toBe("wavy");
  });
  view.dispatch({ changes: { from, to: from + 4, insert: "rgb(9, 10, 11)" } });
  expect(swatch()?.style.backgroundColor).toBe("rgb(9, 10, 11)");
  await vi.waitFor(() => expect(host.querySelector(".cm-kmarkValidationWarning")).toBeNull());
});

test("matching skips commented braces and never pairs an inline opening with the block close", () => {
  const source = "<!-- k /* } */ { page(size:A4) -->\nBody <!-- k { color:red -->here\n<!-- } -->";
  const { host, view } = editor(source);
  const pairAt = (anchor: number) => {
    view.dispatch({ selection: { anchor } });
    return [...host.querySelectorAll(".cm-kmark-match")].map(node => node.textContent);
  };
  expect(pairAt(source.indexOf("}"))).toEqual([]);
  expect(pairAt(source.indexOf("{") + 1)).toEqual(["{", "}"]);
  expect(pairAt(source.lastIndexOf("{"))).toEqual([]);
  expect(pairAt(source.indexOf(")"))).toEqual(["(", ")"]);
});

test("large document edits refresh only the latest color and delimiter pairs", async () => {
  const source = "<!-- k font(size:10pt) color:red -->\n" + "Line\n".repeat(7000);
  const { host, view } = editor(source);
  const from = source.indexOf("red");
  view.dispatch({ changes: { from, to: from + 3, insert: "blue" } });
  view.dispatch({ changes: { from, to: from + 4, insert: "gold" }, selection: { anchor: source.indexOf("(") } });
  await vi.waitFor(() => {
    expect(host.querySelector<HTMLElement>(".cm-kmark-swatch")?.style.backgroundColor).toBe("gold");
    expect(host.querySelectorAll(".cm-kmark-match")).toHaveLength(2);
  });
});
