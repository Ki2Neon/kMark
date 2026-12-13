// Read Vite's standalone grammar chunks as data. Never import or execute
// JavaScript from the artifact being checked. Unexpected formats fail closed.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import ts from "typescript";

export function verifyBuiltGrammars(dist, expected) {
  const remaining = new Set(Object.keys(expected));
  const dir = join(dist, "assets");
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".js")) continue;
    const source = readFileSync(join(dir, file), "utf8");
    if (!/^\s*(?:var|let|const)\s+[\w$]+\s*=\s*JSON\.parse\(/u.test(source)) continue;
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
    const [declaration, exported] = tree.statements;
    const decl = declaration?.declarationList?.declarations;
    const call = decl?.[0]?.initializer;
    const value = call?.arguments?.[0];
    const names = exported?.exportClause?.elements;
    assert.ok(!tree.parseDiagnostics.length && tree.statements.length === 2 && decl?.length === 1 &&
      value && call.arguments.length === 1 && ts.isStringLiteralLike(value) &&
      names?.length === 1 && names[0].name.text === "default" &&
      names[0].propertyName?.text === decl[0].name.text && !exported.moduleSpecifier,
    "Review the emitted grammar format: " + file);
    const { name } = JSON.parse(value.text);
    assert.ok(remaining.delete(name), "Unreviewed or duplicate grammar in " + file);
    const hash = createHash("sha256").update(value.text).digest("hex");
    assert.equal(hash, expected[name], "Changed grammar in " + file);
  }
  assert.deepEqual([...remaining], [], "Missing reviewed grammar chunks");
}
