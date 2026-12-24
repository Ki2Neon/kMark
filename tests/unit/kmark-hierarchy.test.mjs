import assert from "node:assert/strict";
import { test } from "vitest";
import { collectKmarkDirectiveOccurrences, kmarkDirectiveAt, parseKmarkParamTokens } from "../../src/domain/kmarkScopeSyntax.ts";
import { createKmarkSuggestions } from "../../src/features/kmark-completion/core/createKmarkSuggestions.ts";
import { validateKmarkDocument } from "../../src/features/kmark-completion/core/validateKmarkDirective.ts";
import { KMARK_PARAM_GROUPS, KMARK_PARAM_SPECS } from "../../src/features/kmark-completion/schema/kmarkParamSpecs.ts";
import { KMARK_SNIPPET_SPECS } from "../../src/features/kmark-completion/schema/kmarkSnippetSpecs.ts";
import { collectKmarkScopeDisplayLines } from "../../src/features/kmark-scope-display/core/collectKmarkScopeDisplayLines.ts";

function completion(source, explicit = false, extra = {}) {
  const cursorOffset = source.indexOf("¦");
  assert.notEqual(cursorOffset, -1);
  const markdown = source.replace("¦", "");
  const { context, items } = createKmarkSuggestions({ markdown, cursorOffset, explicit, ...extra });
  const { start, end } = context.replaceRange;
  return {
    labels: items.map(item => item.label),
    replace: markdown.slice(start, end),
    context,
    apply(label) {
      const item = items.find(item => item.label === label);
      assert.ok(item, label + " missing for " + source);
      return markdown.slice(0, start) + item.insertText + markdown.slice(end);
    },
  };
}

test("multiline settings parse groups, parent values, comments and color functions independently", () => {
  const source = [
    "<!-- kmark // { ignored",
    " { page(size:A4 direction:horizontal margin:15mm(top:10mm)",
    '     header:true(left:"📜 // /* title */" font(size:10pt color:#666)))',
    " // ignored:1",
    " font(size:12pt /* weight:bold */) color:rgb(0, 1, 2)",
    "-->",
    "Text",
    "<!-- k } // end -->",
  ].join("\r\n");
  const occurrences = collectKmarkDirectiveOccurrences(source);
  assert.equal(occurrences.length, 2);
  const [open] = occurrences;
  assert.equal(open.lineNumber, 1);
  assert.equal(open.endLineNumber, 6);
  assert.equal(open.directiveText, source.slice(open.rangeStart, open.commentEnd - 3));
  assert.equal(kmarkDirectiveAt(source, source.indexOf("font(")), open);
  assert.equal(kmarkDirectiveAt(source, source.indexOf("Text")), null);
  const params = parseKmarkParamTokens(open.directiveText, open.rangeStart);
  assert.deepEqual(Object.fromEntries(params.map(t => [t.name, t.value])), {
    page_size: "A4", page_direction: "horizontal", page_margin: "15mm", page_margin_top: "10mm",
    page_header: "true", page_header_left: '"📜 // /* title */"', page_header_font_size: "10pt",
    page_header_font_color: "#666", font_size: "12pt", color: "rgb(0, 1, 2)",
  });
  for (const t of params) assert.equal(source.slice(t.valueStart, t.tokenEnd), t.value);
  assert.deepEqual(validateKmarkDocument(source), []);
  const { scopes } = collectKmarkScopeDisplayLines(source);
  assert.deepEqual(scopes.map(s => [s.startLineNumber, s.endLineNumber]), [[1, 8]]);
  const multilineEnd = source.replace("} // end -->", "\n } // end\n-->");
  assert.equal(collectKmarkScopeDisplayLines(multilineEnd).scopes[0].endLineNumber, 10);
});

test("a multiline directive binds at its closing line and groups use the target and preceding definitions", () => {
  const source = "<!--k\n define:card font(size:12pt)\n-->\n<!-- k\n use:¦\n-->\nBody";
  assert.deepEqual(completion(source).labels, ["card"]);
  assert.deepEqual(validateKmarkDocument(source.replace("¦", "card")), []);
  const media = "<!-- k\n  video(¦)\n-->\n![](movie.mp4)";
  assert.ok(completion(media).labels.includes("loop"));
  assert.deepEqual(completion(media.replace("![](movie.mp4)", "text")).labels, []);
  assert.deepEqual(validateKmarkDocument("<!-- k\n font(size:12pt)\n-->\n<!--k font_size:14pt -->\nBody")
    .map(w => w.message), ["Duplicate parameter: font_size"]);
});

