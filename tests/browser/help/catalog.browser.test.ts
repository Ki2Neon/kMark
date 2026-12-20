import { expect, test } from "vitest";
import { renderHelpContent } from "../../../src/adapters/browser/browserHelpContent";
import { getCodePreferences, setCodePreferences } from "../../../src/features/code/preferences";
import { importGrammar } from "../../../src/features/code/settings";
import { exampleId, exampleText, HELP_TOPICS } from "../../../src/features/help/catalog";
import { KMARK_PARAM_GROUPS, KMARK_PARAM_SPECS } from "../../../src/features/kmark-completion/schema/kmarkParamSpecs";
import { childTopics, topicFor } from "../../../src/ui/screens/helpNavigation";

const languages = ["ja", "en", "zh", "ko", "vi"] as const;

test("all chapters, settings, groups and related topics are reachable under unique IDs", () => {
  const roots = childTopics("").map(topic => topic.id);
  expect.soft(roots).toEqual(expect.arrayContaining([
    "start", "writing", "formatting", "media", "paper", "integration", "recipes",
    "troubleshooting", "shortcuts", "reference",
  ]));
  expect(roots[0]).toBe("start");
  for (const group of KMARK_PARAM_GROUPS) expect(topicFor("group." + group), group).toBeDefined();
  for (const spec of KMARK_PARAM_SPECS) expect(topicFor("param." + spec.name), spec.name).toBeDefined();
  const ids = new Set(HELP_TOPICS.map(t => t.id));
  expect(ids.size).toBe(HELP_TOPICS.length);
  for (const topic of HELP_TOPICS) {
    expect(topic.id).toMatch(/^[\w.-]+$/u);
    expect(topicFor(topic.id)).toBe(topic);
    const visited = new Set([topic.id]);
    let node = topic;
    while (node.parent) {
      expect(visited.has(node.parent), topic.id).toBe(false);
      const parent = topicFor(node.parent);
      expect(parent, node.parent + " from " + topic.id).toBeDefined();
      expect(childTopics(node.parent).includes(node), topic.id).toBe(true);
      visited.add(node.parent);
      node = parent!;
    }
    expect(roots).toContain(node.id);
    if (/^(?:param|group)\./u.test(topic.id)) expect(node.id).toBe("reference");
    for (const related of topic.related ?? []) {
      expect.soft(topicFor(related), topic.id + " → " + related).toBeDefined();
    }
  }
});

function checkText(value: string | undefined | null, key: string) {
  expect(value?.trim(), key).toBeTruthy();
  expect(value, key).not.toMatch(/\b(?:undefined(?! styles\b)|NaN|null)\b|\[object Object\]|\$\{[^}]+\}/u);
}

test.each(languages)("all %s topics render translated text, valid Markdown links and results", async language => {
  const template = document.createElement("template");
  for (const topic of HELP_TOPICS) {
    checkText(topic.title[language], topic.id + " title");
    const body = topic.body[language];
    checkText(body, topic.id + " body");
    template.innerHTML = await renderHelpContent(body);
    checkText(template.content.textContent, topic.id + " rendered body");
    const targets = Array.from(template.content.querySelectorAll('a[href^="#"]'),
      link => link.getAttribute("href")!.slice(1));
    for (const match of body.matchAll(/\]\(#([\w.-]+)\)/gu)) {
      expect(targets, topic.id + " → " + match[1]).toContain(match[1]);
    }
    for (const target of targets) {
      expect.soft(topicFor(target), topic.id + " → " + target).toBeDefined();
    }
    for (const [i, example] of (topic.examples ?? []).entries()) {
      checkText(example.result[language], exampleId(topic.id, i) + " result");
    }
  }
});

test("every example ID resolves to its original source and demonstrations can be rendered", async () => {
  const ids = new Set<string>();
  const template = document.createElement("template");
  for (const topic of HELP_TOPICS) {
    for (const [i, example] of (topic.examples ?? []).entries()) {
      const id = exampleId(topic.id, i);
      expect(ids.has(id), id).toBe(false);
      ids.add(id);
      expect(example.code.trim(), id).toBeTruthy();
      expect(exampleText(id), id).toBe(example.code);
      if (example.render !== false) {
        template.innerHTML = await renderHelpContent(example.code);
        checkText(template.content.textContent, id + " demonstration");
      }
    }
  }
  expect(ids.size).toBeGreaterThan(0);
  for (const id of ["start", "start:01", "start:0:1", "start:-1", "start:99999", "unknown:0"]) {
    expect(exampleText(id)).toBeUndefined();
  }
});

test("code demonstrations show the built-in syntax and switch from plain text after grammar import", async () => {
  const template = document.createElement("template");
  template.innerHTML = await renderHelpContent(exampleText("writing.code:0")!);
  expect(template.content.querySelector(".kmark-code-keyword")?.textContent).toBe("function");

  const previous = getCodePreferences();
  const grammar = new File([exampleText("writing.code.languages:0")!], "demo.tmLanguage.json");
  const code = exampleText("writing.code.languages:1")!;
  try {
    setCodePreferences({ ...previous, grammars: [] });
    template.innerHTML = await renderHelpContent(code);
    expect(template.content.querySelector("pre > code")?.textContent).toBe("READY\nWAIT\n");
    expect(template.content.querySelector("pre > code span")).toBeNull();
    await importGrammar(grammar);
    template.innerHTML = await renderHelpContent(code);
    expect(Array.from(template.content.querySelectorAll(".kmark-code-keyword"), el => el.textContent)).toEqual(["READY", "WAIT"]);
  } finally {
    setCodePreferences(previous);
  }
});

test("the underline example demonstrates the default syntax and plain tags in the offline viewer", async () => {
  const template = document.createElement("template");
  template.innerHTML = await renderHelpContent(exampleText("formatting.underline:0")!);
  const example = template.content;
  expect(Array.from(example.querySelectorAll("u"), node => node.textContent)).toEqual(["A", "C"]);
  expect(example.querySelector("strong")?.textContent).toBe("B");
  expect(example.querySelector("em")?.textContent).toBe("D");
  expect(example.textContent).toContain("snake_case_word");
});

test("ratio examples keep column widths and both grid directions in the offline viewer", async () => {
  const preview = async (id: string) => {
    const template = document.createElement("template");
    template.innerHTML = await renderHelpContent(exampleText(id)!);
    return template.content;
  };
  const table = await preview("formatting.ratio:0");
  const columns = table.querySelectorAll("colgroup col");
  expect(columns).toHaveLength(3);
  expect(columns[0].getAttribute("style")).toContain("80px");
  for (const [id, property] of [
    ["formatting.ratio:1", "grid-template-columns"],
    ["formatting.ratio:2", "grid-template-rows"],
    ["param.ratio:0", "grid-template-columns"],
  ] as const) {
    const result = await preview(id);
    const layout = result.querySelector<HTMLElement>(".kmark-scope");
    expect(layout?.style.getPropertyValue(property), id).toMatch(/1fr.*2fr/u);
    expect(result.querySelectorAll(".kmark-ratio-slot"), id).toHaveLength(2);
  }
});
