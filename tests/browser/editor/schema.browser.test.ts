import { beforeAll, expect, test } from "vitest";
import {
  findKmarkParamSpec, isValidKmarkValue, KMARK_PARAM_SCHEMA, KMARK_PARAM_SPECS, matchesKmarkSchema,
} from "../../../src/features/kmark-completion/schema/kmarkParamSpecs";
import { coreValueValidator } from "../../../src/features/kmark-completion/schema/kmarkValueValidator";
import { validateKmarkDocument } from "../../../src/features/kmark-completion/core/validateKmarkDirective";
import { initializeKmarkWeb } from "../../../src/wasm/kmarkWeb";
import corpus from "../../fixtures/kmark-values.json";

beforeAll(async () => { await initializeKmarkWeb(); });

test("WASM checks the same grammar as Node diagnostics for every public example", () => {
  expect(coreValueValidator).toBeTypeOf("function");
  for (const spec of KMARK_PARAM_SPECS) {
    for (const example of spec.examples ?? []) {
      expect(validateKmarkDocument(example), example).toEqual([]);
    }
    for (const candidate of [...(spec.values ?? []), spec.defaultValue]) {
      if (candidate === undefined) continue;
      expect(isValidKmarkValue(spec, candidate), spec.name + ":" + candidate).toBe(true);
    }
  }
});

test("the renderer's native value parsers and schema check the same field boundaries", () => {
  for (const [key, valid, invalid] of corpus as [string, string[], string[]][]) {
    const spec = findKmarkParamSpec(key);
    if (!spec) throw new Error("Missing spec " + key);
    for (const value of [...valid, ...invalid]) {
      const description = key + ":" + value;
      const accepted = valid.includes(value);
      expect(coreValueValidator?.(key, value), description).toBe(accepted);
      expect(matchesKmarkSchema(spec, value), description).toBe(accepted);
    }
  }
});

test("the 148 CSS colors, transparent and currentColor work in both validators", () => {
  const spec = findKmarkParamSpec("color");
  if (!spec) throw new Error("Missing color spec");
  expect(new Set(KMARK_PARAM_SCHEMA.colorNames).size).toBe(150);
  for (const name of KMARK_PARAM_SCHEMA.colorNames) {
    expect(coreValueValidator?.(spec.name, name), name).toBe(true);
    expect(matchesKmarkSchema(spec, name), name).toBe(true);
  }
});
