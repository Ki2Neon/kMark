// Audit exactly the files used by vite-plantuml-assets.mjs. The independent
// review records in tools/licenses/plantuml.json must change only after an
// upstream source and notice review. There is deliberately no auto-accept.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { dist: { type: "string" } } });
const root = resolve(import.meta.dirname, "..");
const json = name => JSON.parse(readFileSync(join(root, name), "utf8"));
const audit = json("tools/licenses/plantuml.json");
const manifest = json("src/adapters/browser/plantumlStdlibManifest.json");
const vendor = join(root, "vendor/plantuml-stdlib");
const core = join(root, "node_modules/@plantuml/core");
const dist = values.dist ? resolve(values.dist) : null;
const hash = value => createHash("sha256").update(value).digest("hex");
const iconRules = readFileSync(join(root, "tools/licenses/plantuml-icons.json"), "utf8").replaceAll("\r\n", "\n");
assert.equal(hash(iconRules), audit.iconPolicy, "Review the icon selection rules before updating the policy");
const icons = JSON.parse(iconRules);
const omittedMaterial7 = new Set(icons.material7);
const omittedMaterial2 = new Set(icons.material2);
const omittedBootstrap = new Set(icons.bootstrap);
const omittedTupadr3 = new Set(icons.tupadr3);

// Also scan aggregate includes. A single sprite may occur in more than
// one category, including categories unrelated to the original exclusion.
function verifySubset(key, data) {
  const source = data.toString("utf8");
  assert.notEqual(hash(data), icons.upstream[key], "Unfiltered icon collection: " + key);
  assert.match(source, /^\/\*! kMark modified /u);
  if (key === "material7.4.47") {
    const ids = new Set();
    for (const [, name] of source.matchAll(/sprite mdi(\w+) <svg /gu)) {
      const id = name.toLowerCase();
      assert.ok(!omittedMaterial7.has(id), "Excluded Material SVG " + id);
      ids.add(id);
    }
    assert.equal(ids.size, 7124);
  } else if (key === "material2.1.19") {
    for (const [, name] of source.matchAll(/sprite \$ma_(\w+) /gu)) {
      assert.ok(name === "document" || !omittedMaterial2.has(name), "Excluded Material sprite " + name);
    }
  } else if (key.startsWith("bootstrap")) {
    for (const [, name] of source.matchAll(/sprite bi-([\w-]+) <svg /gu)) {
      assert.ok(!omittedBootstrap.has(name), "Excluded Bootstrap sprite " + name);
    }
  } else if (key === "tupadr3") {
    for (const [, name] of source.matchAll(/PLANTUML_STDLIB\.tupadr3\["([^"]+)"\]/gu)) {
      assert.ok(!icons.omitFamilies.includes(name.split("/")[0]) && !omittedTupadr3.has(name),
        "Excluded font sprite " + name);
    }
  } else if (key === "cloudinsight") {
    for (const [, name] of source.matchAll(/sprite \$([\w-]+) /gu)) {
      assert.ok(icons.cloudinsight.includes(name.toLowerCase()), "Unreviewed Cloudinsight sprite " + name);
    }
  }
}

function check(file, digest, dest) {
  assert.ok(lstatSync(file).isFile(), "Expected a regular file: " + file);
  const data = readFileSync(file);
  const input = file.endsWith(".txt") ? data.toString("utf8").replaceAll("\r\n", "\n") : data;
  assert.equal(hash(input), digest, "Review changed PlantUML asset or notice: " + file);
  if (dist) {
    const built = join(dist, dest);
    assert.ok(lstatSync(built).isFile(), "Missing bundled asset: " + built);
    assert.equal(hash(readFileSync(built)), hash(data), "Bundled file differs: " + built);
  }
  return data;
}
function contents(dir, expected) {
  assert.deepEqual(readdirSync(dir).sort(), expected.slice().sort(), "Unexpected PlantUML files in " + dir);
}

assert.equal(manifest.plantUmlCoreVersion, audit.version);
assert.equal(manifest.upstreamCommit, audit.upstreamCommit);
assert.equal(json("node_modules/@plantuml/core/package.json").version, audit.version);
for (const [file, digest] of Object.entries(audit.core)) {
  check(join(core, file), digest, "plantuml-core/" + file);
}

const docs = join(root, "public/licenses");
const names = Object.keys(audit.documents);
const programs = names.filter(name => name.startsWith("plantuml-sources/")).map(name => name.split("/")[1]);
contents(join(docs, "plantuml-sources"), programs);
if (dist) contents(join(dist, "licenses/plantuml-sources"), programs);
for (const [file, digest] of Object.entries(audit.documents)) {
  check(join(docs, file), digest, "licenses/" + file);
}
const notices = readFileSync(join(docs, "plantuml.txt"), "utf8").replaceAll("\r\n", "\n");
const keys = Object.keys(audit.approved);
assert.deepEqual(manifest.assets.map(asset => asset.key).sort(), keys.sort(), "Unreviewed or missing PlantUML bundle");
const files = keys.map(key => key + ".min.js");
contents(vendor, files);
if (dist) contents(join(dist, "plantuml-core"), files.concat(Object.keys(audit.core)));
for (const { key, file, license, source, sha256, bytes } of manifest.assets) {
  const reviewed = audit.approved[key];
  assert.ok(!Object.hasOwn(audit.excluded, key), "Unresolved rights: " + key);
  assert.equal(file, key + ".min.js");
  assert.equal(license, reviewed.license);
  assert.equal(sha256, reviewed.sha256);
  assert.ok(source && license && reviewed.review && reviewed.source, "Incomplete audit for " + key);
  assert.ok(notices.includes(file + "  [" + license + "]\n" + reviewed.source + "\n"), "Missing attribution: " + key);
  const data = check(join(vendor, file), sha256, "plantuml-core/" + file);
  assert.equal(data.length, bytes, "Unexpected size for " + file);
  if (Object.hasOwn(icons.upstream, key)) verifySubset(key, data);
}
console.log("PlantUML " + audit.version + ": " + keys.length + " reviewed assets, " +
  Object.keys(audit.excluded).length + " withheld, " + programs.length + " source documents" +
  (dist ? " (distribution verified)" : ""));
