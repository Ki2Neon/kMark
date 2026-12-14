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
  assert.ok(labels("<!--k align¦ -->\n![](a.png)").includes("block_align"));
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

test("legacy align in a definition requires an explicit choice, including preceding grouped comments", () => {
  const alternatives = ["block_align", "layout_align", "text_align"];
  for (const source of [
    "<!--k define:box align:right -->",
    "<!--k align:center -->\r\n<!--k color:blue -->\r\n<!--k define:box -->",
    "<!--k align:center -->\n<!--k define:box text_align:left -->",
  ]) {
    const warnings = validateKmarkDocument(source);
    assert.equal(warnings.length, 1);
    const [{ message, range }] = warnings;
    assert.equal(source.slice(range.start, range.end), "align");
    assert.match(message, /Ambiguous.*align.*define/u);
    for (const key of alternatives) assert.ok(message.includes(key));
  }
  const fragment = validateKmarkDirective({ directiveText: "align:center define:box", rangeStart: 42 });
  assert.deepEqual(fragment.map(w => w.range), [{ start: 42, end: 47 }]);
  assert.deepEqual(labels("<!--k align¦:right -->\n<!--k define:box -->").sort(), alternatives);
  assert.deepEqual(validateKmarkDocument("<!--k define:box text_align:center block_align:right layout_align:left -->"), []);
  assert.deepEqual(validateKmarkDocument("<!--k align:center -->\n\n<!--k define:box -->"), []);
  assert.deepEqual(validateKmarkDocument("<!--k define:box -->\n<!--k align:center -->\nBody"), []);
});

test("legacy align affects a scope's default column layout and is invalid inline", () => {
  assert.deepEqual(labels("<!--k { align¦:left -->\nText\n<!-- } -->"), ["layout_align"]);
  assert.deepEqual(validateKmarkDocument("<!--k { align:left text_align:right -->\nText\n<!-- } -->"), []);
  assert.deepEqual(validateKmarkDocument("<!--k align:left -->\n<!--k { layout_align:right -->\nText\n<!-- } -->")
    .map(w => w.message), ["Duplicate parameter: layout_align"]);
  assert.deepEqual(validateKmarkDocument("<!--k { align:right -->Text<!-- } -->")
    .map(w => w.message), ["Parameter not applicable here: align"]);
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
