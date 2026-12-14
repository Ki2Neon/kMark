import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const schemaFile = new URL("../src/features/kmark-completion/schema/kmark-param-schema.json", import.meta.url);
const referenceFile = new URL("../Manual/kmark-parameter-reference.md", import.meta.url);
const start = "<!-- generated-parameters -->";
const end = "<!-- /generated-parameters -->";
const groups = {
  text: "文字", paragraph: "段落・枠・寸法", layout: "レイアウト", heading: "見出し番号",
  toc: "目次", table: "表", image: "画像", video: "動画", model: "3D モデル",
  mermaid: "Mermaid", page: "用紙・印刷", style: "スタイル", dummy: "ダミー",
};
const modes = { single: "単発", scope: "範囲", inline: "文字", definition: "定義", page: "用紙" };
const targets = {
  text: "本文", heading: "見出し", table: "表", image: "画像", video: "動画",
  model: "3D", toc: "目次", mermaid: "Mermaid", plantuml: "PlantUML",
};
const effects = { preview: "表示", print: "印刷", paper: "用紙表示", conversion: "変換", definition: "定義" };
const code = value => "`" + value + "`";
const names = (keys, table) => keys.map(key => table[key]).filter(Boolean).join("・");
const rules = {
  ratio: "正の整数または固定長をコロン区切り",
  physicalLength: "物理長", size: "寸法", length: "長さ", angle: "角度", shadow: "影",
  margin: "長さまたは `auto` を1〜4個", padding: "長さを1〜4個", tablePadding: "長さを1〜2個",
  time: "秒数または時刻", color: "色", vector3: "`x,y,z`", font: "フォント名",
  optionalText: "文字列（空も可）", string: "文字列", ruby: "読み仮名", path: "画像パス",
  identifier: "識別子", theme: "識別子", lineHeight: "`normal`・倍率・長さ", boolean: "`true` / `false`",
};

function valueDescription(spec) {
  if (["enum", "enumIgnoreCase", "position"].includes(spec.rule)) return spec.values.map(code).join(" ");
  if (spec.rule === "color" && spec.values?.length) return ["色", ...spec.values.map(code)].join(" ");
  if (["integer", "number", "numberOrAuto"].includes(spec.rule)) {
    const quantity = spec.rule === "integer" ? "整数" : "数値";
    const range = spec.min === undefined ? "" : spec.max !== undefined && spec.name !== "3d_convert_scale"
      ? " " + spec.min + "〜" + spec.max : " " + (spec.minExclusive ? ">" : "≥") + " " + spec.min;
    return quantity + range + (spec.rule === "numberOrAuto" ? " または `auto`" : "");
  }
  if (!rules[spec.rule]) throw new Error("Unknown value rule for " + spec.name);
  return rules[spec.rule];
}

function nameAndPath(spec) {
  if (spec.path.join("_") !== spec.name) throw new Error("Invalid parameter path for " + spec.name);
  if (spec.name === "ratio") return ["ratio", "layout:row(ratio:値)", "table(ratio:値)"].map(code).join("<br>");
  if (spec.path.length === 1) return code(spec.name);
  const grouped = spec.path.reduceRight((child, key) => child ? key + "(" + child + ")" : key + ":値", "");
  return code(spec.name) + "<br>" + code(grouped);
}

function row(spec) {
  const placements = names(spec.contexts, modes);
  const targetNames = spec.contexts.filter(key => key in targets);
  const elements = spec.name === "ratio" ? "表の列・配置範囲直下のブロック"
    : targetNames.length === Object.keys(targets).length ? "全ブロック" : names(targetNames, targets);
  const columns = [
    nameAndPath(spec), spec.label, valueDescription(spec), spec.defaultValue ? code(spec.defaultValue) : "—",
    placements + (elements ? " → " + elements : ""), names(spec.effects, effects), spec.constraints || "—",
  ];
  return "| " + columns.join(" | ") + " |";
}

/** Render only the marked tables so hand-written syntax notes and examples survive regeneration. */
export function generateReference(markdown, schema) {
  const from = markdown.indexOf(start);
  const to = markdown.indexOf(end);
  if (from < 0 || to < from) throw new Error("Parameter reference markers missing");
  const lines = [start, "", "定義バージョン " + schema.schemaVersion + "　公開パラメータ " + schema.params.length
    + " 件　グループ " + schema.paramGroups.length + " 件"];
  for (const spec of schema.params) {
    if (!Object.hasOwn(groups, spec.group)) throw new Error("Unknown group for " + spec.name);
  }
  for (const [group, title] of Object.entries(groups)) {
    const fields = schema.params.filter(spec => spec.group === group);
    lines.push("", "### " + title, "",
      "| 正規名・グループ記法 | 操作 | 許容値 | 既定値 | 指定方法 → 対象 | 反映先 | 条件 |",
      "| --- | --- | --- | --- | --- | --- | --- |", ...fields.map(row));
  }
  return markdown.slice(0, from) + lines.join("\n") + "\n\n" + markdown.slice(to);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const markdown = readFileSync(referenceFile, "utf8").replace(/\r\n/gu, "\n");
  const rendered = generateReference(markdown, JSON.parse(readFileSync(schemaFile, "utf8")));
  if (process.argv.includes("--check")) {
    if (markdown !== rendered) throw new Error("Run node tools/generate-kmark-reference.mjs");
  } else {
    writeFileSync(referenceFile, rendered);
  }
}
