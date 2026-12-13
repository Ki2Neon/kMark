// The offline gate is usable in a frontend-only checkout. To review an
// update, first run cargo fetch --locked, then run this file with --write.
// Distribution builds also run --verify-toolchain against the installed
// rustc component. Review rust-stdlib.json before changing the release compiler.
// The regeneration pass covers every registry entry, including optional,
// build-only and target-specific crates that a host-native build would miss.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const output = join(root, "public/licenses/rust.txt");
const audit = join(root, "tools/licenses/rust-audit.json");
const supplements = join(root, "tools/licenses/rust-supplements.json");
const stdlib = join(root, "tools/licenses/rust-stdlib.json");
const read = file => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const sha = input => createHash("sha256").update(input).digest("hex");
const clean = s => s.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();
const lock = read(join(root, "Cargo.lock"));
const registry = "registry+https://github.com/rust-lang/crates.io-index";
const source = (name, version) => "https://static.crates.io/crates/" + name + "/" + name + "-" + version + ".crate";
const update = process.argv.includes("--write");
const verifyCache = process.argv.includes("--verify-cache");
const reviewed = JSON.parse(read(stdlib));

// rustc supplies these notices even in minimal rustup installs. Cargo.lock
// does not describe the standard library linked into the executables or WASM.
function verifyToolchain() {
  const rustc = (...args) => execFileSync("rustc", args, { cwd: root, encoding: "utf8" }).trim();
  const info = rustc("-vV");
  const message = "Review the standard library notices for the distribution toolchain in " + stdlib;
  assert.equal(/^release: (\S+)$/m.exec(info)?.[1], reviewed.version, message);
  assert.equal(/^commit-hash: (\w+)$/m.exec(info)?.[1], reviewed.commit, message);
  const dir = join(rustc("--print", "sysroot"), "share/doc/rust");
  const originals = {};
  for (const [file, expected] of Object.entries(reviewed.sha256)) {
    originals[file] = read(join(dir, file));
    assert.equal(sha(originals[file]), expected, message + " (" + file + ")");
  }
  return originals;
}

