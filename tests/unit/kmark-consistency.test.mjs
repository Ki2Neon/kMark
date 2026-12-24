import assert from "node:assert/strict";
import { test } from "vitest";
import { KMARK_PARAM_SPECS } from "../../src/features/kmark-completion/schema/kmarkParamSpecs.ts";
import { createKmarkSuggestions } from "../../src/features/kmark-completion/core/createKmarkSuggestions.ts";
import { validateKmarkDirective, validateKmarkDocument } from "../../src/features/kmark-completion/core/validateKmarkDirective.ts";
import { collectKmarkScopeDisplayLines } from "../../src/features/kmark-scope-display/core/collectKmarkScopeDisplayLines.ts";

function suggest(source) {
  const cursorOffset = source.indexOf("¦");
  assert.notEqual(cursorOffset, -1);
  return createKmarkSuggestions({ markdown: source.replace("¦", ""), cursorOffset });
}

function labels(source) {
  return suggest(source).items.map(({ label }) => label);
}

test("snippets and parameters require both a compatible placement and target", () => {
  const inline = labels("<!--k{ ¦ -->abc<!--k}-->");
  for (const wanted of ["color", "underline", "ruby", "text_background", "use"]) {
    assert.ok(inline.includes(wanted), wanted);
  }
  for (const unrelated of ["layout", "video_autoplay", "3d_view", "toc", "page_size", "table_fit", "image size", "scope row"]) {
    assert.ok(!inline.includes(unrelated), unrelated);
  }
  assert.ok(labels("<!--k pa¦ -->\nText").includes("page_size"));
  assert.ok(labels("<!--k ¦ -->\n<!--k width:200 -->\n![video](a.mp4?start=2)").includes("video_loop"));
  assert.ok(!labels("<!--k ¦ -->\n\n![video](a.mp4)").includes("video_loop"));
  assert.ok(!labels("<!--k ¦ -->\nText").includes("3d_view"));
  assert.ok(!labels("<!--k ¦ -->\nText").includes("table_fit"));
  assert.ok(!labels("<!--k ¦ -->\nText").includes("image size"));
  assert.ok(labels("<!--k ¦ -->\n~~~mermaid\ngraph TD\n~~~").includes("mermaid_background"));
  assert.ok(labels("<!--k ¦ -->\n| A |\n| - |\n| B |").includes("table_fit"));
  assert.ok(labels("<!--k ¦ -->\n# Title").includes("heading_number"));
  assert.ok(!labels("<!-- k w:32 ¦ -->\n![](a.png)").includes("width"));
  assert.ok(!labels("<!-- k ¦ -->\n<!--k w:32 -->\n![](a.png)").includes("width"));
  assert.ok(labels("<!--k{ bg¦ -->abc<!-- } -->").includes("text_background"));
  assert.ok(labels("<!--k mar¦ -->\n![](a.png)").includes("margin"));
  assert.deepEqual(labels("<!-- k page_direction:¦ -->"), ["vertical", "horizontal"]);
  assert.ok(labels("<!-- k width:¦ -->\n![](a.png)").includes("50%"));
  assert.ok(labels("<!-- k width:¦ -->\n![](a.png)").includes("page_fit"));
});

test("inline sample completion and validation use each object's own target", () => {
  const scope = labels("<!-- k { ¦ -->abc<!-- } -->");
  for (const name of ["dummy_text", "dummy_image", "dummy_movie", "dummy_3d"]) {
    assert.ok(labels("- <!-- k dummy_¦ -->").includes(name), name);
    assert.ok(!scope.includes(name), name);
  }
  assert.ok(labels("# <!-- k dummy_text:5(lang:¦) -->").includes("en"));
  assert.ok(labels("a <!-- k dummy_image:true w¦ --> b").includes("width"));
  assert.ok(labels("| <!-- k dummy_3d:true 3d_¦ --> |").includes("3d_view"));
  const movie = labels("> <!-- k dummy_movie:true ¦ -->");
  assert.ok(movie.includes("video_loop"));
  assert.ok(!movie.includes("3d_view") && !movie.includes("page_size") && !movie.includes("toc"));
  assert.deepEqual(validateKmarkDocument([
    "# <!-- k dummy_text:5(lang:ja) font_size:22px -->",
    "- <!-- k dummy_movie:true video_loop:true -->",
    "> <!-- k dummy_3d:true 3d_view:iso -->",
    "abc <!-- k dummy_image:true width:34px --> xyz",
  ].join("\n")), []);
  assert.equal(validateKmarkDocument("- <!-- k dummy_movie:true 3d_view:iso -->").length, 1);
});

