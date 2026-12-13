// Offline by default. Inspect installed packages as data, without executing
// their entry points. Use pnpm install --frozen-lockfile before this check.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  write: { type: "boolean" },
  dist: { type: "string" },
  "graphviz-source": { type: "string" },
} });
const root = realpathSync(resolve(import.meta.dirname, ".."));
const notices = join(root, "public", "licenses");
const read = file => readFileSync(file, "utf8").replace(/\r\n?/gu, "\n");
const sha256 = data => createHash("sha256").update(data).digest("hex");
const bundled = read(join(notices, "npm-bundled.txt"));
assert.equal(sha256(bundled), "65949d7b1b710e5f886f587291e1a676518b1b9b671beb25effb6326bd335e45",
  "Review changes to npm-bundled.txt and its pinned package versions");

// Only a release or Pages job requests the archive. A verified local copy
// allows repeat builds without network access. Never overwrite a mismatch.
if (values["graphviz-source"]) {
  const dir = resolve(values["graphviz-source"]);
  const archive = join(dir, "graphviz-14.1.1.tar.gz");
  const url = "https://gitlab.com/api/v4/projects/4207231/packages/generic/graphviz-releases/14.1.1/graphviz-14.1.1.tar.gz";
  const hash = "f7a709b59872f49ab996d68102822a331a66cce80dd6b8e3c0c944cdb4ce599b";
  assert(bundled.includes(url) && bundled.includes(hash), "Graphviz notice and source differ");
  if (existsSync(archive)) {
    assert.equal(sha256(readFileSync(archive)), hash, "Wrong Graphviz source archive");
  } else {
    const cache = process.env.KMARK_GRAPHVIZ_SOURCE;
    let data;
    if (cache) {
      data = readFileSync(cache);
    } else {
      const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
      assert(response.ok, "Graphviz source request failed: HTTP " + response.status);
      data = Buffer.from(await response.arrayBuffer());
    }
    assert.equal(sha256(data), hash, "Graphviz source digest mismatch");
    mkdirSync(dir, { recursive: true });
    writeFileSync(archive, data, { flag: "wx" });
  }
  console.log("Graphviz source verified: " + archive);
  // A source-only job reads the verified tag's pins before dependency installation.
  if (!values.dist && !values.write) process.exit(0);
}

const lock = read(join(root, "pnpm-lock.yaml"));
assert.match(lock, /^lockfileVersion: '9\.0'/u, "Review npm license discovery for this pnpm lock format");
const integrity = new Map(Array.from(
  lock.matchAll(/^  '?([^'\s]+)'?:\n    resolution: \{integrity: (sha512-[\w+/=]+)\}/gmu),
  ([, id, digest]) => [id, digest],
));

// Package-level terms miss compiled Java classes, native code in WASM,
// glyph paths and source-level credits. Recheck those inputs, source maps
// and the standalone viewer before accepting a new archive.
const embedded = new Map([
  ["@mermaid-js/parser@1.2.1", "sha512-n12NohV3mrUyUL2o93IgG/ifeW9FTyeJn3zDxkhwa8MJ9Fxg3HQMlA3RiGmD/3UnJvheztkjjQAjA2T4LmUcpw=="],
  ["@plantuml/core@1.2026.6", "sha512-e+s8jtAKT6kb7yvOCXv0exXOp7FvyKYDcpv+aQrThwXUQgdTGP+fb9hPZQr7jbeEMuUHbxjH1HYLwNZZxw3hJg=="],
  ["@shikijs/engine-oniguruma@4.6.1", "sha512-wunjYWBE9BPCWoGzS/kKFBJ9u0sX1a9nnxngZVXqvkF4/VwYwNmeBGxGKh329jNW6Y1U1B5mNyySedWVMPIPbA=="],
  ["@tauri-apps/api@2.10.1", "sha512-hKL/jWf293UDSUN09rR69hrToyIXBb8CjGaWC7gfinvnQrBVvnLr08FeFi38gxtugAVyVcTa5/FD/Xnkb1siBw=="],
  ["cytoscape@3.33.3", "sha512-Gej7U+OKR+LZ8kvX7rb2HhCYJ0IhvEFsnkud4SB1PR+BUY/TsSO0dmOW59WEVLu51b1Rm+gQRKoz4bLYxGSZ2g=="],
  ["katex@0.16.47", "sha512-Eeo8Ys1doU1z+x8AZsPpQu+p/QcZBI5PeOo7QGQdy2x2m0MU/hYagBbGOmXwr5KVbEfVuWv9LpnQWeehogurjg=="],
  ["mermaid@11.16.1", "sha512-TQsq6u22fAn3rek5VOubrhKPo1g5hwC3FXUN9hiyupTckcYiGuuKGkNQrKYwGJkXUxZdojwRG46gsSCFZMDp4g=="],
  ["three@0.184.0", "sha512-wtTRjG92pM5eUg/KuUnHsqSAlPM296brTOcLgMRqEeylYTh/CdtvKUvCyyCQTzFuStieWxvZb8mVTMvdPyUpxg=="],
]);