test("group diagnostics retain source coordinates and distinguish flattened aliases, quoted and protected content", () => {
  const source = '<!--k page(header:left(left:"📜 A B") header_font_size:10pt)\n page(header(font(size:12pt)) orientation:landscape) -->';
  const ranges = validateKmarkDocument(source).map(w => source.slice(w.range.start, w.range.end));
  assert.deepEqual(ranges, ["left", "size", "orientation"]);
  for (const body of ["page(size:A4", "page(size:A4))", "font(size:12pt) /* incomplete", "nope()", "page(direction:bad)"]) {
    assert.ok(validateKmarkDocument("<!--k " + body + " -->").length > 0, body);
  }
  for (const text of ["<!--\nk bad:1\n-->", "x<!--k\n bad:1\n-->y", "~~~md\n<!--k\n bad:1\n-->\n~~~"]) {
    assert.deepEqual(validateKmarkDocument(text), []);
    assert.equal(kmarkDirectiveAt(text, text.indexOf("bad")), null);
  }
  assert.deepEqual(completion("<!--k\n // un¦derline:true\n-->").labels, []);
  assert.deepEqual(completion("<!--k /* co¦lor:red */ -->").labels, []);
  assert.deepEqual(validateKmarkDocument('<!--k page(number_format:"{page} / {total}" size:16:9) -->'), []);
});

test("ratio completion preserves sibling tracks when re-editing a flat field", () => {
  const table = "\n| A | B | C |\n| --- | --- | --- |\n| a | b | c |";
  assert.ok(completion("<!--k rat¦ -->").labels.includes("ratio"));
  assert.ok(!completion("<!--k table(ra¦) -->" + table).labels.includes("ratio"));
  assert.ok(!completion("<!--k { layout:col(ra¦) -->").labels.includes("ratio"));
  assert.ok(!completion("<!--k { layout:col ratio:1,1 ra¦ -->").labels.includes("ratio"));
  assert.ok(!completion("<!--k ra¦ -->\nParagraph").labels.includes("ratio"));
  assert.ok(completion("<!--k { layout:co¦ -->").labels.includes("col"));
  assert.equal(completion("<!--k ratio:¦ -->" + table).apply("1:1:1"), "<!--k ratio:1:1:1 -->" + table);
  assert.equal(completion("<!--k ratio:1, /* keep */ 12p¦x, 2 -->" + table).apply("12pt"),
    "<!--k ratio:1, /* keep */ 12pt, 2 -->" + table);
  assert.equal(completion('<!--k { layout:col ratio:"1:2¦:3" -->').apply("3"),
    '<!--k { layout:col ratio:"1:3:3" -->');
  assert.equal(completion("<!--k { layout:row ratio:1: ¦ -->").apply("2"),
    "<!--k { layout:row ratio:1: 2 -->");
  assert.equal(completion("<!--k { layout:row ratio:1:¦:3 -->").apply("2"),
    "<!--k { layout:row ratio:1:2:3 -->");
});

test("editing populated keys, values and components preserves adjacent syntax", () => {
  const changeKey = completion("<!--k{ ¦underline:true -->x<!-- } -->");
  assert.equal(changeKey.replace, "underline");
  assert.equal(changeKey.apply("strike"), "<!--k{ strike:true -->x<!-- } -->");
  assert.deepEqual(completion("<!--k underline:tr¦ue -->").labels, ["true", "false"]);
  assert.deepEqual(completion("<!--k underline:tr¦ -->").labels, ["true"]);
  assert.deepEqual(completion("<!--k underline:tr¦ -->", true).labels, ["true", "false"]);
  assert.deepEqual(completion("<!--k underline:tx¦ -->").labels, ["true", "false"]);
  assert.equal(completion('<!--k underline:"true"¦ -->', true).apply("false"), '<!--k underline:"false" -->');
  const change = completion('<!--k\n page(direction:"hori¦zontal" size:A4)\n-->');
  assert.equal(change.apply("vertical"), '<!--k\n page(direction:"vertical" size:A4)\n-->');
  assert.equal(completion("<!--k padding:2mm 1¦5mm 6mm /* keep */ -->").apply("20mm"), "<!--k padding:2mm 20mm 6mm /* keep */ -->");
  assert.equal(completion("<!--k padding:1px ¦2px -->").apply("10mm"), "<!--k padding:1px 10mm -->");
  assert.equal(completion('<!--k padding:"1px 2¦px" -->').apply("10mm"), '<!--k padding:"1px 10mm" -->');
  const disabled = "<!--k padding:1px /* 3px */ 2¦px -->";
  assert.deepEqual(validateKmarkDocument(disabled.replace("¦", "")), []);
  assert.equal(completion(disabled).apply("10mm"), "<!--k padding:1px /* 3px */ 10mm -->");
  assert.equal(completion("<!--k font(family:'Noto S¦ans') -->", true, { fontFamilies: ["Yu Gothic"] }).apply("Yu Gothic"),
    "<!--k font(family:'Yu Gothic') -->");
  const poster = completion("<!--k video(poster:'p¦.png') -->\n![](a.mp4)", true, {
    pathCompletions: [{ label: "new.png", entryKind: "file", relativePath: "new.png", insertText: "new.png" }],
  });
  assert.equal(poster.apply("new.png"), "<!--k video(poster:'new.png') -->\n![](a.mp4)");
});