test("only preceding standalone definitions participate in use completion and diagnostics", () => {
  const source = [
    "<!-- k define:real -->",
    '<!-- k page_header_left:"A B define:fake" -->',
    "<!-- k { define:label -->",
    "<!-- } -->",
    "<!-- k use:¦ -->",
    "<!-- k define:later -->",
  ].join("\n");
  assert.deepEqual(labels(source), ["real"]);
  const warnings = validateKmarkDocument("<!--k use:next -->\ntext\n<!--k define:next -->");
  assert.equal(warnings.filter(w => w.message.includes("Unknown kmark style")).length, 1);
});

test("completing a marker without a trailing space never joins it to the key", () => {
  const source = "<!--k¦-->\nText";
  const { context, items } = suggest(source);
  const item = items.find(entry => entry.label === "color");
  assert.ok(item);
  const { start, end } = context.replaceRange;
  const markdown = source.replace("¦", "");
  assert.equal(markdown.slice(0, start) + item.insertText + "red" + markdown.slice(end), "<!--k color:red-->\nText");
});

test("comments, multi-backtick code, fenced and indented examples never leak into diagnostics or rails", () => {
  const source = [
    "``x ` <!--k bad:1 -->``",
    "$x <!--k bad:1 --> y$",
    "$$",
    "<!--k bad:1 -->",
    "$$",
    "> ~~~markdown",
    "> <!--k bad:1 -->",
    "> ~~~",
    "    <!--k { bad:1 -->",
    "<!--",
    "<!-- k { bad:1 -->",
    "-->",
    "~~~md",
    "<!--k { bad:1 -->",
    "~~~",
    "<!--\nk bad:1\n-->",
  ].join("\r\n");
  assert.deepEqual(validateKmarkDocument(source), []);
  assert.deepEqual(collectKmarkScopeDisplayLines(source).scopes, []);
  assert.deepEqual(labels("``x <!--k ¦ -->``"), []);
  assert.deepEqual(labels("    <!--k ¦ -->"), []);
  assert.deepEqual(labels("<!--\n<!--k ¦ -->\n-->"), []);
});

test("inline closing markers cannot consume a surrounding block scope", () => {
  const source = "<!--k { color:red -->\ntext<!-- } -->";
  assert.equal(validateKmarkDocument(source).length, 2);
  assert.deepEqual(validateKmarkDocument(source + "\n<!-- } -->").length, 1);
  assert.equal(validateKmarkDocument("<!-- } -->").length, 1);
  assert.deepEqual(validateKmarkDocument("<!--k { color:red -->\ntext<!--k { color:blue -->x<!-- } -->\n<!-- } -->"), []);
});

test("inline scopes stay inside their paragraph, heading or table cell", () => {
  const open = "<!--k { underline:true -->";
  const close = "<!-- } -->";
  assert.equal(validateKmarkDocument(`# ${open}A\nB${close}`).length, 2);
  assert.equal(validateKmarkDocument(`| ${open}A | B${close} |\n| - | - |`).length, 2);
  assert.equal(validateKmarkDocument(`A | B\n- | -\n${open}a | b${close}`).length, 2);
  assert.deepEqual(validateKmarkDocument(`A | B\n- | -\n${open}a \\| b${close} | c`), []);
  assert.deepEqual(validateKmarkDocument(`${open}A | B\nC${close}`), []);
  assert.deepEqual(validateKmarkDocument(`\\<!--k bad:1 -->`), []);
  assert.equal(validateKmarkDocument(`\\\\<!--k bad:1 -->`).length, 1);
});