// Vite is a build dependency, but its preload helper and the adapted
// es-module-shims polyfill run in the distributed browser application.
const vite = JSON.parse(read(join(root, "node_modules/vite/package.json")));
assert.equal(vite.version, "7.3.2", "Re-audit browser preload helpers and their notices");
assert.equal(integrity.get("vite@" + vite.version),
  "sha512-Bby3NOsna2jsjfLVOHKes8sGwgl4TT0E6vvpYgnAYDIF/tie7MRaFthmKuHx1NSXjiTueXH3do80FMQgvEktRg==");

// Explicit choices for dual licenses. khroma 2.1.0 supplies an MIT license
// file but omits the package.json field. Do not generalize that exception.
const accepted = new Set(["MIT", "ISC", "BSD-3-Clause", "Apache-2.0", "Unlicense"]);
function terms(dir, id, declared) {
  let selected = declared;
  let file;
  if (id === "khroma@2.1.0" && declared === undefined) {
    file = "license";
    selected = "MIT";
    assert.equal(sha256(read(join(dir, file)).trim()),
      "5135f3f7607134fae453693e070d5afb8704957fa2f4388dd4abdc14b99aebfb",
      "Review khroma's license text");
  } else if (id.startsWith("dompurify@") && declared === "(MPL-2.0 OR Apache-2.0)") {
    file = "LICENSE";
    selected = "Apache-2.0";
  } else if (id.startsWith("@tauri-apps/api@") && declared === "Apache-2.0 OR MIT") {
    file = "LICENSE_MIT";
    selected = "MIT";
  }
  assert(accepted.has(selected), id + ": unreviewed license " + declared);
  const files = readdirSync(dir);
  const licenses = files.filter(n => /^licen[sc]e(?:\.(?:txt|md))?$/iu.test(n));
  if (!file) {
    assert.equal(licenses.length, 1, id + ": missing or ambiguous license file");
    file = licenses[0];
  }
  const body = read(join(dir, file)).trim();
  assert(body && !body.includes("\ufffd"), id + ": invalid notice");
  if (selected === "MIT") assert.match(body, /permission is hereby granted/iu, id + ": unexpected MIT text");
  if (selected === "Apache-2.0") assert.match(body, /Apache License\s+Version 2\.0/iu);
  const extras = files.filter(n => /^(?:notice|thirdpartynotices|copyright)(?:\.(?:txt|md))?$/iu.test(n));
  if (id === "tinyexec@1.1.2") extras.push("dist/LICENSES.txt");
  return {
    selected, declared, text: [body, ...extras.sort().map(n => read(join(dir, n)).trim())]
      .join("\n\n").replace(/[ \t]+$/gmu, ""),
  };
}

