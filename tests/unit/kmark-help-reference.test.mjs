import assert from "node:assert/strict";
import { test } from "vitest";
import { guideTopics } from "../../src/features/help/guides.ts";
import { editorLabels } from "../../src/i18n/editor.ts";
import { referenceTopics } from "../../src/features/help/reference.ts";
import { referenceCopy } from "../../src/features/help/referenceContent.ts";
import { parameterLocale } from "../../src/features/help/parameterLocale.ts";
import { translations } from "../../src/features/help/referenceTranslations.ts";
import { KMARK_PARAM_GROUPS, KMARK_PARAM_SPECS, isValidKmarkValue } from "../../src/features/kmark-completion/schema/kmarkParamSpecs.ts";
import { validateKmarkDocument } from "../../src/features/kmark-completion/core/validateKmarkDirective.ts";

const topics = new Map(referenceTopics.map(topic => [topic.id, topic]));
const languages = ["ja", "en", "zh", "ko"];

test("proportion instructions match the localized toolbar and provide valid insertable examples", () => {
  const guide = guideTopics.find(topic => topic.id === "formatting.ratio");
  for (const key of ["詳細", "適用範囲", "表の列幅", "横に分割", "縦に分割", "均等分割", "適用", "指定を削除"]) {
    const labels = [key, ...editorLabels[key]];
    for (const [index, lang] of languages.entries()) {
      assert.ok(guide.body[lang].includes("**" + labels[index] + "**"), lang + " " + labels[index]);
    }
  }
  for (const example of guide.examples) assert.deepEqual(validateKmarkDocument(example.code), [], example.code);
});

test("the reference has one reachable entry per schema parameter and group", () => {
  assert.equal(topics.size, referenceTopics.length);
  const keys = prefix => [...topics.keys()].filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length)).sort();
  assert.deepEqual(keys("param."), KMARK_PARAM_SPECS.map(s => s.name).sort());
  assert.deepEqual(keys("group."), [...KMARK_PARAM_GROUPS].sort());
  assert.deepEqual(Object.keys(referenceCopy).sort(), keys("param."));
  assert.deepEqual(Object.keys(translations).sort(), keys("param."));
  for (const topic of topics.values()) {
    const seen = new Set();
    let node = topic;
    while (node.parent) {
      assert.ok(!seen.has(node.id), topic.id);
      seen.add(node.id);
      node = topics.get(node.parent);
      assert.ok(node, topic.id);
    }
    assert.equal(node.id, "reference");
    for (const link of topic.related ?? []) assert.ok(topics.has(link) || guideTopics.some(t => t.id === link), link);
    for (const lang of languages) {
      const body = topic.body[lang];
      assert.ok(topic.title[lang]?.trim() && body?.trim(), topic.id + " " + lang);
      assert.doesNotMatch(body, /\b(?:undefined|null|NaN)\b/u);
      for (const [, link] of body.matchAll(/\]\(#([^)]+)\)/gu)) assert.ok(topics.has(link), link);
    }
  }
});

test("all reference examples include valid values, context, and localized outcomes", () => {
  const errors = [];
  for (const spec of KMARK_PARAM_SPECS) {
    const { value } = referenceCopy[spec.name];
    assert.ok(isValidKmarkValue(spec, value), spec.name + " " + value);
    const topic = topics.get("param." + spec.name);
    for (const lang of languages) {
      const strings = parameterLocale(spec.name, lang);
      assert.ok(strings.label && strings.description && typeof strings.constraints === "string", spec.name);
      assert.equal(Boolean(strings.constraints), Boolean(spec.constraints));
      assert.ok(topic.title[lang].includes(strings.label));
      assert.ok(topic.body[lang].includes(strings.description));
      for (const alias of spec.aliases) assert.deepEqual(parameterLocale(alias, lang), strings);
      assert.ok(topic.body[lang].includes(spec.name + ":" + value), spec.name);
      for (const key of [...spec.aliases, ...spec.units, spec.defaultValue].filter(v => v !== undefined)) {
        assert.ok(topic.body[lang].includes(key), spec.name + " " + key);
      }
    }
  }
  for (const topic of referenceTopics.filter(t => !t.id.startsWith("category."))) {
    assert.ok(topic.examples?.length, topic.id);
    for (const example of topic.examples) {
      for (const lang of languages) assert.ok(example.result[lang]?.trim(), topic.id);
      for (const warning of validateKmarkDocument(example.code)) errors.push([topic.id, warning.message]);
    }
  }
  assert.deepEqual(errors, []);
});
