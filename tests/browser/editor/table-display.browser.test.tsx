import { undoDepth, redoDepth } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { formatMarkdownTables } from "../../../src/adapters/browser/browserRustCore";
import { clearEditFontMetrics, editFontMetrics } from "../../../src/adapters/editor/editFontMetrics";
import { verifiedEditFont, editFontFamilies } from "../../../src/adapters/browser/browserEditFonts";
import { DesktopMarkdownInput } from "../../../src/ui/components/DesktopMarkdownInput";

const originalSize = document.documentElement.style.getPropertyValue("--edit-font-size");
let dispose = () => {};
afterEach(() => {
  dispose();
  document.documentElement.style.setProperty("--edit-font-size", originalSize);
  clearEditFontMetrics();
});

function mount(content: string, width = 1000) {
  const host = document.createElement("div");
  host.className = "edit-section__editor";
  host.style.cssText = "height:520px;width:" + width + "px";
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => { flushSync(() => root.unmount()); host.remove(); };
  const onTransaction = vi.fn();
  const configure = (font: string, wrap = true, tables = false, mobile = false) => {
    flushSync(() => root.render(
      <DesktopMarkdownInput document={{ key: "test", content }} appThemeId="vscode-dark"
        editFontId={font} lineWrappingEnabled={wrap} tableLineWrappingEnabled={tables}
        mobile={mobile} showMobileInputHelperBar={mobile} showLineNumbers multiCursorModifier="alt"
        onTransaction={onTransaction} />,
    ));
  };
  configure("monospace");
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  return { view, configure, onTransaction };
}

// Capture the glyph itself. The delimiter mark's box also includes its correction.
function drift(view: EditorView, rows: number, pipes: number) {
  const range = document.createRange();
  const lines = [...view.contentDOM.querySelectorAll(".cm-edit-table")];
  expect(lines).toHaveLength(rows);
  const positions = lines.map(line => {
    const marks = [...line.querySelectorAll(".cm-edit-pipe")];
    expect(marks).toHaveLength(pipes);
    return marks.map(mark => {
      expect(mark.textContent).toBe("|");
      range.selectNodeContents(mark);
      return range.getBoundingClientRect().left;
    });
  });
  return Math.max(...positions[0].map((_, col) => {
    const xs = positions.map(row => row[col]);
    return Math.max(...xs) - Math.min(...xs);
  }));
}

test("Edit font candidates exclude proportional, missing and CSS fallback families", async () => {
  const families = await editFontFamilies("monospace");
  expect(families).toContain("monospace");
  expect(families.length).toBeGreaterThan(1);
  expect(await verifiedEditFont(families[1])).toBe(families[1]);
  for (const name of ["Arial", "Meiryo", "MS PGothic", "kMark-Missing-Font-9999", "Arial, monospace", "sans-serif"]) {
    expect(await verifiedEditFont(name), name).toBeNull();
    expect(families).not.toContain(name);
  }
});

test("nonwrapping pipes stay aligned across font changes, fallback glyphs and editor sizes", async () => {
  const input = [
    "|Name|Symbol|Kana|Amount|", "|:-|:-:|-:|-|", "|abc|●■|ｶﾞﾊﾟ|123|", "|日本|👩🏽‍💻|ガ|🇯🇵|",
    "|Ωα|♥♡|é|✈️|", "|□─|☆|漢字|🖊|", "|**太字**|※|①|➜|",
  ].join("\n");
  const source = formatMarkdownTables(input, { inferNumericAlignment: false }).text;
  expect(formatMarkdownTables(source, { inferNumericAlignment: false }).text).toBe(source);
  const { view, configure, onTransaction } = mount(source);
  const candidates = await editFontFamilies("monospace");
  const alternate = candidates.includes("Consolas") ? "Consolas" : candidates[1];
  const original = view.state.doc;
  for (const [font, size] of [["monospace", 15], [alternate, 17], [alternate, 23], ["monospace", 15]] as const) {
    document.documentElement.style.setProperty("--edit-font-size", size + "px");
    configure(font);
    await vi.waitFor(() => {
      const style = getComputedStyle(view.contentDOM);
      expect(style.fontFamily).toContain(font);
      expect(style.fontSize).toBe(size + "px");
      expect(drift(view, 7, 5)).toBeLessThanOrEqual(1);
    });
    expect(view.state.doc).toBe(original);
    expect(undoDepth(view.state)).toBe(0);
    expect(redoDepth(view.state)).toBe(0);
  }
  expect(onTransaction).not.toHaveBeenCalled();
});

