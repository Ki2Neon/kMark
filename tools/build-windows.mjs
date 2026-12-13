// One release binary, two installers per format. Separate Cargo output
// directories prevent Tauri from overwriting the first pair with the second.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { verifyInstallers } from "./verify-windows-installers.mjs";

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
const base = json(join(root, "src-tauri", "tauri.conf.json"));
const config = values.config ? resolve(values.config) : null;
const version = (config && json(config).version) || base.version;
assert.match(version, /^\d+\.\d+\.\d+$/);
const flags = ["--ci", ...(target ? ["--target", target] : []), ...(config ? ["--config", config] : [])];
const output = join(root, "artifacts", "windows");
const cargo = resolve(root, process.env.CARGO_TARGET_DIR || "target");
const exe = join(cargo, target, "release", "kmark.exe");
const env = { ...process.env, KMARK_MCP_TARGET: target || host };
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
for (const bundled of [false, true]) {
  const label = bundled ? "with-webview2" : "no-webview2";
  const dir = join(cargo, "windows-installers", label);
  const release = join(dir, target, "release");
  mkdirSync(release, { recursive: true });
  const license = read(join(root, "public/licenses", bundled ? "webview2-terms.txt" : "windows.txt"));
  const terms = [license, read(join(root, "LICENSE")), notices].join("\n\n").replaceAll("\r\n", "\n");
  for (const format of ["nsis", "msi"]) {
    copyFileSync(exe, join(release, "kmark.exe"));
    const licenseFile = join(dir, format + "-license.txt");
    writeFileSync(licenseFile, format === "msi" ? wixText(terms) : terms);
    const bundle = { licenseFile };
    if (format === "nsis") {
      bundle.fileAssociations = [];
      bundle.windows = { nsis: { installerHooks: "windows/markdown.nsh" } };
    }
    run(["bundle", "--bundles", format, ...flags,
      ...(bundled ? ["--config", join(root, "src-tauri", "tauri.webview2.conf.json")] : []),
      "--config", JSON.stringify({ bundle })], { CARGO_TARGET_DIR: dir });
  }

  const nsis = read(join(release, "nsis/x64/installer.nsi"));
  const wix = read(join(release, "wix/x64/main.wxs"));
  assert.match(nsis, /SetCompressor \/SOLID "zlib"/u);
  assert.doesNotMatch(nsis, /!insertmacro APP_(?:UN)?ASSOCIATE/u);
  assert.match(nsis, /markdown\.nsh/u);
  assert.match(nsis, /!insertmacro MUI_PAGE_LICENSE/u);
  assert.equal(read(join(release, "nsis/x64/license_file")).replace(/^\uFEFF/u, ""), terms);
  assert.match(wix, /WixUILicenseRtf/u);
  assert.ok(read(join(release, "wix/LICENSE.rtf")).includes(wixText(terms).replaceAll("\n", "\\par ")));
  const mode = nsis.match(/^!define INSTALLWEBVIEW2MODE "([^"]*)"/m)?.[1];
  assert.equal(mode, bundled ? "offlineInstaller" : "", "Wrong NSIS WebView2 mode");
  assert.doesNotMatch(wix, /DownloadAndInvokeBootstrapper|Invoke-WebRequest/i);
  assert.equal(wix.includes("InvokeStandalone"), bundled, "Wrong MSI WebView2 mode");
  const runtime = nsis.match(/^!define WEBVIEW2INSTALLERPATH "([^"]*)"/m)?.[1];
  if (bundled) {
    assert.ok(runtime && wix.includes("MicrosoftEdgeWebView2RuntimeInstaller.exe"));
    // PowerShell 7 can pass incompatible modules to Windows PowerShell 5.1.
    const powershell = join(process.env.SystemRoot, "System32/WindowsPowerShell/v1.0/powershell.exe");
    execFileSync(powershell, ["-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference = 'Stop'; $env:PSModulePath = $PSHOME + '\\Modules'; " +
      "$s = Get-AuthenticodeSignature -LiteralPath $env:KMARK_SIGNED_RUNTIME; " +
      "if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notlike 'CN=Microsoft Corporation,*') { throw 'Unverified WebView2 installer' }"],
    { env: { ...env, KMARK_SIGNED_RUNTIME: runtime }, windowsHide: true, stdio: "inherit" });
  } else assert.ok(!runtime);
  const prefix = "kmark_" + version + "_x64";
  const packages = {};
  for (const [folder, file, suffix] of [["nsis", "-setup.exe", "-setup.exe"], ["msi", "_en-US.msi", ".msi"]]) {
    const path = join(release, "bundle", folder, prefix + file);
    packages[folder] = path;
    const size = statSync(path).size;
    assert.ok(size > 0 && (!bundled || size > statSync(runtime).size * 0.8), "Installer payload size mismatch");
    results.push({ path, name: prefix + "-" + label + suffix });
  }
  await verifyInstallers({ ...packages, runtime, release, exe, sidecar });
}

// Publish the four local files only after validating both variants.
mkdirSync(output, { recursive: true });
const checksums = [];
for (const { path, name } of results) {
  const destination = join(output, name);
  copyFileSync(path, destination);
  const sha = createHash("sha256").update(readFileSync(destination)).digest("hex");
  checksums.push(sha + "  " + name);
  console.log(name, statSync(destination).size, "bytes");
}
writeFileSync(join(output, "SHA256SUMS.txt"), checksums.join("\n") + "\n");
