import assert from "node:assert/strict";
import { test } from "vitest";
import { highlightKmarkSource } from "../../src/features/kmark-completion/core/kmarkHighlight.ts";
import { validateKmarkDocument } from "../../src/features/kmark-completion/core/validateKmarkDirective.ts";
import { KMARK_PARAM_SPECS } from "../../src/features/kmark-completion/schema/kmarkParamSpecs.ts";

function tokens(source, mode) {
  const spans = highlightKmarkSource(source, mode);
  const byStart = new Map(spans.map(span => [span.from, span]));
  let end = 0;
  for (const { from, to, partner, depth } of spans) {
    assert.ok(end <= from && from < to && to <= source.length, JSON.stringify({ source, end, from, to }));
    end = to;
    if (partner === undefined) continue;
    assert.equal(byStart.get(partner)?.partner, from);
    assert.equal(byStart.get(partner)?.depth, depth);
  }
  return spans.map(span => ({ ...span, text: source.slice(span.from, span.to) }));
}

function entries(source, mode) {
  return tokens(source, mode).map(span => [span.kind, span.text]);
}

test("sample parameters and full Markdown directives share typed UTF-16 tokens", () => {
  const body = 'page(header:true(left:"🌸 // /* title */" font(size:10pt color:#666))) use:card';
  const expected = [
    ["group", "page"], ["delimiter", "("], ["group", "header"], ["separator", ":"],
    ["boolean", "true"], ["delimiter", "("], ["key", "left"], ["separator", ":"],
    ["string", '"🌸 // /* title */"'], ["group", "font"], ["delimiter", "("],
    ["key", "size"], ["separator", ":"], ["number", "10"], ["unit", "pt"],
    ["key", "color"], ["separator", ":"], ["color", "#666"],
    ["delimiter", ")"], ["delimiter", ")"], ["delimiter", ")"],
    ["key", "use"], ["separator", ":"], ["identifier", "card"],
  ];
  assert.deepEqual(entries(body), []);
  assert.deepEqual(entries(body, "kmark"), expected);
  assert.deepEqual(entries("k " + body, "kmark"), [["marker", "k"], ...expected]);
  const directive = "🌸<!-- kmark " + body + " -->";
  const wrapped = [["boundary", "<!--"], ["marker", "kmark"], ...expected, ["boundary", "-->"]];
  assert.deepEqual(entries(directive), wrapped);
  assert.deepEqual(entries(directive, "kmark"), wrapped);
  assert.deepEqual(tokens(body, "kmark").filter(t => t.kind === "delimiter").map(t => t.depth), [0, 1, 2, 2, 1, 0]);
});

test("numeric tracks, time, units, colors and quoted paths keep their original spelling", () => {
  const body = [
    "layout:col(ratio:1, 20px, 2)",
    "3d_camera_position:-1,0,1.5e-2",
    "padding:5px /* skip:1 */ 2%",
    'video_poster:"C:/a,b.png" video_poster_time:1:02.25s',
    "line_height:1.2 shadow:1px 0 #abc",
  ].join("\r\n");
  const ranges = tokens(body, "kmark");
  const parts = kind => ranges.filter(t => t.kind === kind).map(t => t.text);
  assert.deepEqual(parts("number"), ["1", "20", "2", "-1", "0", "1.5e-2", "5", "2", "1", "02.25", "1.2", "1", "0"]);
  assert.deepEqual(parts("unit"), ["px", "px", "%", "s", "px"]);
  assert.deepEqual(parts("enum"), ["col"]);
  assert.deepEqual(parts("color"), ["#abc"]);
  assert.deepEqual(parts("comment"), ["/* skip:1 */"]);
  assert.deepEqual(parts("string"), ['"C:/a,b.png"']);
  assert.equal(parts("separator").filter(v => v === ",").length, 4);
});

test("only validated fixed colors produce swatches", () => {
  const colors = ["red", "#f0a3", "rgb(1, 2, 3)", "rgba(2, 3, 4, 0.5)", "transparent"];
  for (const value of colors) {
    assert.equal(tokens("color:" + value, "kmark").find(t => t.kind === "color")?.swatch, value);
  }
  for (const value of ["var(--ink)", "currentColor", "paper", "none", "bogus", "url(data:x)", '"red;position:fixed"']) {
    assert.ok(tokens("mermaid_background:" + value, "kmark").every(t => !t.swatch));
  }
  assert.ok(tokens("color:red /* old */ blue", "kmark").every(t => !t.swatch));
  const mixed = tokens("color:rgb(1, /* old */ 2, 3)", "kmark");
  assert.equal(mixed.filter(t => t.swatch).length, 1);
  assert.equal(mixed.find(t => t.kind === "comment").text, "/* old */");
});

test("scope pairs and warnings use identical inline and block boundaries", () => {
  for (const body of [
    "Before <!-- k { color:red -->x\n\ny<!-- } -->",
    "| A | B |\n|---|---|\n| <!-- k { -->x | y<!-- } --> |",
  ]) {
    const source = "<!--k // ignored {\r\n /* } */ { -->\n" + body + "\n<!-- } -->";
    const delimiters = tokens(source).filter(t => t.kind === "delimiter");
    const warnings = validateKmarkDocument(source);
    assert.equal(delimiters.length, 4);
    assert.equal(delimiters[0].partner, delimiters[3].from);
    assert.deepEqual(delimiters.filter(t => t.partner === undefined).map(t => t.from), warnings.map(t => t.range.start));
    assert.equal(warnings.length, 2);
  }
});

test("protected Markdown, disabled settings and in-progress edits do not leak tokens", () => {
  const directive = "<!-- k color:red -->";
  for (const body of [
    "~~~md\n" + directive + "\n~~~", "`" + directive + "`", "$" + directive + "$", "\\" + directive,
    "    " + directive, "<!-- ordinary -->", "before <!-- k\n color:red --> after",
  ]) assert.deepEqual(entries(body), []);
  const source = '<!--k { page(header:true(left:"🌸 // ." font(size:12pt))) /* a /*b*/ c */ -->\nBody\n<!-- } -->';
  for (let i = 0; i <= source.length; i += 1) tokens(source.slice(0, i));
  assert.equal(tokens(source).find(t => t.kind === "comment").text, "/* a /*b*/ c */");
  for (const { name, examples } of KMARK_PARAM_SPECS) {
    for (const example of examples ?? []) tokens(name + ":" + example, "kmark");
  }
});
