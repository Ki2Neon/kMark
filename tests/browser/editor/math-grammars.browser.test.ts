import { expect, test } from "vitest";
import { codeTokens } from "../../../src/features/code/highlight";
import type { TokenKind } from "../../../src/features/code/tokens";

async function tokens(language: string, source: string) {
  const spans = await codeTokens(language, source);
  return (part: string, kind: TokenKind) => {
    const start = source.indexOf(part);
    expect(start).toBeGreaterThanOrEqual(0);
    // One semantic color may include a neighboring token of the same kind.
    const match = spans.find(([from, to]) => from <= start && to >= start + part.length);
    expect(match?.[2], part).toBe(kind);
  };
}

test("DAX query names, quoted tables, columns and dotted functions retain their own scopes", async () => {
  const check = await tokens("dax", [
    "define MEASURE '店''舗'[売上] = SUMX(Items, Items[単価] * 2.1e+3)",
    'eVaLuAtE ROW("a""--b", DIVIDE([売上], 4), "x", STDEV.P(Items[単価]))',
    '-- ROW(1) /*', "/* [column]", "EVALUATE */ RETURN dt\"2025-05-12\"",
  ].join("\n"));
  check("define", "keyword");
  check("'店''舗'", "type");
  check("[売上]", "variable");
  check("SUMX", "function");
  check("2.1e+3", "number");
  check("eVaLuAtE", "keyword");
  check('"a""--b"', "string");
  check("STDEV.P", "function");
  check("-- ROW(1) /*", "comment");
  check("EVALUATE */", "comment");
  check("RETURN", "keyword");
  check('dt"2025-05-12"', "string");
});

test("GLSL recognizes directives, types, shader built-ins, numeric suffixes and ordinary calls", async () => {
  const check = await tokens("glsl", [
    "#version 460 core",
    "layout(location = 0) in vec3 pos; // output",
    "uniform sampler2DArray atlas;",
    "const uint flag = 0x1Fu;",
    "void main() { gl_Position = vec4(normalize(pos), 2.5e-3f); }",
    "/* function", "gl_Example */ dmat3x2 weights;",
  ].join("\n"));
  check("#version", "keyword");
  check("460", "number");
  check("layout", "keyword");
  check("vec3", "type");
  check("// output", "comment");
  check("sampler2DArray", "type");
  check("0x1Fu", "number");
  check("main", "function");
  check("gl_Position", "variable");
  check("normalize", "function");
  check("2.5e-3f", "number");
  check("gl_Example */", "comment");
  check("dmat3x2", "type");
});
