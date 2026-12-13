import { expect, test } from "vitest";
import { codeTokens } from "../../../src/features/code/highlight";
import type { TokenKind } from "../../../src/features/code/tokens";

async function check(id: string, lines: string[], expected: Record<string, TokenKind>) {
  const source = lines.join("\n");
  const tokens = await codeTokens(id, source);
  for (const [text, kind] of Object.entries(expected)) {
    const from = source.indexOf(text);
    expect(from, text).toBeGreaterThanOrEqual(0);
    // A literal may include adjacent tokens of the same color.
    for (let pos = from; pos < from + text.length; ++pos) {
      const covering = tokens.find(([start, end]) => start <= pos && pos < end);
      expect(covering?.[2], id + " / " + text + " at " + pos).toBe(kind);
    }
  }
}

test("Ada distinguishes character literals, attributes and based numerals", async () => {
  await check("ada", [
    "PrOcEdUrE Demo is",
    "  Size : Natural := 16#FF_A0#; -- data",
    "  Separator : Character := ';';",
    "begin",
    "  Put_Line (\"😀 \"\"--\"\"\" & Size'Image);",
    "end Demo;",
  ], {
    PrOcEdUrE: "keyword", Demo: "function", Natural: "type", "16#FF_A0#": "number",
    "-- data": "comment", "';'": "string", '"😀 ""--"""': "string", "'Image": "type",
  });
});

test("Gnuplot differentiates comments from data columns and quoted titles", async () => {
  await check("gnuplot", [
    "set xrange [0:10]",
    "f(x) = sin(x) * 2.5e-3",
    "plot 'sample.dat' using 1:($2 + 1) with lines title \"#1\" # plot data",
  ], {
    set: "keyword", xrange: "keyword", sin: "function", "2.5e-3": "number", plot: "keyword",
    "'sample.dat'": "string", "$2": "variable", '"#1"': "string", "# plot data": "comment",
  });
});

test("Org recognizes headings, links, checkboxes, directives and opaque blocks", async () => {
  await check("org-markup", [
    "#+title: Notes",
    "** TODO 今日",
    "- [X] See [[https://example.org][docs]] and ~code~",
    "#+BEGIN_COMMENT",
    "* this is not a heading",
    "#+END_COMMENT",
    "#+begin_src python",
    "print(1)",
    "#+end_src",
  ], {
    "#+title:": "keyword", "**": "tag", TODO: "keyword", 今日: "tag", "[X]": "keyword",
    "https://example.org": "string", "~code~": "string", "* this is not a heading": "comment",
    "#+begin_src": "keyword", python: "type", "#+end_src": "keyword",
  });
});

test("Racket tracks nested block comments and literal punctuation", async () => {
  await check("racket", [
    "#lang racket",
    "#| begin #| inner |#",
    "   still hidden |#",
    "(define (square n) (* n n))",
    "(if #t (displayln \"a;b\") #x2a) ; end",
  ], {
    "#lang": "keyword", racket: "type", "still hidden": "comment", define: "keyword",
    square: "function", "#t": "keyword", '"a;b"': "string", "#x2a": "number", "; end": "comment",
  });
});

test("AutoHotkey v2 recognizes directives, hotkeys, built-ins and multiline comments", async () => {
  await check("autohotkey2", [
    "#Requires AutoHotkey v2.0",
    "^!j::MsgBox \"Hello; 世界\" ; note",
    "/*",
    "if false",
    "*/",
    "count := 0x10",
    "If A_Index > 1",
    "    SendText 'ok'",
  ], {
    "#Requires": "keyword", "^!j": "tag", "::": "operator", MsgBox: "function",
    '"Hello; 世界"': "string", "; note": "comment", "if false": "comment",
    ":=": "operator", "0x10": "number", If: "keyword", A_Index: "variable", "'ok'": "string",
  });
});