test("free values are independent from examples and warnings point to complete UTF-16 values", () => {
  const directive = (directiveText) => validateKmarkDirective({ directiveText, rangeStart: 0 });
  assert.deepEqual(directive('3d_fov:40 3d_bg:#fff mermaid_gantt_bar_height:24 mermaid_background:#000'), []);
  assert.deepEqual(directive('toc_title:"x y:z" page_number_format:"{page} / {total}" page_size:16:9'), []);
  assert.deepEqual(directive('page_header_left:"A B 3d_fov:wrong" 3d_camera_position:1, 2, 3 padding:1px 2px'), []);
  const source = 'toc_title:"📜 x y:z" video_loop:yes opacity:1.7 page_margin:20% 3d_camera_target:1, 2';
  assert.deepEqual(directive(source).map(w => source.slice(w.range.start, w.range.end)), ["yes", "1.7", "20%", "1, 2"]);
  assert.equal(directive("w:12 width:45").length, 1);
  assert.equal(directive("background:red bg:blue block_background:white").length, 2);
  assert.equal(directive('font_family:"unfinished').length, 1);
});

test("align has one meaning in definitions, layouts, paragraphs and tables", () => {
  for (const source of [
    "<!--k define:box align:right margin:auto valign:bottom -->",
    "<!--k align:center -->\r\n<!--k color:blue -->\r\n<!--k define:box -->",
    "<!--k align:left -->\n<!--k { layout:row align:center valign:center -->\nText\n<!-- } -->",
    "<!--k { layout:row margin:auto align:right valign:stretch -->\nText\n<!-- } -->",
    "<!--k margin:0 auto align:right -->\n| A |\n| - |\n| B |",
  ]) {
    assert.deepEqual(validateKmarkDocument(source), [], source);
  }
  assert.deepEqual(validateKmarkDirective({ directiveText: "align:center define:box", rangeStart: 42 }), []);
  assert.deepEqual(validateKmarkDocument("<!--k align:right -->\n<!--k define:box align:left -->")
    .map(w => w.message), ["Duplicate parameter: align"]);
  const remaining = labels("<!--k define:box align:left ¦ -->");
  assert.ok(!remaining.includes("block_align") && !remaining.includes("block_valign"));
  assert.ok(remaining.includes("layout_align") && remaining.includes("layout_valign"));
  assert.ok(!remaining.includes("align"));
  assert.equal(labels("<!--k { align¦:left -->\nText\n<!-- } -->")[0], "align");
  assert.ok(labels("<!--k ¦ -->\n![](a.png)").includes("align"));
});

test("layout and children can set the same box keys independently", () => {
  const prefix = "<!--k height:120mm padding:8mm align:right -->\n";
  const children = "<!--k { layout:row ratio:1:2 padding:2mm align:center valign:center -->\nA\n\nB\n<!-- } -->";
  assert.deepEqual(validateKmarkDocument(prefix + children), []);
  assert.ok(labels(prefix + children.replace("padding:2mm", "pad¦")).includes("padding"));
  assert.ok(labels(prefix.replace("padding:8mm", "pad¦") + children).includes("padding"));
  const duplicates = validateKmarkDocument(prefix + children.replace("padding:2mm", "padding:2mm padding:4mm"));
  assert.deepEqual(duplicates.map(w => w.message), ["Duplicate parameter: padding"]);
  assert.ok(labels("<!--k valign:¦ -->\nText").includes("stretch"));
});

