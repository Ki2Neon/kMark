// Build the Windows EXE and MSI for systems with WebView2 already installed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { desktopRelease } from "./tauri-version.mjs";
import { verifyInstallers, verifyInstallerScripts, verifyWindowsOutput } from "./verify-windows-installers.mjs";

const { values } = parseArgs({ options: {
  target: { type: "string" }, config: { type: "string" }, "bundle-only": { type: "boolean" },
} });
const root = resolve(import.meta.dirname, "..");
const json = file => JSON.parse(readFileSync(file, "utf8"));
const read = file => readFileSync(file, "utf8");
const cli = join(root, "node_modules", "@tauri-apps", "cli", "tauri.js");
const target = values.target ?? "";
const host = execFileSync("rustc", ["-vV"], { encoding: "utf8" }).match(/^host:\s+(\S+)/m)?.[1];
assert.ok(process.platform === "win32" && (target || host) === "x86_64-pc-windows-msvc",
  "This command builds the Windows x64 MSVC release.");
const releaseVersion = desktopRelease(root);
const config = values.config ? resolve(values.config) : null;
const override = config ? json(config) : {};
const version = override.version || releaseVersion.version;
const windows = json(join(root, "src-tauri", "tauri.windows.conf.json")).bundle.windows;
assert.equal(windows.webviewInstallMode.type, "skip");
assert.equal(override.bundle?.windows?.webviewInstallMode?.type ?? "skip", "skip", "WebView2 must be preinstalled");
assert.ok(!windows.minimumWebview2Version && !override.bundle?.windows?.minimumWebview2Version,
  "The installer may not update WebView2");
assert.match(version, /^\d+\.\d+\.\d+$/);
const flags = ["--ci", ...releaseVersion.config, ...(target ? ["--target", target] : []), ...(config ? ["--config", config] : [])];
const output = join(root, "artifacts", "windows");
if (existsSync(output)) verifyWindowsOutput(readdirSync(output));
const cargo = resolve(root, process.env.CARGO_TARGET_DIR || "target");
const exe = join(cargo, target, "release", "kmark.exe");
const env = { ...process.env, KMARK_RELEASE_TAG: releaseVersion.tag, KMARK_MCP_TARGET: target || host };
const sidecar = join(root, "src-tauri", "binaries", "kmark-mcp-" + env.KMARK_MCP_TARGET + ".exe");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const run = (args, extra = {}) => execFileSync(process.execPath, [cli, ...args],
  { cwd: root, env: { ...env, ...extra }, stdio: "inherit" });
const verify = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: "inherit" });
verify("tools/check-rust-licenses.mjs", "--verify-toolchain");
if (!values["bundle-only"]) run(["build", "--no-bundle", ...flags]);
verify("tools/check-licenses.mjs", "--dist", "dist");
assert.ok(statSync(exe).mtimeMs >= statSync(join(root, "dist", "index.html")).mtimeMs, "Rebuild the desktop executable first");

// The MSI includes WiX UI code. Keep its exact source alongside the installers.
const wixName = "wix3-3.14.1-source.zip";
const wixSource = join(root, "artifacts", "licenses", wixName);
const wixURL = "https://codeload.github.com/wixtoolset/wix3/zip/b40e9a32c24033e11b77baf2c91a704382f898ed";
const wixSHA = "3cc4bdaca8070042a182675b047882211d042f35139efcb0eeac35eeb81bf9d3";
const notices = read(join(root, "tools/licenses/windows-installer-notices.txt"));
assert.ok(notices.includes(wixName) && notices.includes(wixSHA), "Review installer notices");
const cache = process.env.KMARK_WIX_SOURCE || wixSource;
let source;
if (existsSync(cache)) source = readFileSync(cache);
else {
  assert.ok(!process.env.KMARK_WIX_SOURCE, "Missing configured WiX source");
  const response = await fetch(wixURL, { signal: AbortSignal.timeout(120000) });
  assert.ok(response.ok, "WiX download failed: " + response.status);
  source = Buffer.from(await response.arrayBuffer());
}
assert.equal(sha256(source), wixSHA, "Wrong WiX source archive");
mkdirSync(join(root, "artifacts/licenses"), { recursive: true });
if (!existsSync(wixSource)) writeFileSync(wixSource, source);
assert.equal(sha256(readFileSync(wixSource)), wixSHA, "Review the cached WiX archive");
verify("tools/check-npm-licenses.mjs", "--graphviz-source", "artifacts/licenses");
const results = [
  { path: wixSource, name: wixName },
  { path: join(root, "artifacts/licenses/graphviz-14.1.1.tar.gz"), name: "graphviz-14.1.1.tar.gz" },
];

