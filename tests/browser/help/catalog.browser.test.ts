import { expect, test } from "vitest";
import { renderHelpContent } from "../../../src/adapters/browser/browserHelpContent";
import { exampleId, exampleText, HELP_TOPICS } from "../../../src/features/help/catalog";
import { KMARK_PARAM_GROUPS, KMARK_PARAM_SPECS } from "../../../src/features/kmark-completion/schema/kmarkParamSpecs";
import { childTopics, topicFor } from "../../../src/ui/screens/helpNavigation";

const languages = ["ja", "en", "zh", "ko"] as const;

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