test("layout presets separate box fields for both diagnostics and completions", () => {
  for (const definition of [
    "<!--k define:grid layout:row ratio:1:2 -->",
    "<!--k layout:row ratio:1:2 -->\n<!--k define:grid -->",
  ]) {
    const source = definition + "\n\n<!--k padding:8px -->\n<!--k { use:grid padding:2px -->\nA\n\nB\n<!-- } -->";
    assert.deepEqual(validateKmarkDocument(source), []);
    assert.ok(labels(source.replace("padding:2px", "pad¦")).includes("padding"));
    assert.ok(labels(source.replace("padding:8px", "pad¦")).includes("padding"));
  }
  const plain = "<!--k define:ink color:red -->\n\n<!--k padding:8px -->\n<!--k { use:ink padding:2px -->\nA\n<!-- } -->";
  assert.deepEqual(validateKmarkDocument(plain).map(w => w.message), ["Duplicate parameter: padding"]);
});

test("retired placement keys are diagnosed individually without losing block background", () => {
  for (const args of ["block_align:center block_valign:top", "block(align:center valign:top background:red)"]) {
    const warnings = validateKmarkDocument("<!--k " + args + " align:right valign:stretch -->\nText");
    assert.deepEqual(warnings.map(w => w.message), ["Unsupported parameter: block_align", "Unsupported parameter: block_valign"]);
  }
});

test("slot placement is separate from content alignment, with canonical grouped and flat names", () => {
  for (const body of [
    "layout:row layout_align:left ratio:1:2 layout_valign:center",
    "layout:row(align:left valign:center) ratio:1:2",
    "layout(align:left valign:center) ratio:1:2",
  ]) {
    const source = "<!--k { " + body + " valign:bottom align:right -->\nA\n\n<!--k layout_align:center -->\nB\n<!-- } -->";
    assert.deepEqual(validateKmarkDocument(source), []);
    assert.deepEqual(validateKmarkDocument(source.replace("valign:bottom", "layout_align:right"))
      .map(w => w.message), ["Duplicate parameter: layout_align"]);
  }
  const invalid = "<!--k { layout:col(align:top valign:stretch ratio:1:2) -->\nA\n\nB\n<!-- } -->";
  assert.deepEqual(validateKmarkDocument(invalid).map(w => invalid.slice(w.range.start, w.range.end)), ["top", "stretch", "ratio"]);
  const grouped = labels("<!--k { layout:row(¦) ratio:1:1 -->\nA\n\nB\n<!-- } -->");
  assert.ok(grouped.includes("align") && grouped.includes("valign"));
  assert.ok(!grouped.includes("ratio"));
  assert.ok(labels("<!--k layout_a¦ -->\nA").includes("layout_align"));
});

test("media accepts block alignment and rejects retired positions", () => {
  for (const target of ["![](a.png)", "![](a.mp4)"]) {
    const doc = fields => "<!--k " + fields + " -->\n" + target;
    assert.deepEqual(validateKmarkDocument(doc("align:right valign:bottom")), []);
    const options = labels(doc("¦"));
    for (const field of ["align", "valign", "margin_left", "padding_bottom"]) assert.ok(options.includes(field), field);
    for (const field of ["object_position","pos"]) {
      assert.ok(!options.includes(field));
      assert.deepEqual(validateKmarkDocument(doc(field + ":top_left")).map(w => w.message), ["Unsupported parameter: " + field]);
    }
    assert.ok(validateKmarkDocument(doc("object(position:top_right)")).length > 0);
  }
});

test("edge completions and diagnostics distinguish shorthand, side lengths, and auto", () => {
  for (const field of ["padding", "margin"]) {
    const doc = fields => "<!--k " + fields + " -->\nbody";
    for (const side of ["top", "right", "bottom", "left"]) {
      const key = field + "_" + side;
      assert.deepEqual(validateKmarkDocument(doc(field + ":1px 2px(" + side + ":4mm)")), []);
      assert.match(validateKmarkDocument(doc(key + ":1px 2px"))[0].message, /Invalid value/u);
      assert.equal(labels(doc(key + ":¦")).includes("auto"), field === "margin");
      assert.equal(validateKmarkDocument(doc(key + ":auto")).length, field === "margin" ? 0 : 1);
    }
    assert.deepEqual(validateKmarkDocument(doc(field + "(right:2mm) " + field + "_right:4px")).map(w => w.message),
      ["Duplicate parameter: " + field + "_right"]);
    assert.deepEqual(validateKmarkDocument("<!--k " + field + "_top:4px -->\n<!--k { layout:row " + field + "_top:2px -->\nA\n<!-- } -->"), []);
  }
});

