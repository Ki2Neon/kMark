import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { generateReference } from "../../tools/generate-kmark-reference.mjs";
import {
  KMARK_PARAM_SCHEMA,
  KMARK_PARAM_GROUPS,
  KMARK_PARAM_SPECS,
  canonicalKmarkValue,
  findKmarkParamSpec,
  isKmarkGroup,
  isValidKmarkValue,
} from "../../src/features/kmark-completion/schema/kmarkParamSpecs.ts";

test("reference covers every public key, including its actual contexts and defaults", () => {
  const reference = readFileSync(new URL("../../Manual/kmark-parameter-reference.md", import.meta.url), "utf8")
    .replace(/\r\n/gu, "\n");
  assert.equal(generateReference(reference, KMARK_PARAM_SCHEMA), reference,
    "Run node tools/generate-kmark-reference.mjs");
  assert.ok(reference.includes("`page_header_font_size`<br>`page(header(font(size:値)))`"));
  assert.ok(reference.includes("`3d_camera_position`<br>`3d(camera(position:値))`"));
  assert.ok(reference.includes("`font_weight`<br>`font(weight:値)`"));
});

test("all spellings have a single owner, allowed defaults and valid presets", () => {
  const spellings = new Set();
  for (const spec of KMARK_PARAM_SPECS) {
    for (const key of [spec.name, ...spec.aliases]) {
      assert.ok(!spellings.has(key), key);
      spellings.add(key);
      assert.equal(findKmarkParamSpec(key), spec);
    }
    assert.ok(spec.label && spec.group && spec.control && spec.rule && spec.effects.length && spec.contexts.length, spec.name);
    for (const value of [...(spec.values ?? []), spec.defaultValue].filter(value => value !== undefined)) {
      assert.ok(isValidKmarkValue(spec, value), spec.name + ":" + value);
    }
    if (spec.control === "select" || spec.control === "toggle") {
      assert.ok(spec.values.length > 1, spec.name);
    }
  }
});

test("groups cover only canonical paths", () => {
  const prefixes = new Set();
  for (const spec of KMARK_PARAM_SPECS) {
    assert.deepEqual(spec.path, spec.name.split("_"));
    for (let depth = 1; depth < spec.path.length; depth += 1) {
      const name = spec.path.slice(0, depth).join("_");
      assert.ok(isKmarkGroup(name), name);
      prefixes.add(name);
    }
  }
  assert.deepEqual(findKmarkParamSpec("ratio").aliases, []);
  assert.equal(findKmarkParamSpec("layout").name, "layout");
  assert.ok(!isKmarkGroup("layout"));
  assert.deepEqual(KMARK_PARAM_GROUPS, [...prefixes].sort());
  for (const name of ["3d", "3d_camera", "page_number_font", "mermaid_gantt_section_font"]) {
    assert.ok(isKmarkGroup(name), name);
  }
  for (const name of ["page_number", "table_cell_padding", "3d_convert", "toc"]) {
    assert.equal(findKmarkParamSpec(name).name, name);
    assert.ok(isKmarkGroup(name), name);
  }
  for (const name of ["", "page_", "page_number_font_size", "background", "w", "model", "3"]) {
    assert.ok(!isKmarkGroup(name), name);
  }
});

test("schema constraints distinguish open sets from enumerations", () => {
  assert.equal(canonicalKmarkValue("orientation", "landscape"), "horizontal");
  assert.equal(canonicalKmarkValue("page_orientation", '"portrait"'), "vertical");
  assert.equal(canonicalKmarkValue("layout", '"col"'), "column");
  const cases = JSON.parse(readFileSync(new URL("../fixtures/kmark-values.json", import.meta.url), "utf8"));
  for (const [name, accepted, rejected] of cases) {
    const spec = findKmarkParamSpec(name);
    for (const value of accepted) assert.ok(isValidKmarkValue(spec, value), name + ":" + value);
    for (const value of rejected) assert.ok(!isValidKmarkValue(spec, value), name + ":" + value);
  }
});
