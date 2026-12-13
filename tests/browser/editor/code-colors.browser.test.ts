import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { markdown } from "@codemirror/lang-markdown";
import { expect, test, vi } from "vitest";
import "../../../src/App.css";
import { codeHighlightExtension } from "../../../src/features/code/editorHighlight";
import { codeTokens, highlightCodeHtml } from "../../../src/features/code/highlight";
import { codeLanguages, findCodeLanguage } from "../../../src/features/code/registry";
import type { TokenRequest, TokenResponse } from "../../../src/features/code/tokens";
import { getCodePreferences, parseCustomGrammar, setCodePreferences } from "../../../src/features/code/preferences";
import { loadGrammar } from "virtual:kmark-grammars";
import { mathGrammars } from "../../../src/features/code/mathGrammars";
import { embeddedCpp } from "../../../src/features/code/embeddedCpp";

test("the approved grammars are also used through aliases and embedded dependencies", async () => {
  for (const id of ["elm", "nim", "ts-tags"]) {
    const dependencies = await loadGrammar(id, mathGrammars);
    expect(dependencies.filter(g => g.name === "glsl")).toEqual([mathGrammars.glsl]);
  }
  for (const id of ["erb", "julia", "just", "rst", "ruby", "twig", "typst"]) {
    const deps = await loadGrammar(id, { ...mathGrammars, cpp: embeddedCpp });
    expect(deps.filter(g => g.name === "cpp")).toEqual([embeddedCpp]);
    expect(deps.some(g => g.name === "cpp-macro")).toBe(false);
  }
  for (const [id, source, keyword] of [
    ["nginx", "# local\nserver { listen 80; }", "server"],
    ["tcl", "# local\nset x 42\nputs $x", "set"],
  ]) {
    const tokens = await codeTokens(id, source);
    expect(tokens.some(([a, b, kind]) => kind === "keyword" && source.slice(a, b) === keyword)).toBe(true);
    expect(tokens[0][2]).toBe("comment");
  }
});

test("every pinned grammar loads offline and every alias resolves to one language", async () => {
  const catalogue = codeLanguages();
  const failures: string[] = [];
  const worker = new Worker(new URL("../../../src/features/code/highlightWorker.ts", import.meta.url), { type: "module" });
  try {
    const source = '# Note\n// comment\nconst value = "Hello";\nif (true) { return 123; }\nname: "a"\nSELECT a FROM b;\n<div id="x">value</div>\n';
    for (const language of catalogue) {
      const { id, aliases, cm, engine } = language;
      for (const name of [id, ...aliases]) expect(findCodeLanguage(name.toUpperCase())?.id, name).toBe(id);
      // A Shiki renderer may still use a separate CodeMirror parser for input.
      if (cm) expect((await cm.load()).language.parser, cm.name).toBeDefined();
      if (id === "kmark") continue;
      const response = await new Promise<TokenResponse>((resolve, reject) => {
        worker.onmessage = e => resolve(e.data);
        worker.onerror = e => reject(new Error(id + " worker failure: " + e.message));
        worker.postMessage({ language: id, source, cmName: engine === "codemirror" ? cm?.name : undefined } satisfies TokenRequest);
      });
      if (response.failed || response.tokens.some(([a, b]) => a < 0 || b < a || b > source.length)) failures.push(id);
    }
    expect(failures).toEqual([]);
    expect(catalogue).toHaveLength(308);
    expect(catalogue.flatMap(({id, aliases}) => [id, ...aliases])).toHaveLength(600);
    expect(catalogue.filter(entry => entry.engine === "shiki")).toHaveLength(232);
    for (const name of ["cpp", "nginx", "tcl"]) expect(findCodeLanguage(name)?.engine).toBe("codemirror");
    for (const name of ["ada", "ahk2", "dax", "glsl", "gnuplot", "org", "racket"]) {
      expect(findCodeLanguage(name)?.engine).toBe("builtin");
    }
    expect(catalogue.filter(entry => entry.cm).length).toBeGreaterThanOrEqual(143);
  } finally {
    worker.terminate();
  }
}, 120000);

test("aliases, special languages, unsupported input and literal markup", async () => {
  for (const name of ["", "text", "plaintext", "unknown-kmark-lang", "constructor", "__proto__"]) {
    expect(await codeTokens(name, "const one = 1")).toEqual([]);
  }
  expect(await codeTokens("javascript", "x".repeat(35000))).toEqual([]);
  expect((await codeTokens("C++", "int main() { return 0; }")).length).toBeGreaterThan(0);
  expect((await codeTokens("rs", "fn main() { }")).length).toBeGreaterThan(0);
  expect((await codeTokens("sqlite", "SELECT * FROM t;")).length).toBeGreaterThan(0);
  expect((await codeTokens("graphviz", "digraph { a -> b }"))[0][2]).toBe("keyword");
  expect((await codeTokens("plantuml", "@startuml\nAlice -> Bob\n@enduml"))[0][2]).toBe("keyword");
  expect((await codeTokens("kmark", "font(size:12pt) color:#123456")).some(t => t[2] === "number")).toBe(true);
  const html = '<pre><code class="language-TS">const n = "&lt;img src=x&gt;";\n/* a\n\nb */\n</code></pre>';
  const template = document.createElement("template");
  template.innerHTML = await highlightCodeHtml(html);
  expect(template.content.querySelector("img")).toBeNull();
  expect(template.content.querySelector("code")?.textContent).toBe('const n = "<img src=x>";\n/* a\n\nb */\n');
  expect(template.content.querySelectorAll(".kmark-code-line")).toHaveLength(4);
  expect(template.content.querySelectorAll(".kmark-code-comment")).toHaveLength(2);
});

test("nested and edited fences keep UTF-16 offsets, current language and original source", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const doc = "> ~~~~TS\n> const str = '🎨';\n> // note\n> ~~~~\n\n```xyz-km\nGO\n```";
  const view = new EditorView({ state: EditorState.create({
    doc, extensions: [markdown(), codeHighlightExtension, EditorView.theme({}, { dark: true })],
  }), parent: host });
  const initial = getCodePreferences();
  try {
    await vi.waitFor(() => {
      const keyword = host.querySelector(".kmark-code-keyword");
      expect(keyword?.textContent).toBe("const");
      expect(getComputedStyle(keyword!).color).toBe("rgb(220, 158, 235)");
      expect(host.querySelector(".kmark-code-comment")?.textContent).toBe("// note");
    }, { timeout: 10000 });
    expect(view.state.doc.toString()).toBe(doc);
    view.dispatch({ changes: { from: 6, to: 8, insert: "js" } });
    view.dispatch({ changes: { from: 6, to: 8, insert: "text" } });
    await vi.waitFor(() => expect(host.querySelector(".kmark-code-keyword")).toBeNull());
    const grammar = parseCustomGrammar(JSON.stringify({
      name: "Demo", scopeName: "source.xyz-km", patterns: [{ name: "keyword.control", match: "GO" }],
    }));
    setCodePreferences({ ...initial, grammars: [grammar] });
    await vi.waitFor(() => expect(host.querySelector(".kmark-code-keyword")?.textContent).toBe("GO"), { timeout: 8000 });
    setCodePreferences(initial);
    await vi.waitFor(() => expect(host.querySelector(".kmark-code-keyword")).toBeNull());
    expect(view.state.doc.toString()).toBe(doc.replace("TS", "text"));
  } finally {
    view.destroy();
    host.remove();
    setCodePreferences(initial);
  }
});
