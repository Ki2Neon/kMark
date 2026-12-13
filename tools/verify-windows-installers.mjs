// Read the finished packages without running the installers or their custom actions.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const installed = join(process.env.ProgramFiles ?? "", "7-Zip", "7z.exe");
const seven = existsSync(installed) ? installed : "7z.exe";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const unpack = (...args) => execFileSync(seven, args, { maxBuffer: 128 * 1024 * 1024, windowsHide: true });

// Leave old releases untouched. Never publish a directory mixing the two policies.
export function verifyWindowsOutput(names) {
  const stale = names.filter(name => /with-webview2|webview2-terms\.txt|microsoftedge|msedgewebview2/iu.test(name));
  assert.equal(stale.length, 0, "Move obsolete WebView2 files out of artifacts/windows before packaging: " + stale.join(", "));
}

const downloader = /DownloadAndInvokeBootstrapper|InvokeStandalone|Invoke-WebRequest|NSISdl::download|MicrosoftEdgeWebView2(?:Setup|RuntimeInstaller\w*)\.exe/iu;

export function verifyInstallerScripts(nsis, wix) {
  // The NSIS template always contains inactive preprocessor branches. Verify
  // that no install, bootstrap or update branch can be selected.
  for (const key of ["INSTALLWEBVIEW2MODE", "WEBVIEW2BOOTSTRAPPERPATH", "WEBVIEW2INSTALLERPATH", "MINIMUMWEBVIEW2VERSION"]) {
    const definitions = nsis.match(new RegExp("^!define " + key + " .*", "gm"));
    assert.deepEqual(definitions, ['!define ' + key + ' ""'], "Expected empty NSIS setting " + key);
  }
  const active = nsis.replace(/^\s*!if "\$\{INSTALLWEBVIEW2MODE\}" == "(?:downloadBootstrapper|embedBootstrapper|offlineInstaller)"[\s\S]*?^\s*!endif/gmu, "");
  assert.doesNotMatch(active, downloader, "Unexpected WebView2 installer action in NSIS");
  // WiX source paths include the directory name "no-webview2".
  assert.doesNotMatch(wix, /MicrosoftEdgeWebView2|msedgewebview2\.exe|bootstrapper|InvokeStandalone|Invoke-WebRequest|WVRTINSTALLED/iu,
    "Unexpected WebView2 installer action in WiX");
}

export function verifyMsiStrings(strings) {
  assert.ok(strings.includes("WixUIValidatePath"), "Missing MSI action data");
  assert.ok(!downloader.test(strings), "Unexpected WebView2 installer action in MSI");
}

export function verifyPackageContents(format, listing) {
  const paths = [...listing.matchAll(/^Path = (.+)$/gmu)].map(match => match[1].replaceAll("\\", "/"));
  assert.ok(paths.length, "No archive entries reported for " + format);
  for (const path of paths) {
    assert.doesNotMatch(path, /webview2|microsoftedge|bootstrapper|nsisdl\.dll/iu, "Unexpected WebView2 component in " + format);
  }
  if (format === "msi") {
    // Inspect the compound streams as well as the files inside app.cab.
    assert.deepEqual(paths.filter(path => /\.cab$/iu.test(path)), ["app.cab"]);
    for (const path of paths.filter(path => /^Binary\./iu.test(path))) {
      assert.match(path, /^Binary\.WixUI(?:Wixca|_Bmp_(?:Up|New|Banner|Dialog)|_Ico_(?:Info|Exclam))$/u,
        "Unreviewed MSI binary " + path);
    }
  } else if (format === "cab") {
    assert.deepEqual(paths.sort(), ["Bin_kmark_mcp.exe", "Path"], "Unexpected MSI payload");
  } else {
    assert.equal(format, "nsis");
    const payload = paths.filter(path => !/^\$PLUGINSDIR\/(?:(?:LangDLL|nsDialogs|StartMenu|System|nsis_tauri_utils)\.dll|modern-wizard\.bmp)$/iu.test(path));
    // 7-Zip versions differ on whether the NSIS WriteUninstaller output
    // appears as a file. Match the exact root path at most once.
    const expected = ["kmark-mcp.exe", "kmark.exe"];
    if (payload.includes("uninstall.exe")) expected.push("uninstall.exe");
    assert.deepEqual(payload.sort(), expected, "Unexpected NSIS payload");
  }
}

export function verifyInstallers({ nsis, msi, release, exe, sidecar }) {
  const base = readFileSync(exe);
  const marker = "__TAURI_BUNDLE_TYPE_VAR_UNK";
  const offset = base.indexOf(marker);
  assert.ok(offset >= 0 && offset === base.lastIndexOf(marker), "Review Tauri's bundle type marker");
  const cab = join(release, "kmark-payload.cab");
  const list = (...args) => unpack("l", "-slt", "-ba", ...args).toString("utf8");
  verifyPackageContents("nsis", list(nsis));
  verifyPackageContents("msi", list("-tCompound", msi));
  verifyMsiStrings(unpack("x", "-tCompound", "-so", msi, "!_StringData").toString("latin1"));
  writeFileSync(cab, unpack("x", "-tCompound", "-so", msi, "app.cab"));
  verifyPackageContents("cab", list(cab));
  for (const [archive, binary, companion, type] of [
    [nsis, "kmark.exe", "kmark-mcp.exe", "NSS"],
    [cab, "Path", "Bin_kmark_mcp.exe", "MSI"],
  ]) {
    // Tauri changes only the three-byte bundle type between the two formats.
    base.write(type, offset + marker.length - 3, "ascii");
    assert.equal(sha256(unpack("x", "-so", archive, binary)), sha256(base), "Wrong kMark in " + archive);
    assert.equal(sha256(unpack("x", "-so", archive, companion)), sha256(readFileSync(sidecar)), "Wrong MCP in " + archive);
  }
  console.log("Verified kMark and MCP in both installers without a WebView2 runtime or bootstrapper.");
}
