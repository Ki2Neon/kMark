import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "vitest";
import { verifyBuiltGrammars } from "../../tools/check-built-grammars.mjs";

test("the final grammar data must exactly match the reviewed set, without executing the output", () => {
  const dir = mkdtempSync(join(tmpdir(), "kmark-grammar-test-"));
  const assets = join(dir, "assets");
  mkdirSync(assets);
  try {
    const grammar = JSON.stringify({ name: "example", patterns: [{ match: "\\bOK\\b" }] });
    const expected = { example: createHash("sha256").update(grammar).digest("hex") };
    const chunk = data => "var t=JSON.parse(" + JSON.stringify(data) + ");export{t as default};";
    const put = (file, code) => writeFileSync(join(assets, file + ".js"), code);
    put("unrelated", "export default 1;");
    assert.throws(() => verifyBuiltGrammars(dir, expected), /Missing/);
    put("example", chunk(grammar));
    verifyBuiltGrammars(dir, expected);
    put("example", chunk(grammar.replace("OK", "altered")));
    assert.throws(() => verifyBuiltGrammars(dir, expected), /Changed/);
    put("example", chunk(grammar) + "throw new Error('must never execute');");
    assert.throws(() => verifyBuiltGrammars(dir, expected), /format/);
    put("example", chunk(grammar));
    put("extra", chunk(grammar.replace("example", "other")));
    assert.throws(() => verifyBuiltGrammars(dir, expected), /Unreviewed/);
    put("extra", chunk(grammar));
    assert.throws(() => verifyBuiltGrammars(dir, expected), /duplicate/);
  } finally {
    for (const id of ["unrelated", "example", "extra"]) rmSync(join(assets, id + ".js"), { force: true });
    rmdirSync(assets);
    rmdirSync(dir);
  }
});
