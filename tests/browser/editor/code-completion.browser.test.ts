import { CompletionContext } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { afterEach, expect, test } from "vitest";
import { completeCode } from "../../../src/features/code/completion";
import { codeContext } from "../../../src/features/code/regions";
import { getCodePreferences, setCodePreferences } from "../../../src/features/code/preferences";
import { hasCodeSnippets } from "../../../src/features/code/support";
import { findCodeLanguage } from "../../../src/features/code/registry";

const initial = getCodePreferences();
afterEach(() => {
  if (getCodePreferences() !== initial) setCodePreferences(initial);
});

async function options(source: string, explicit = true) {
  const pos = source.indexOf("¦");
  const state = EditorState.create({ doc: source.replace("¦", "") });
  const context = new CompletionContext(state, pos, explicit);
  const region = codeContext(state, pos)!;
  const result = await completeCode(context, region, explicit);
  if (!result) return [];
  const labels = result.options.map(option => option.label);
  expect(new Set(labels).size, "unique candidates").toBe(labels.length);
  return labels;
}

test.each([
  ["js", "con", "const"], ["ts", "int", "interface"], ["tsx", "int", "interface"],
  ["c", "pri", "printf"], ["c++", "std", "std"], ["rs", "fn", "fn"],
  ["python", "pri", "print"], ["java", "pub", "public"], ["cs", "usi", "using"],
  ["html", "<di", "div"], ["css", "backgr", "background-color"], ["SQL", "sel", "SELECT"],
  ["bash", "ech", "echo"], ["json", "tru", "true"], ["mermaid", "flo", "flowchart"],
  ["puml", "@sta", "@startuml"], ["graphviz", "dig", "digraph"],
])("local snippets and keywords for %s", async (language, prefix, label) => {
  expect(hasCodeSnippets(findCodeLanguage(language)!.id)).toBe(true);
  expect(await options("~~~" + language + "\n" + prefix + "¦\n~~~")).toContain(label);
});

test("CodeMirror language-specific provider data supplements local vocabulary", async () => {
  // HTML attribute names are supplied by the bundled language package.
  expect(await options("~~~html\n<input disab¦>\n~~~")).toContain("disabled");
  expect(await options("~~~js\nconsole.lo¦\n~~~")).toContain("log");
});

test("fence language suggestions understand aliases and stop at trailing metadata", async () => {
  expect(await options("~~~py¦")).toContain("python");
  expect(await options("~~~c#¦")).toContain("csharp");
  expect(await options("~~~rust meta¦")).toEqual([]);
  expect(await options("~~~python\nprint(1)\n~~~¦")).toEqual([]);
});

test("plain blocks only complete local names, TextMate comments suppress them", async () => {
  for (const language of ["", "text", "unknown-km", "zig"]) {
    const code = "~~~" + language + "\nconst example = 1;\nex¦\n~~~";
    expect(await options(code, false)).toEqual(["example"]);
  }
  expect(await options("~~~zig\nconst example = 1;\n// ex¦\n~~~")).toEqual([]);
});

test("comments, strings, unrelated keywords and other blocks stay out of suggestions", async () => {
  for (const source of ["~~~js\n// pri¦\n~~~", "~~~python\n'pri¦'\n~~~", "~~~\npri¦\n~~~",
    "~~~unknown\npri¦\n~~~", "~~~mermaid\n%% flo¦\n~~~", "~~~js\n<!-- kmark col¦ -->\n~~~"]) {
    expect(await options(source), source).toEqual([]);
  }
  const labels = await options("~~~js\nconst external = 1\n~~~\n~~~js\nconst example = 2\nex¦\n~~~");
  expect(labels).toContain("example");
  expect(labels).not.toContain("external");
  expect(labels).not.toContain("code fence");
});

test("turning off automatic suggestions preserves manual Ctrl+Space", async () => {
  setCodePreferences({ ...initial, autoComplete: false });
  expect(await options("~~~js\ncon¦\n~~~", false)).toEqual([]);
  expect(await options("~~~js\ncon¦\n~~~")).toContain("const");
  expect(await options("~~~py¦", false)).toEqual([]);
  expect(await options("~~~py¦")).toContain("python");
});