const packages = new Map();
const visited = new Set();
function visit(dir, expectedName) {
  const pkg = JSON.parse(read(join(dir, "package.json")));
  assert.equal(pkg.name, expectedName, "Unexpected package alias. Review the resolved package.");
  if (visited.has(dir)) return;
  visited.add(dir);
  const id = pkg.name + "@" + pkg.version;
  if (dir !== root) {
    assert(integrity.has(id), id + ": no matching SHA-512 in pnpm-lock.yaml");
    const item = terms(dir, id, pkg.license);
    if (packages.has(id)) assert.deepEqual(item, packages.get(id), id + ": conflicting license files");
    packages.set(id, item);
  }
  // Resolve from each actual parent. pnpm can install several versions of
  // the same package or separate peer graphs for a single version.
  const req = createRequire(join(dir, "package.json"));
  const dependencies = { ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies };
  for (const name of Object.keys(dependencies)) {
    const path = req.resolve.paths(name)?.map(base => join(base, name))
      .find(p => p.startsWith(root + sep) && existsSync(join(p, "package.json")));
    assert(path, id + ": missing production dependency " + name);
    visit(realpathSync(path), name);
  }
}
visit(root, "kmark");
for (const [id, digest] of embedded) {
  assert(packages.has(id) && integrity.get(id) === digest, "Re-audit prebundled notices for " + id);
}

const sorted = [...packages.keys()].sort();
const groups = new Map();
for (const id of sorted) {
  const { text, selected, declared } = packages.get(id);
  if (!groups.has(text)) groups.set(text, []);
  const choice = selected === declared ? selected
    : selected + " selected from " + (declared ?? "the package license file");
  groups.get(text).push(id + " [" + choice + "]");
}
const graphHash = sha256(sorted.map(id => id + " " + integrity.get(id)).join("\n"));
const output = [
  "kMark | npm production dependency notices",
  "Includes all " + packages.size + " installed production packages and their transitive dependencies,",
  "including packages that may be omitted by a particular build. Identical notices",
  "are grouped. Preserve the accompanying npm-bundled.txt for prebuilt components,",
  "including the Graphviz source offer. Additional syntax and diagram asset notices",
  "are provided separately. Package-level licenses do not replace those terms.",
  "",
  "Production package integrity list (SHA-256): " + graphHash,
  ...[...groups].flatMap(([text, labels]) => ["", "=".repeat(80), "", ...labels, "", text]),
  "",
].join("\n");
const file = join(notices, "npm.txt");
if (values.write) writeFileSync(file, output);
else assert(read(file) === output, "Review production changes and run node tools/check-npm-licenses.mjs --write");

if (values.dist) {
  const dist = resolve(values.dist);
  for (const [name, expected] of [["npm.txt", output], ["npm-bundled.txt", bundled]]) {
    assert(read(join(dist, "licenses", name)) === expected, "Stale distribution notice: " + name);
  }
  // These scripts travel inside exported HTML, independently of licenses/.
  const kmark = read(join(root, "LICENSE")).trim();
  const three = read(join(root, "node_modules/three/LICENSE")).trim();
  for (const name of ["portable-viewer.js", "portable-viewer.model.js"]) {
    const header = read(join(dist, name)).match(/^\/\*!([\s\S]*?)\*\//u)?.[1];
    assert(header?.includes(kmark), "Missing kMark license in " + name);
    if (name === "portable-viewer.model.js") assert(header.includes(three), "Missing Three.js license in " + name);
  }
  // KaTeX and Three supply fonts in their packages. kMark uses system
  // fonts. Check final assets, including Vite-inlined font data URLs.
  for (const entry of readdirSync(dist, { recursive: true })) {
    assert(!/\.(?:woff2?|ttf|otf|eot|ttc)$/iu.test(entry), "Review new bundled font: " + entry);
    if (/\.(?:css|m?js|html|svg)$/iu.test(entry)) {
      assert(!/data:(?:font\/|application\/(?:x-)?font[-;]|[^,"'\s]{0,80};base64,(?:d09GR|d09GM|T1RUT|AAEAAA))/iu
        .test(read(join(dist, entry))), "Review embedded font data: " + entry);
    }
  }
}
console.log("Checked " + packages.size + " npm packages and prebundled notices.");