// Only parse the exact reviewed HTML. Preserve all in-tree attributions and
// all out-of-tree package entries, reusing repeated license texts by reference.
function standardLibrary(originals, notice, common) {
  const html = originals["COPYRIGHT-library.html"];
  const decode = s => s.replace(/&#(\d+);/gu, (_, n) => String.fromCodePoint(Number(n)));
  const start = html.indexOf('<h2 id="short-version">');
  assert(start > 0 && html.includes("library/core/src/unicode/unicode_data.rs"));
  const index = html.slice(start)
    .replace(/<summary><code>([^<]+)<\/code><\/summary>\s*<pre>([\s\S]*?)<\/pre>/gu,
      (_, file, content) => file + " " + notice(decode(content)));
  assert(!index.includes("<pre>") && index.includes("<details>"),
    "Review the Rust copyright document format before updating notices");
  const summary = index
    .replace(/<[^>]+>/gu, "")
    .split("\n").map(line => line.trim()).filter(line => line && line !== "Authors:").join("\n")
    .replace(/\n(?=📦 |File\/Directory:|Longer version|In-tree files|Out-of-tree dependencies)/gu, "\n\n");
  const unicode = notice(originals["licenses/Unicode-3.0.txt"]);
  // Fill the BSD template with the attribution recorded in COPYRIGHT-library.html.
  assert(summary.includes("Copyright: 2016 The Fuchsia Authors"));
  const bsd = notice(originals["licenses/BSD-2-Clause.txt"].replace("<year> <owner>", "2016 The Fuchsia Authors"));
  return [
    "Rust standard library " + reviewed.version + " — copyright and licenses",
    "https://github.com/rust-lang/rust/tree/" + reviewed.commit + "/library",
    "Source: share/doc/rust/COPYRIGHT-library.html and share/doc/rust/licenses/ in the rustc component.",
    "These upstream notices cover all targets, including platforms outside kMark's build matrix.",
    "Apache-2.0 " + common["Apache-2.0"] + " or MIT " + common.MIT + ", subject to the exceptions below.",
    "Unicode-3.0 " + unicode + " for the Unicode data. BSD-2-Clause " + bsd + " for the Fuchsia mutex.",
    "", decode(summary),
  ].join("\n");
}

// Some crates license individual source files separately. These counts refer
// to distinct reviewed notice blocks, not the number of files carrying them.
const sourceNotices = new Map([
  ["axum-0.8.9", 1],
  ["futures-channel-0.3.33", 1],
  ["is-wsl-0.4.0", 1],
  ["memoffset-0.9.1", 2],
  ["moxcms-0.8.1", 9],
  ["pulldown-cmark-0.13.4", 4],
  ["pxfm-0.1.30", 5],
  ["zerocopy-0.8.56", 8],
]);

function fileNotices(key, dir) {
  const src = join(dir, "src");
  const blocks = new Set();
  for (const file of readdirSync(src, { recursive: true }).filter(f => f.endsWith(".rs")).sort()) {
    const code = read(join(src, file));
    const block = /^\/\*([\s\S]*?)\*\//u.exec(code)?.[1] ?? /^\/\/ Copyright .*(?:\n\/\/.*)*/mu.exec(code)?.[0];
    if (block?.includes("Copyright")) blocks.add(clean(block.replace(/^(?: \* ?)?(?:\/\/ ?)?/gm, "")));
  }
  assert.equal(blocks.size, sourceNotices.get(key), "Review file-level licenses for " + key);
  return [...blocks].sort();
}

// A change to a local package's license does not change Cargo.lock.
assert.match(read(join(root, "Cargo.toml")), /^\[workspace\.package\]\n(?:[^\[\n].*\n)*license = "MIT"$/m);
const locked = new Map();
for (const section of lock.split(/^\[\[package\]\]\n/m).slice(1)) {
  const field = key => new RegExp('^' + key + ' = "([^"]+)"$', "m").exec(section)?.[1];
  const name = field("name");
  const version = field("version");
  const key = name + "-" + version;
  if (!field("source") && /^kmark(?:-[\w-]+)?$/.test(name)) {
    const folder = name === "kmark" ? "src-tauri" : join("crates", name);
    const manifest = read(join(root, folder, "Cargo.toml"));
    assert.match(manifest, /^\[package\]\n(?:[^\[\n].*\n)*license(?: = "MIT"|\.workspace = true)$/m,
      name + ": verify the local license");
    continue;
  }
  assert.equal(field("source"), registry, key + ": review non-crates.io source");
  assert.match(field("checksum"), /^[0-9a-f]{64}$/, key + ": missing checksum");
  locked.set(key, { name, version });
}
assert(locked.size > 0, "Unrecognized Cargo.lock format");

// Only these alternatives have been reviewed. Historical Cargo manifests
// use '/' for OR. Never simplify an AND or choose an arbitrary OR branch.
function selection(expression) {
  const spdx = expression?.replace(/\s*\/\s*/g, " OR ");
  switch (spdx) {
    case "MIT": case "Apache-2.0": case "BSD-3-Clause": case "ISC": case "Zlib":
    case "Unicode-3.0": case "MPL-2.0": case "Apache-2.0 WITH LLVM-exception":
    case "Apache-2.0 AND MIT": case "BSD-3-Clause AND MIT": case "MIT AND BSD-3-Clause":
      return spdx;
    case "BSD-3-Clause OR MIT": return "BSD-3-Clause";
    case "Unlicense OR MIT": return "MIT";
    case "CC0-1.0 OR MIT-0 OR Apache-2.0": return "CC0-1.0";
    case "(MIT OR Apache-2.0) AND Unicode-3.0": return "MIT AND Unicode-3.0";
    case "0BSD OR MIT OR Apache-2.0": case "Apache-2.0 OR BSL-1.0":
    case "MIT OR Apache-2.0": case "Apache-2.0 OR MIT":
    case "Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT":
    case "BSD-2-Clause OR Apache-2.0 OR MIT": case "BSD-3-Clause OR Apache-2.0":
    case "BSD-3-Clause OR MIT OR Apache-2.0": case "MIT OR Apache-2.0 OR Zlib":
    case "MIT OR Zlib OR Apache-2.0": case "Zlib OR Apache-2.0 OR MIT":
    case "MIT OR Apache-2.0 OR LGPL-2.1-or-later":
      return "Apache-2.0";
    default: throw new Error("Review Rust license expression: " + expression);
  }
}

function generate(originals) {
  const metadata = JSON.parse(execFileSync("cargo", [
    "metadata", "--format-version", "1", "--locked", "--all-features", "--offline",
  ], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  const packages = new Map();
  for (const item of metadata.packages) {
    if (!item.source) {
      assert(metadata.workspace_members.includes(item.id) && item.license === "MIT", "Review local crate " + item.name);
      continue;
    }
    assert.equal(item.source, registry);
    packages.set(item.name + "-" + item.version, item);
  }
  assert.equal(packages.size, locked.size);
  const { mit, supplements: extra, webview2: sdk } = JSON.parse(read(supplements));
  const notices = new Map();
  const entries = [];
  const mpl = [];
  function notice(value) {
    const body = clean(value);
    assert(body && !/[\0\uFFFD]/.test(body), "Invalid license text");
    if (!notices.has(body)) notices.set(body, "[R" + (notices.size + 1) + "]");
    return notices.get(body);
  }

  // Some published crates only carry the SPDX field. Supply the full text
  // from another copy of the same license plus the crate's own attribution.
  const from = (key, file) => read(join(dirname(packages.get(key).manifest_path), file));
  const common = {
    MIT: notice(mit),
    "Apache-2.0": notice(from("openssl-0.10.82", "LICENSE-APACHE")),
    "MPL-2.0": notice(from("cssparser-0.37.0", "LICENSE")),
  };
  for (const record of extra) {
    for (const key of record.crates) assert(locked.has(key), "Update supplemental notice: " + key);
  }
  for (const key of sourceNotices.keys()) assert(locked.has(key), "Review file-level notices: " + key);
  for (const [key, { name, version }] of locked) {
    const pkg = packages.get(key);
    assert(pkg, "Missing crate " + key);
    const dir = dirname(pkg.manifest_path);
    const use = selection(pkg.license);
    const ids = new Set();
    const licenseFile = /^(?:licen[cs]e|copyright|copying|notice|unlicense|authors|credits?|third[-_]?party(?:notices)?)(?:[. _-].*)?$/i;
    const files = readdirSync(dir).filter(file => licenseFile.test(file));
    if (name === "regex-syntax") files.push("src/unicode_tables/LICENSE-UNICODE");
    if (name === "tracing-core") files.push("src/spin/LICENSE");
    if (name === "tiff") files.push("tests/COPYRIGHT");
    for (const file of files.sort()) ids.add(notice(read(join(dir, file))));
    const supplement = extra.find(record => record.crates.includes(key));
    if (supplement) ids.add(notice(supplement.urls.join("\n") + "\n\n" + supplement.text));
    if (common[use]) ids.add(common[use]);
    const inline = sourceNotices.has(key) ? fileNotices(key, dir).map(notice) : [];
    assert(ids.size && (files.length || supplement || use !== "MIT" || key === "convert_case-0.4.0"),
      "Inspect missing notices for " + key);
    if (use === "MPL-2.0") mpl.push(key + "\n" + source(name, version));
    entries.push([
      name + " " + version + " | " + pkg.license + " | " + use + " | " + [...ids].join(" "),
      inline.length ? "Additional source-file notices: " + inline.join(" ") : "",
      pkg.authors.length ? "Authors: " + pkg.authors.join(", ") : "",
      source(name, version),
    ].filter(Boolean).join("\n"));
  }
  // MSVC embeds the native SDK loader. Its terms are separate from the MIT
  // wrapper's. A different loader must be matched against its own SDK.
  const loader = join(dirname(packages.get("webview2-com-sys-0.38.2").manifest_path), "x64/WebView2LoaderStatic.lib");
  assert.equal(sha(readFileSync(loader)), sdk.sha256, "Review WebView2 SDK license and notice");
  return [
    "Rust dependencies of kMark",
    "These components retain their own licenses. kMark's original code is MIT licensed.",
    "Scope: the Cargo.lock union for desktop, the MCP sidecar and WebAssembly, including build, test and optional dependencies. Each release uses only a subset.",
    "",
    standardLibrary(originals, notice, common),
    "",
    "Mozilla Public License 2.0 " + common["MPL-2.0"] + " — source availability",
    "The following packages are used without source changes. Each URL provides the corresponding source under MPL-2.0 at no charge. Extract the .crate archive as gzip-compressed tar.",
    ...mpl, "",
    "Microsoft.Web.WebView2 1.0.3650.58 (Windows x64 static loader)",
    sdk.source, sdk.file + " SHA-256 " + sdk.sha256,
    clean(sdk["LICENSE.txt"]), "", clean(sdk["NOTICE.txt"]), "",
    "Crate and version | Upstream expression | License used | Notices",
    "Repeated notices are collected once. Additional or alternative license texts are retained as supplied.",
    "The selected license applies at crate level. Individual files can have further terms, including the BSD notice for futures-channel/src/mpsc/queue.rs.",
    "", entries.join("\n\n"), "",
    "License texts, copyrights and upstream notices", "",
    ...[...notices].map(([value, ref]) => ref + "\n" + value + "\n"),
  ].join("\n");
}

const originals = update || verifyCache || process.argv.includes("--verify-toolchain") ? verifyToolchain() : null;
if (update) {
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, generate(originals));
}
const text = read(output);
const hashes = {
  cargoLock: sha(lock), supplements: sha(read(supplements)), stdlib: sha(read(stdlib)),
  generator: sha(read(import.meta.filename)), rustTxt: sha(text),
};
if (update) writeFileSync(audit, JSON.stringify(hashes, null, 2) + "\n");
assert.deepEqual(hashes, JSON.parse(read(audit)),
  "Rust inputs or notices changed. Review the change, run cargo fetch --locked and node tools/check-rust-licenses.mjs --write.");
if (verifyCache) assert.equal(hashes.rustTxt, sha(generate(originals)));
console.log("Checked Rust notices for " + locked.size + " locked packages and Rust " + reviewed.version +
  (originals ? " against the installed toolchain." : "."));