test("font measurements are reused until the font or size changes", () => {
  const { view } = mount("text");
  const style = getComputedStyle(view.contentDOM);
  const first = editFontMetrics(style, "ja")!;
  expect(first.space).toBeGreaterThan(0);
  expect(editFontMetrics(style, "ja")).toBe(first);
  expect(editFontMetrics(style, "en")).not.toBe(first);
  document.documentElement.style.setProperty("--edit-font-size", "28px");
  expect(editFontMetrics(style, "ja")).not.toBe(first);
  document.documentElement.style.setProperty("--edit-font-size", originalSize);
  expect(editFontMetrics(style, "ja")).toBe(first);
  clearEditFontMetrics();
  expect(editFontMetrics(style, "ja")).not.toBe(first);
});

test("tabs, newly entered clusters and late font loads stay aligned without changing the undo stack", async () => {
  const source = formatMarkdownTables([
    "|A|B|C|", "|-|:-:|-:|", "|●|x\ty|■|", "|aa|👩‍💻|x\ty|", "|字|Ω|ｶﾞ|",
  ].join("\n")).text;
  const { view, configure } = mount(source);
  configure("Consolas");
  await vi.waitFor(() => expect(drift(view, 5, 4)).toBeLessThanOrEqual(1));
  const from = source.indexOf("aa");
  const text = "🧑🏽‍🚀";
  view.dispatch({ changes: { from, to: from + 2, insert: text }, userEvent: "input.type" });
  const edited = view.state.doc.toString();
  expect(edited).toContain(text);
  const depth = undoDepth(view.state);
  configure("monospace");
  configure("Consolas");
  document.fonts.dispatchEvent(new Event("loadingdone"));
  await vi.waitFor(() => expect(drift(view, 5, 4)).toBeLessThanOrEqual(1));
  expect(view.state.doc.toString()).toBe(edited);
  expect(undoDepth(view.state)).toBe(depth);
});

test("long lines in prose and pipe tables wrap independently on PC and mobile", async () => {
  const long = "Japanese日本語".repeat(12);
  const source = long + "\n\n| key | value |\n| --- | --- |\n| a | " + long + " |\n\n~~~\n| a | b |\n| - | - |\n~~~";
  const { view, configure } = mount(source, 360);
  for (const mobile of [false, true]) {
    for (const wrap of [false, true]) {
      for (const tables of [false, true]) {
        configure("monospace", wrap, tables, mobile);
        await vi.waitFor(() => {
          const rows = view.contentDOM.querySelectorAll<HTMLElement>(".cm-edit-table");
          expect(rows).toHaveLength(3);
          const body = view.contentDOM.querySelector<HTMLElement>(".cm-line")!;
          const line = view.defaultLineHeight;
          expect(body.offsetHeight > line * 1.5, "prose").toBe(wrap);
          expect(rows[2].offsetHeight > line * 1.5, "table").toBe(tables);
          expect(view.scrollDOM.scrollWidth > view.scrollDOM.clientWidth + 10).toBe(!wrap || !tables);
        });
        expect(view.state.doc.toString()).toBe(source);
      }
    }
  }
});

test("virtualized rows keep their pipe coordinates after scrolling to a distant emoji and back", async () => {
  const body = Array.from({ length: 240 }, (_, i) => "| " + (i === 232 ? "👩‍💻👩‍💻" : i % 2 ? "■" : "abcd") + " | " + i + " |");
  const source = formatMarkdownTables(["| 記号 | key |", "| - | - |", ...body].join("\n")).text;
  const { view, configure } = mount(source);
  configure("Consolas");
  const read = () => {
    const marks = [...view.contentDOM.querySelectorAll(".cm-edit-table")].map(row => row.querySelectorAll(".cm-edit-pipe")[1]);
    expect(marks.length).toBeGreaterThan(2);
    const range = document.createRange();
    return marks.map(mark => {
      range.selectNodeContents(mark);
      return range.getBoundingClientRect().left;
    });
  };
  await vi.waitFor(() => {
    const xs = read();
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(1);
    expect(view.contentDOM.querySelector(".cm-edit-pipe[style]")).not.toBeNull();
  });
  const start = read()[0];
  for (const number of [235, 1]) {
    const at = view.state.doc.line(number).from;
    view.dispatch({ effects: EditorView.scrollIntoView(at, { y: "center" }) });
    await vi.waitFor(() => {
      expect(view.contentDOM.querySelector('[data-edit-pipe="' + at + '"]')).not.toBeNull();
      expect(Math.max(...read().map(x => Math.abs(x - start)))).toBeLessThanOrEqual(1);
    });
  }
  expect(view.state.doc.toString()).toBe(source);
});