test("align excludes inline runs and models, and the former spelling is unknown", () => {
  for (const source of ["<!--k { align:right -->Text<!-- } -->", "<!--k align:right -->\n![](a.obj)"]) {
    assert.deepEqual(validateKmarkDocument(source).map(w => w.message), ["Parameter not applicable here: align"]);
  }
  for (const param of ["text_align:right", "text(align:right)"]) {
    const warnings = validateKmarkDocument("<!--k " + param + " -->\nText");
    assert.equal(warnings.length, 1);
    assert.match(warnings[0].message, /Unknown parameter: text_align/u);
  }
});

test("all schema examples are complete, valid documents", () => {
  for (const spec of KMARK_PARAM_SPECS) {
    for (const example of spec.examples ?? []) {
      assert.deepEqual(validateKmarkDocument(example), [], spec.name + "\n" + example);
    }
  }
});

test("every public parameter is reachable via canonical completion in its supported placements", () => {
  const targets = {
    inline: "abc<!--k ¦ -->",
    scope: "<!--k{ ¦ -->\nText\n<!-- } -->",
    definition: "<!--k define:demo ¦ -->",
    page: "<!--k ¦ -->\nText",
    text: "<!--k ¦ -->\nText",
    heading: "<!--k ¦ -->\n# Heading",
    toc: "<!--k toc:true ¦ -->\n# Heading",
    table: "<!--k ¦ -->\n| A |\n| - |\n| B |",
    image: "<!--k ¦ -->\n![](photo.jpg)",
    model: "<!--k ¦ -->\n![](board.stl)",
    video: "<!--k ¦ -->\n![](shoot.mp4)",
    mermaid: "<!--k ¦ -->\n~~~mermaid\ngraph TD\n~~~",
    plantuml: "<!--k ¦ -->\n~~~plantuml\n@startuml\n@enduml\n~~~",
  };
  const available = new Set();
  for (const [target, source] of Object.entries(targets)) {
    const params = suggest(source).items.filter(x => x.kind === "parameter");
    const names = new Set(params.map(item => item.label));
    assert.equal(params.length, names.size, target);
    for (const item of params) {
      assert.ok(item.insertText.startsWith(item.label + ":"), item.label);
      available.add(item.label);
    }
    for (const spec of KMARK_PARAM_SPECS) {
      if (!spec.contexts.includes(target) || (target === "toc" && spec.name === "toc")) continue;
      if (!["page", "scope", "definition", "inline"].includes(target) && !spec.contexts.includes("single")) continue;
      assert.ok(names.has(spec.name), spec.name + " / " + target);
    }
  }
  assert.deepEqual([...available].sort(), KMARK_PARAM_SPECS.map(spec => spec.name).sort());
});

test("diagnostics reject misplaced fields and ignore code in multi-line spans", () => {
  const invalid = "<!--k video_loop:true -->\nText\n\n<!-- k { width:55 -->text<!-- } -->";
  assert.deepEqual(validateKmarkDocument(invalid).map(w => invalid.slice(w.range.start, w.range.end)), ["video_loop", "width"]);
  const protectedSource = "``some code\n<!--k { video_loop:yes -->\nx``\n\n<!--k no_such:1 -->";
  assert.deepEqual(validateKmarkDocument(protectedSource).map(w => protectedSource.slice(w.range.start, w.range.end)), ["no_such"]);
});
