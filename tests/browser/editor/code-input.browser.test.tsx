import {
  acceptCompletion, closeCompletion, currentCompletions, hasNextSnippetField, setSelectedCompletion,
} from "@codemirror/autocomplete";
import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../../src/App.css";
import { DesktopMarkdownInput } from "../../../src/ui/components/DesktopMarkdownInput";
import { ShortcutProvider } from "../../../src/ui/shortcuts";
import { getCodePreferences, setCodePreferences } from "../../../src/features/code/preferences";
import { findCodeLanguage } from "../../../src/features/code/registry";

let cleanup = () => {};
afterEach(() => cleanup());

function mount(source: string, completionAcceptKey?: "tab" | "enter") {
  const host = document.createElement("div");
  host.style.cssText = "height:420px;width:980px";
  document.body.append(host);
  const root = createRoot(host);
  cleanup = () => { flushSync(() => root.unmount()); host.remove(); };
  flushSync(() => root.render(<ShortcutProvider>
    <DesktopMarkdownInput document={{ key: "code", content: source.replace("¦", "") }}
      appThemeId="vscode-dark" editFontId="Consolas" onTransaction={() => {}}
      lineWrappingEnabled showLineNumbers multiCursorModifier="alt" completionAcceptKey={completionAcceptKey} />
  </ShortcutProvider>));
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  view.focus();
  view.dispatch({ selection: { anchor: source.indexOf("¦") } });
  const text = () => view.state.doc.toString();
  const labels = () => currentCompletions(view.state).map(option => option.label);
  const waitFor = (label: string) => vi.waitFor(() => expect(labels()).toContain(label), { timeout: 4000 });
  const accept = async (label: string) => {
    await waitFor(label);
    view.dispatch({ effects: setSelectedCompletion(labels().indexOf(label)) });
    expect(acceptCompletion(view)).toBe(true);
  };
  return { view, text, labels, waitFor, accept };
}

test("typing an opening fence and a language alias accepts the filtered suggestion with Enter", async () => {
  const { labels, text, waitFor } = mount("¦");
  await userEvent.keyboard("```");
  await waitFor("python");
  await userEvent.keyboard("js");
  await vi.waitFor(() => {
    expect(labels()).not.toContain("python");
    expect(labels()[0]).toBe("javascript");
  });
  await userEvent.keyboard("{Enter}");
  expect(text()).toBe("```javascript");
});

test("typing narrows the visible language list through valid ids and aliases", async () => {
  const { labels, waitFor } = mount("~~~¦");
  await userEvent.keyboard("{Control>} {/Control}");
  await waitFor("python");
  await userEvent.keyboard("c");
  await vi.waitFor(() => {
    expect(labels()).not.toContain("python");
    expect(labels()).toContain("cpp");
  });
  await userEvent.keyboard("{Backspace}p");
  await waitFor("php");
  await userEvent.keyboard("y");
  await vi.waitFor(() => {
    expect(labels()).not.toContain("php");
    expect(labels()).toContain("python");
  });
  await userEvent.keyboard("th");
  await waitFor("python");
  await userEvent.keyboard("x");
  await vi.waitFor(() => expect(labels()).toEqual([]));
  await userEvent.keyboard("{Backspace}");
  await waitFor("python");
});

test.each(["enter", "tab"] as const)("a code fence snippet accepts the language with %s before advancing", async key => {
  const { view, text, accept, waitFor } = mount("¦", key);
  await userEvent.keyboard("{Control>} {/Control}");
  await accept("code fence");
  await userEvent.keyboard("ts");
  await waitFor("typescript");
  await userEvent.keyboard(key === "enter" ? "{Enter}" : "{Tab}");
  expect(text()).toBe("```typescript\n\n```");
  await userEvent.keyboard("{Tab}");
  expect(view.state.selection.main.head).toBe(text().indexOf("\n") + 1);
});

test("the generic fence snippet has real tab stops for language and body", async () => {
  const { view, text, accept } = mount("¦");
  await userEvent.keyboard("{Control>} {/Control}");
  await accept("code fence");
  expect(text()).toBe("```\n\n```");
  expect(hasNextSnippetField(view.state)).toBe(true);
  await userEvent.keyboard("rust");
  closeCompletion(view);
  await userEvent.keyboard("{Tab}");
  expect(view.state.selection.main.head).toBe(text().indexOf("\n") + 1);
});

