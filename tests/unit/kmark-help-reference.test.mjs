import assert from "node:assert/strict";
import { test } from "vitest";
import { guideTopics } from "../../src/features/help/guides.ts";
import { codeLabels } from "../../src/i18n/code.ts";
import { parse_custom_grammar_json } from "../../src/wasm/pkg/kmark_web.js";
import { editorLabels } from "../../src/i18n/editor.ts";
import { menuLabels } from "../../src/i18n/menu.ts";
import { presenterLabels } from "../../src/i18n/presenter.ts";
import { referenceTopics } from "../../src/features/help/reference.ts";
import { referenceCopy } from "../../src/features/help/referenceContent.ts";
import { parameterLocale } from "../../src/features/help/parameterLocale.ts";
import { translations } from "../../src/features/help/referenceTranslations.ts";
import { KMARK_PARAM_GROUPS, KMARK_PARAM_SPECS, isValidKmarkValue } from "../../src/features/kmark-completion/schema/kmarkParamSpecs.ts";
import { validateKmarkDocument } from "../../src/features/kmark-completion/core/validateKmarkDirective.ts";
import { highlightKmarkSource } from "../../src/features/kmark-completion/core/kmarkHighlight.ts";

const topics = new Map(referenceTopics.map(topic => [topic.id, topic]));
const languages = ["ja", "en", "zh", "ko", "vi"];

test.each([
  ["start.templates", ["ライブラリ", "テンプレート", "見本", "ユーザーテンプレート", "新規作成", "挿入",
    "現在の文書から追加", "複製", "名称変更", "現在の文書で上書き", "選択をZIPに書き出す", "すべてをZIPに書き出す", "ZIPを読み込む"]],
  ["formatting.input", ["サジェストの確定キー"]],
  ["writing.insert", ["挿入", "表", "挿入設定", "画像", "動画", "3D モデル", "参照先", "ファイルを選択", "詳細設定", "横並び", "縦並び"]],
  ["media.samples", ["挿入", "ダミー", "文字数", "言語", "表示言語に合わせる"]],
  ["formatting.ratio", ["詳細", "適用範囲", "表の列幅", "横に分割", "縦に分割", "均等分割", "適用", "指定を削除"]],
  ["formatting.underline", ["下線", "Markdown記法", "アンダースコアを下線に使う", "二重アンダースコアも下線にする", "詳細", "旧斜体記法を変換"]],
  ["start.workspace", ["表示", "非表示", "表示形式", "通常", "用紙", "配色", "固定色", "アプリテーマ色"]],
  ["paper.presenter", [
    "プレビュー操作", "プレゼンター画面を開く", "スライド一覧", "現在スライド", "カウンター", "コメント",
    "プレゼン開始", "プレゼン終了", "投影先", "配置を初期化", "ズーム・ハイライト設定…",
    "レーザーポインター設定…", "マウス操作設定…",
  ]],
  ["writing.code", ["コードブロック", "自動インデント", "括弧の自動補完", "コードの入力候補"]],
  ["writing.code.languages", [
    "言語を検索", "色分け", "コードの入力支援", "この言語のインデント", "自動判定に戻す",
    "TextMate 文法を追加", "この文法を有効にする", "文法を削除",
  ]],
])("%s matches the localized controls and has valid example syntax", (id, keys) => {
  const guide = guideTopics.find(topic => topic.id === id);
  for (const key of keys) {
    const labels = [key, ...(editorLabels[key] ?? menuLabels[key] ?? codeLabels[key] ?? presenterLabels[key])];
    for (const [index, lang] of languages.entries()) {
      assert.ok(guide.body[lang].includes("**" + labels[index] + "**"), lang + " " + labels[index]);
    }
  }
  for (const example of guide.examples ?? []) assert.deepEqual(validateKmarkDocument(example.code), [], example.code);
});

test("the offline grammar example can be imported and matches the demonstration block", () => {
  const [grammar, demo] = guideTopics.find(topic => topic.id === "writing.code.languages").examples;
  const parsed = JSON.parse(parse_custom_grammar_json(grammar.code));
  assert.equal(parsed.id, "kmdemo");
  const [opening, ...body] = demo.code.split("\n");
  assert.equal(opening, "~~~" + parsed.id);
  assert.equal(body.pop(), "~~~");
  assert.deepEqual(body, parsed.grammar.patterns[0].match.split("|"));
});

test("the color guide demonstrates a live swatch and an inert nested kMark example", () => {
  const [live, sample] = guideTopics.find(topic => topic.id === "formatting.input").examples;
  assert.deepEqual(validateKmarkDocument(live.code), []);
  const ranges = highlightKmarkSource(live.code);
  assert.ok(ranges.some(range => range.swatch === "#1769aa"));
  assert.ok(ranges.some(range => range.kind === "unit" && live.code.slice(range.from, range.to) === "pt"));
  assert.deepEqual(highlightKmarkSource(sample.code), []);
  const code = sample.code.split("\n")[1];
  const levels = highlightKmarkSource(code, "kmark").filter(range => range.kind === "delimiter");
  assert.equal(new Set(levels.map(range => range.depth)).size, 3);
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
