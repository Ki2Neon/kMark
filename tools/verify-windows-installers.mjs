// Read the finished packages without running the installers or their custom actions.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const installed = join(process.env.ProgramFiles ?? "", "7-Zip", "7z.exe");
const seven = existsSync(installed) ? installed : "7z.exe";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const unpack = (...args) => execFileSync(seven, args, { maxBuffer: 128 * 1024 * 1024, windowsHide: true });

// Stream the large runtime directly to SHA-256. No extracted executable is launched.
async function checkRuntime(args, digest) {
  const hash = createHash("sha256");
  const child = spawn(seven, ["x", "-so", ...args], { stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
  const status = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  child.stdout.on("data", bytes => hash.update(bytes));
  assert.equal(await status, 0, "Unable to read embedded WebView2");
  assert.equal(hash.digest("hex"), digest, "Installer contains a different WebView2 runtime");
}

export async function verifyInstallers({ nsis, msi, runtime, release, exe, sidecar }) {
  const digest = runtime ? sha256(readFileSync(runtime)) : null;
  const base = readFileSync(exe);
  const marker = "__TAURI_BUNDLE_TYPE_VAR_UNK";
  const offset = base.indexOf(marker);
  assert.ok(offset >= 0 && offset === base.lastIndexOf(marker), "Review Tauri's bundle type marker");
  const cab = join(release, "kmark-payload.cab");
  writeFileSync(cab, unpack("x", "-tCompound", "-so", msi, "app.cab"));
  for (const [pkg, format, binary, companion, type] of [
    [nsis, [], "kmark.exe", "kmark-mcp.exe", "NSS"],
    [msi, ["-tCompound"], "Path", "Bin_kmark_mcp.exe", "MSI"],
  ]) {
    const lines = unpack("l", "-ba", ...format, pkg).toString("utf8").split(/\r?\n/u);
    const found = lines.filter(line => /webview2|microsoftedge/iu.test(line));
    assert.equal(found.length, digest ? 1 : 0, "Unexpected runtime in " + pkg);
    if (digest) {
      assert.match(found[0], /MicrosoftEdgeWebView2RuntimeInstaller\.exe$/iu);
      await checkRuntime([...format, pkg, "-r", "*WebView2*"], digest);
    }
    // Tauri changes only the three-byte bundle type between the two formats.
    base.write(type, offset + marker.length - 3, "ascii");
    const archive = pkg === msi ? cab : nsis;
    assert.equal(sha256(unpack("x", "-so", archive, binary)), sha256(base), "Wrong kMark in " + pkg);
    assert.equal(sha256(unpack("x", "-so", archive, companion)), sha256(readFileSync(sidecar)), "Wrong MCP in " + pkg);
  }
  console.log("Verified kMark, MCP and WebView2 payloads in both installers:", digest ?? "no runtime");
}