test.each(["```js", "~~~~python", "> ```rust"])("Enter pairs an unfinished fence %s exactly once", async opening => {
  const { text, view } = mount(opening + "¦");
  await userEvent.keyboard("{Enter}");
  const prefix = opening.startsWith("> ") ? "> " : "";
  expect(text()).toBe(opening + "\n" + prefix + "\n" + prefix + opening.match(/[~`]+/u)![0]);
  expect(view.state.selection.main.head).toBe(opening.length + 1 + prefix.length);
  await userEvent.keyboard("{Control>}z{/Control}");
  expect(text()).toBe(opening);
});

test("language suggestions replace the whole label and preserve metadata", async () => {
  const { text, accept } = mount("```typ¦escrpt title=x\ncontent\n```");
  await userEvent.keyboard("{Control>} {/Control}");
  await accept("typescript");
  expect(text()).toBe("```typescript title=x\ncontent\n```");
});

test("JS suggestions and identifiers are local to the current fence and undoable", async () => {
  const { text, labels, accept } = mount("```js\nlet elsewhere = 1\n```\n```ts\nconst exampleValue = 2\nexa¦m\n```");
  await userEvent.keyboard("{Control>} {/Control}");
  await accept("exampleValue");
  expect(text()).toContain("\nexampleValue\n");
  await userEvent.keyboard("{Control>}z{/Control}");
  expect(text()).toContain("\nexam\n");
  expect(labels()).not.toContain("elsewhere");
});

test("table-shaped examples inside code retain literal pipes, Enter and Tab", async () => {
  const { text } = mount("```js\n| a¦ | b |\n| --- | --- |\n| c | d |\n```");
  await userEvent.keyboard("{Tab}");
  expect(text()).toMatch(/\| a + \| b \|/u);
  await userEvent.keyboard("{Enter}");
  expect(text()).toMatch(/\| a +\n +\| b \|/u);
});

test("comment command in code respects the language and enclosing quote", async () => {
  const { text } = mount("> ```python\n> pri¦nt(1)\n> ```");
  await userEvent.keyboard("{Control>}/{/Control}");
  expect(text()).toContain("> # print(1)");
  await userEvent.keyboard("{Control>}/{/Control}");
  expect(text()).toContain("> print(1)");
});

test("auto indentation follows Python nesting and avoids Markdown list continuation", async () => {
  const { text } = mount("```python\nif ready:¦\n```");
  await userEvent.keyboard("{Enter}");
  expect(text()).toBe("```python\nif ready:\n    \n```");
});

test("caret loads language data for editing even when suggestions are disabled", async () => {
  const initial = getCodePreferences();
  try {
    setCodePreferences({ ...initial, autoComplete: false });
    const { text, labels } = mount("~~~rust\nfn main() {¦}\n~~~");
    await vi.waitFor(() => expect(findCodeLanguage("rust")?.cm?.support).toBeDefined());
    await userEvent.keyboard("{Enter}");
    expect(text()).toBe("~~~rust\nfn main() {\n    \n}\n~~~");
    expect(labels()).toEqual([]);
  } finally {
    setCodePreferences(initial);
  }
});

test("typing a tag closes HTML elements and leaves void elements alone", async () => {
  const { text } = mount("```html\n<div¦\n```");
  await userEvent.keyboard(">");
  expect(text()).toContain("<div></div>");
  await userEvent.keyboard("<br>");
  expect(text()).toContain("<div><br></div>");
});

test("automatic input and indentation settings apply live without replacing the editor", async () => {
  const { text } = mount("~~~py\nif ready:¦\n~~~");
  const initial = getCodePreferences();
  try {
    setCodePreferences({ ...initial, closeBrackets: false, autoIndent: false });
    await userEvent.keyboard("{Enter}(");
    expect(text()).toContain("if ready:\n(\n");
    await userEvent.keyboard("{Backspace}{Backspace}");
    setCodePreferences({ ...initial, indents: { python: { useTabs: false, width: 3 } } });
    await userEvent.keyboard("{Enter}(");
    expect(text()).toContain("if ready:\n   ()\n");
  } finally {
    setCodePreferences(initial);
  }
});

test("deleting an unmatched suffix restarts code suggestions and Enter replaces the entire token", async () => {
  const { waitFor, text } = mount("~~~js\nfunxx¦tion\n~~~");
  await userEvent.keyboard("{Backspace}{Backspace}");
  await waitFor("function");
  await userEvent.keyboard("{Enter}");
  expect(text()).toContain("function name(");
  expect(text()).not.toContain("}tion");
});

test("an existing closer is never doubled and list prefixes stay outside the fence", async () => {
  const { text } = mount("- ~~~js¦\n  ~~~");
  await userEvent.keyboard("{Enter}");
  expect(text()).toBe("- ~~~js\n  \n  ~~~");
});
