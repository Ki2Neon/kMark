// Production and CI use the same offline policy. Upstream archives are
// acquired separately when preparing a release, never while running kMark.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { replacements } from "./code-grammar-policy.mjs";
import { collectGrammars, verifyGrammars } from "./vite-reviewed-grammars.mjs";
import { verifyBuiltGrammars } from "./check-built-grammars.mjs";

const { values: { dist } } = parseArgs({ options: { dist: { type: "string" } } });
const root = resolve(import.meta.dirname, "..");
const notices = join(root, "public/licenses");
const text = path => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const json = path => JSON.parse(text(path));
const read = file => text(join(notices, file));
const check = (script, ...args) => execFileSync(process.execPath, [join(root, "tools", script), ...args],
  { cwd: root, stdio: "inherit" });

assert.match(text(join(root, "LICENSE")), /^MIT License\n/);
assert.equal(json(join(root, "package.json")).license, "MIT");
assert.equal(read("kmark.txt"), text(join(root, "LICENSE")), "Update the bundled kMark license.");
const tauriConfig = platform => json(join(root, "src-tauri", "tauri." + platform + ".conf.json")).bundle;
assert.deepEqual(tauriConfig("linux").targets, ["deb", "rpm"], "Review Linux bundled libraries before adding formats");
assert.equal(tauriConfig("windows").windows.webviewInstallMode.type, "skip");
assert.equal(tauriConfig("windows").windows.nsis.compression, "zlib");
assert.ok(!existsSync(join(root, "src-tauri", "tauri.webview2.conf.json")), "Remove obsolete WebView2 packaging");
assert.ok(!existsSync(join(notices, "webview2-terms.txt")), "Runtime terms belong with the separately installed Runtime");
if (dist) assert.ok(!existsSync(join(dist, "licenses", "webview2-terms.txt")), "Stale WebView2 distribution");
assert.equal(createHash("sha256").update(text(join(root, "tools/licenses/windows-installer-notices.txt"))).digest("hex"),
  "16fca36d5b3b2fcdff48b03a5f6e018a8c76b8a115e0623370044c28f4de1a6a", "Review the installer notices");
const { files } = json(join(notices, "index.json"));
const indexed = files.map(entry => entry.file);
assert.equal(indexed[0], "kmark.txt");
assert.ok(files.every(entry => entry.title.trim() && /^[a-z0-9_-]+(?:\.txt|\/[a-z]+\.puml\.txt)$/iu.test(entry.file)));
const names = readdirSync(notices, { recursive: true, withFileTypes: true })
  .filter(file => file.isFile())
  .map(file => join(file.parentPath, file.name).slice(notices.length + 1).replaceAll("\\", "/"));
assert.deepEqual([...indexed, "index.json"].sort(), names.sort(), "List each offline notice exactly once.");
for (const name of names) {
  assert.ok(read(name).trim(), "Empty notice " + name);
  if (dist) assert.equal(text(join(dist, "licenses", name)), read(name), "Missing or stale notice " + name);
}

const checked = await collectGrammars();
verifyGrammars(checked);
if (dist) verifyBuiltGrammars(dist, checked.fingerprints);
const sources = read("grammar-sources.txt");
const catalogue = Array.from(sources.matchAll(/^(\S+)\.json  \[.+?\]\nhttps:\/\/\S+/gmu), m => m[1]);
assert.deepEqual(catalogue.sort(), Object.keys(checked.fingerprints).sort(),
  "Every shipped grammar needs its exact source and terms.");
const upstream = Array.from(read("tm-grammars-NOTICE.txt").matchAll(/^Files:\s+(.+)$/gmu),
  m => m[1].split(", ").map(file => file.replace(/\.json$/u, ""))).flat();
assert.equal(upstream.length, 231);
assert.ok(upstream.every(name => checked.modules.has(name)));
const noticeHashes = {
  ...json(join(root, "tools/licenses/grammar-notices.json")),
  ...json(join(root, "tools/licenses/platform-notices.json")),
};
for (const [file, expected] of Object.entries(noticeHashes)) {
  assert.equal(createHash("sha256").update(read(file)).digest("hex"), expected,
    "Notice changed. Review the grant and source for " + file);
}
const languages = json(join(root, "src/features/code/languages.json"));
assert.equal(languages.length, 308);
assert.equal(new Set(languages.flatMap(entry => [entry.id, ...entry.aliases])).size, 600);
for (const [id, provider] of replacements) {
  assert.equal(checked.modules.has(id), false, "Prohibited upstream dependency " + id);
  assert.equal(languages.find(entry => entry.id === id)?.engine, provider, "Missing replacement " + id);
}
check("generate-code-languages.mjs", "--check");
check("check-rust-licenses.mjs");
const args = dist ? ["--dist", resolve(dist)] : [];
check("check-npm-licenses.mjs", ...args);
check("check-plantuml-licenses.mjs", ...args);
console.log("Verified the MIT notice, " + indexed.length + " local documents and " +
  checked.modules.size + " third-party grammars" + (dist ? " in the built distribution." : "."));