// Tauri inserts plain text into ANSI RTF. Escape syntax and use Unicode
// control words so names, punctuation and translated terms survive WiX.
function wixText(text) {
  return text.replace(/[\\{}]/gu, "\\$&").replace(/[^\x00-\x7f]/g, char => {
    const code = char.charCodeAt(0);
    return "\\u" + (code > 32767 ? code - 65536 : code) + "?";
  });
}
const dir = join(cargo, "windows-installers", "no-webview2");
const release = join(dir, target, "release");
mkdirSync(release, { recursive: true });
const license = read(join(root, "public/licenses/windows.txt"));
const terms = [license, read(join(root, "LICENSE")), notices].join("\n\n").replaceAll("\r\n", "\n");
for (const format of ["nsis", "msi"]) {
  copyFileSync(exe, join(release, "kmark.exe"));
  const licenseFile = join(dir, format + "-license.txt");
  writeFileSync(licenseFile, format === "msi" ? wixText(terms) : terms);
  // Apply the same no-download policy last, even with a release version override.
  const bundle = { licenseFile, windows: { webviewInstallMode: { type: "skip" } } };
  if (format === "nsis") {
    bundle.fileAssociations = [];
    bundle.windows.nsis = { installerHooks: "windows/markdown.nsh" };
  }
  run(["bundle", "--bundles", format, ...flags, "--config", JSON.stringify({ bundle })],
    { CARGO_TARGET_DIR: dir });
}

const nsis = read(join(release, "nsis/x64/installer.nsi"));
const wix = read(join(release, "wix/x64/main.wxs"));
verifyInstallerScripts(nsis, wix);
assert.match(nsis, /SetCompressor \/SOLID "zlib"/u);
assert.doesNotMatch(nsis, /!insertmacro APP_(?:UN)?ASSOCIATE/u);
assert.match(nsis, /markdown\.nsh/u);
assert.match(nsis, /!insertmacro MUI_PAGE_LICENSE/u);
assert.equal(read(join(release, "nsis/x64/license_file")).replace(/^\uFEFF/u, ""), terms);
assert.match(wix, /WixUILicenseRtf/u);
assert.ok(read(join(release, "wix/LICENSE.rtf")).includes(wixText(terms).replaceAll("\n", "\\par ")));

const prefix = "kmark_" + version + "_x64";
const packages = {
  nsis: join(release, "bundle/nsis", prefix + "-setup.exe"),
  msi: join(release, "bundle/msi", prefix + "_en-US.msi"),
};
verifyInstallers({ ...packages, release, exe, sidecar });
results.push(
  { path: packages.nsis, name: prefix + "-no-webview2-setup.exe" },
  { path: packages.msi, name: prefix + "-no-webview2.msi" },
);

// Recheck after packaging in case an older build used this directory concurrently.
mkdirSync(output, { recursive: true });
verifyWindowsOutput(readdirSync(output));
const checksums = [];
for (const { path, name } of results) {
  const destination = join(output, name);
  copyFileSync(path, destination);
  const sha = createHash("sha256").update(readFileSync(destination)).digest("hex");
  checksums.push(sha + "  " + name);
  console.log(name, statSync(destination).size, "bytes");
}
writeFileSync(join(output, "SHA256SUMS.txt"), checksums.join("\n") + "\n");