test("hierarchy completion uses relative keys, mixed duplicates, local labels and new key prefixes", () => {
  assert.deepEqual(completion("<!--k page(header_font_size:12pt header(font(¦))) -->").labels.sort(), ["color", "family"]);
  assert.ok(completion("<!--k page(he¦) -->").labels.includes("header()"));
  assert.ok(completion('<!--k page(header:true(left:"Title" fo¦)) -->').labels.includes("font()"));
  assert.ok(completion("<!--k page(size:A4 di¦) -->").labels.includes("direction"));
  assert.ok(completion("<!--k 文字¦ -->").labels.includes("font_size"));
  assert.ok(completion("<!--k h¦ -->\n# Heading").labels.includes("heading_number"));
  assert.ok(completion("<!--k derli¦ -->").labels.includes("underline"));
  assert.equal(completion("<!--k page(he¦ader:true(left:Title)) -->").apply("footer"), "<!--k page(footer:true(left:Title)) -->");
  assert.equal(completion("<!--k page(h¦eader(left:Title)) -->").apply("footer()"), "<!--k page(footer(left:Title)) -->");
  assert.deepEqual(completion("<!--k page(orientation:¦) -->").labels, []);
  assert.equal(completion("<!--k orientation:land¦scape -->").labels[0], "horizontal");
});

test("ratio is offered on either layout line but never inside the placement group", () => {
  const scope = body => "<!--k { " + body + " -->\nA\n\nB\n<!-- } -->";
  assert.ok(completion(scope("lay¦")).labels.includes("layout()"));
  assert.ok(!completion(scope("layout:row(ra¦)")).labels.includes("ratio"));
  assert.ok(completion(scope("layout:row ra¦")).labels.includes("ratio"));
  assert.ok(completion("<!--k ra¦ -->\n" + scope("layout:col")).labels.includes("ratio"));
  assert.ok(!completion("<!--k ratio:1:2 -->\n" + scope("layout:col ra¦")).labels.includes("ratio"));
  assert.deepEqual(validateKmarkDocument("<!--k ratio:1:2 -->\n" + scope("layout:col")), []);
});

test("all spacing groups offer six directions alongside shorthand and honor the target", () => {
  const fields = [
    "margin", "padding", "page_margin", "page_number_margin", "page_header_padding",
    "page_footer_padding", "table_cell_padding", "mermaid_gantt_bar_padding",
  ];
  for (const field of fields) {
    const target = field.startsWith("table") ? "| A |\n| - |\n| B |"
      : field.startsWith("mermaid") ? "~~~mermaid\ngantt\n~~~" : "Text";
    const group = field.split("_").reduceRight((inner, key) => key + "(" + inner + ")", "¦");
    const labels = completion("<!-- k " + group + " -->\n" + target).labels;
    assert.deepEqual(labels.sort(), ["bottom", "left", "right", "top", "x", "y"], field);
    const flat = completion("<!-- k " + field + "_¦ -->\n" + target).labels;
    for (const suffix of labels) assert.ok(flat.includes(field + "_" + suffix), field + "_" + suffix);
  }
  assert.deepEqual(completion("<!-- k padding:1mm(x:4mm ¦) -->\nText").labels.sort(),
    ["bottom", "left", "right", "top", "y"]);
  assert.deepEqual(validateKmarkDocument("<!-- k table_cell_padding_x:4px table(cell(padding:2px(left:8px))) -->\n| A |\n| - |\n| B |"), []);
});

test("all generated prefixes and leaf keys are reachable in hierarchy completion", () => {
  const reachable = new Set();
  for (const spec of KMARK_PARAM_SPECS) {
    if (spec.path.length < 2) continue;
    const groups = spec.path.slice(0, -1);
    const body = groups.join("(") + "(¦" + ")".repeat(groups.length);
    const { labels, context } = completion("<!--k { " + body + " -->\nBody\n<!-- } -->");
    if (spec.contexts.includes("scope")) {
      assert.ok(labels.includes(spec.path.at(-1)), spec.name);
      assert.equal(context.group, groups.join("_"));
      for (let i = 1; i <= groups.length; i++) reachable.add(groups.slice(0, i).join("_"));
    }
  }
  for (const group of KMARK_PARAM_GROUPS.filter(group => !reachable.has(group))) {
    assert.ok(completion("<!-- k ¦ -->\nText").labels.includes(group + "()")
      || completion("<!-- k { ¦ -->\nBody\n<!-- } -->").labels.includes(group + "()")
      || completion("<!--k toc:true ¦ -->").labels.includes(group + "()"), group);
  }
});

test("snippet default fields parse as complete documents and respect used descendants", () => {
  for (const spec of KMARK_SNIPPET_SPECS) {
    const body = spec.insertText.replace(/\$\{\d+:([^}]*)\}/gu, "$1");
    const [before, after] = body.startsWith("{") ? ["", "\nBody\n<!-- } -->"]
      : spec.contexts.includes("image") ? ["", "\n![](image.jpg)"]
        : spec.contexts.includes("heading") ? ["", "\n# Title"]
          : spec.contexts.includes("table") ? ["", "\n| A |\n| - |\n| B |"]
            : ["<!--k define:style_name -->\n", "\nBody"];
    assert.deepEqual(validateKmarkDocument(before + "<!-- k " + body + " -->" + after), [], spec.label);
  }
  assert.ok(!completion("<!--k page_header_left:Text ¦ -->").labels.includes("page header"));
});
