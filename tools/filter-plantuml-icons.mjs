// Reproduce the reviewed icon subsets from a LOCAL checkout of the pinned
// PlantUML teavm directory. Upstream scripts are parsed as data, never run.
// Usage: node tools/filter-plantuml-icons.mjs <teavm-dir> [--write]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";

const root = resolve(import.meta.dirname, "..");
const vendor = join(root, "vendor/plantuml-stdlib");
const read = file => readFileSync(file, "utf8");
const policy = JSON.parse(read(join(root, "tools/licenses/plantuml-icons.json")));
const omitBootstrap = new Set(policy.bootstrap);
const omitMaterial2 = new Set(policy.material2);
const omitMaterial7 = new Set(policy.material7);
const keepCloud = new Set(policy.cloudinsight);
const omitTup = new Set(policy.tupadr3);
const families = new Set(policy.omitFamilies);
const hash = value => createHash("sha256").update(value).digest("hex");

function literal(node) {
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return literal(node.left) + literal(node.right);
  }
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === "split" && node.arguments.length === 1) {
    return literal(node.expression.expression).split(literal(node.arguments[0]));
  }
  throw new Error("Unexpected PlantUML data expression");
}

function entries(source) {
  const ast = ts.createSourceFile("stdlib.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.equal(ast.parseDiagnostics.length, 0);
  // The pinned generator emits six declarations before the data entries.
  return ast.statements[0].expression.expression.expression.body.statements.slice(6).map(statement => {
    const { left, right } = statement.expression;
    const name = left.argumentExpression?.text ?? left.name.text;
    const target = left.getText(ast);
    return {
      name, data: literal(right), target,
      from: statement.getStart(ast), to: statement.end, raw: statement.getText(ast),
    };
  });
}

function array(row, data) {
  return row.target + "=" + JSON.stringify(data) + ";";
}

function bootstrap(row) {
  if (row.name === "_examples_/example") return row.raw.replaceAll("bi-bootstrap-fill", "bi-star-fill");
  if (row.name !== "bootstrap") return row.raw;
  const result = [];
  let skip = false;
  for (const line of row.data) {
    const match = /^sprite bi-(\S+) <svg /u.exec(line);
    if (match) skip = omitBootstrap.has(match[1]);
    if (!skip) result.push(line);
    if (line.includes("</svg>")) skip = false;
  }
  return array(row, result);
}

function material7(row, emptyCategories) {
  if (row.name === "all" && row.target.includes("STDLIB_JSON")) {
    return array(row, row.data.filter(category => !emptyCategories.has(category.toLowerCase())));
  }
  if (row.name.endsWith("/all")) {
    // One 12-line record per SVG, including all helper functions. Brand
    // icons can occur again in unrelated categories and their aggregates.
    assert.equal(row.data.length % 12, 1);
    const retained = [row.data[0]];
    for (let i = 1; i < row.data.length; i += 12) {
      const name = /^sprite mdi(\w+) <svg /u.exec(row.data[i])?.[1]?.toLowerCase();
      assert.ok(name);
      if (!omitMaterial7.has(name)) retained.push(...row.data.slice(i, i + 12));
    }
    if (retained.length === 1) {
      emptyCategories.add(row.name.split("/")[0]);
      return "";
    }
    return retained.length === row.data.length ? row.raw : array(row, retained);
  }
  return omitMaterial7.has(row.name.split("/")[1]) ? "" : row.raw;
}

function cloudinsight(row) {
  if (row.name === "all") return array(row, ["!$sprites = " + JSON.stringify([...keepCloud]), ...row.data.slice(-3)]);
  if (row.name === "_examples_/example") {
    return row.raw.replaceAll("tomcat", "desktop").replaceAll("kafka", "file")
      .replaceAll("java", "user").replaceAll("cassandra", "server");
  }
  return row.name.startsWith("_examples_/") || keepCloud.has(row.name) ? row.raw : "";
}

function filter(key, source) {
  const rows = entries(source);
  const emptyCategories = new Set();
  function select(row) {
    switch (key) {
      case "material2.1.19":
        // Preserve DomainStory's legacy document alias using the reviewed
        // generic file_document glyph, never the unclassified original.
        if (row.name === "document") return rows.find(r => r.name === "file_document").raw
          .replaceAll("file_document", "document").replaceAll("FILE_DOCUMENT", "DOCUMENT");
        return omitMaterial2.has(row.name) ? "" : row.raw;
      case "material7.4.47": return material7(row, emptyCategories);
      case "bootstrap1.12.1":
      case "bootstrap1.13.1": return bootstrap(row);
      case "cloudinsight": return cloudinsight(row);
      case "tupadr3": return families.has(row.name.split("/")[0]) || omitTup.has(row.name) ? "" : row.raw;
      default: throw new Error("Unexpected library " + key);
    }
  }
  const pieces = ["/*! kMark modified 2026-12-13: filtered icon subset. See licenses/plantuml.txt. */\n"];
  let from = 0;
  for (const row of rows) {
    pieces.push(source.slice(from, row.from), select(row));
    from = row.to;
  }
  pieces.push(source.slice(from));
  return pieces.join("");
}

assert.ok(process.argv[2], "Supply a local upstream PlantUML teavm directory");
for (const [key, digest] of Object.entries(policy.upstream)) {
  const file = key + ".min.js";
  const original = read(join(process.argv[2], file));
  assert.equal(hash(original), digest, "Unexpected source: " + file);
  const output = filter(key, original);
  if (process.argv.includes("--write")) writeFileSync(join(vendor, file), output);
  else assert.equal(hash(output), hash(read(join(vendor, file))), "Unexpected subset: " + file);
  console.log(file, hash(output));
}
