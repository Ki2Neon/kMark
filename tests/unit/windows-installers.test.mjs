import assert from "node:assert/strict";
import { test } from "vitest";
import {
  verifyInstallerScripts, verifyMsiStrings, verifyPackageContents, verifyWindowsOutput,
} from "../../tools/verify-windows-installers.mjs";

const nsis = [
  '!define INSTALLWEBVIEW2MODE ""',
  '!define WEBVIEW2BOOTSTRAPPERPATH ""',
  '!define WEBVIEW2INSTALLERPATH ""',
  '!define MINIMUMWEBVIEW2VERSION ""',
  '  !if "${INSTALLWEBVIEW2MODE}" == "downloadBootstrapper"',
  '    NSISdl::download "https://example.invalid" "$TEMP\\MicrosoftEdgeWebview2Setup.exe"',
  "  !endif",
].join("\r\n");
const wix = '<File Source="C:\\target\\windows-installers\\no-webview2\\release\\kmark.exe"/>';
const listing = (...paths) => paths.map(path => "Path = " + path + "\r\nSize = 100\r\n").join("\r\n");

test("rejects legacy Windows files without changing the output inventory", () => {
  const current = ["kmark_1.0.0_x64-no-webview2-setup.exe", "kmark_1.0.0_x64-no-webview2.msi", "windows.txt"];
  verifyWindowsOutput(current);
  for (const old of ["kmark_1.0.0_x64-with-webview2-setup.exe", "KMARK_1.0.0_X64-WITH-WEBVIEW2.MSI",
    "webview2-terms.txt", "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"]) {
    const files = Object.freeze([...current, old]);
    assert.throws(() => verifyWindowsOutput(files), /obsolete WebView2/);
  }
});

test("permits inactive Tauri branches and blocks runtime installation, updates and downloads", () => {
  verifyInstallerScripts(nsis, wix);
  for (const key of ["INSTALLWEBVIEW2MODE", "WEBVIEW2BOOTSTRAPPERPATH", "WEBVIEW2INSTALLERPATH", "MINIMUMWEBVIEW2VERSION"]) {
    const definition = '!define ' + key + ' ""';
    assert.throws(() => verifyInstallerScripts(nsis.replace(definition, ""), wix), /NSIS setting/);
    assert.throws(() => verifyInstallerScripts(nsis.replace(definition, definition.replace('""', '"enabled"')), wix), /NSIS setting/);
  }
  assert.throws(() => verifyInstallerScripts(nsis + "\nNSISdl::download", wix), /action in NSIS/);
  for (const action of ["DownloadAndInvokeBootstrapper", "InvokeStandalone", "Invoke-WebRequest"]) {
    assert.throws(() => verifyInstallerScripts(nsis, wix + '<CustomAction Id="' + action + '"/>'), /action in WiX/);
    assert.throws(() => verifyMsiStrings("WixUIValidatePath" + action), /action in MSI/);
  }
  verifyMsiStrings("WixUIValidatePathWebView2 Runtime must already be installed");
  assert.throws(() => verifyMsiStrings(""), /Missing MSI/);
});

test("checks the EXE, MSI streams and enclosed cabinet independently", () => {
  const files = {
    nsis: ["kmark.exe", "kmark-mcp.exe", "$PLUGINSDIR\\System.dll", "$PLUGINSDIR\\nsis_tauri_utils.dll"],
    msi: ["!_StringData", "Binary.WixUIWixca", "Binary.WixUI_Bmp_Up", "app.cab"],
    cab: ["Path", "Bin_kmark_mcp.exe"],
  };
  for (const [format, paths] of Object.entries(files)) {
    verifyPackageContents(format, listing(...paths));
    assert.throws(() => verifyPackageContents(format, ""), /No archive entries/);
    for (const extra of ["MicrosoftEdgeWebView2Setup.exe", "Binary.MicrosoftEdgeWebView2RuntimeInstaller.exe",
      "runtime\\msedgewebview2.exe", "$PLUGINSDIR\\NSISdl.dll"]) {
      assert.throws(() => verifyPackageContents(format, listing(...paths, extra)), /Unexpected WebView2/);
    }
  }
  assert.throws(() => verifyPackageContents("nsis", listing(...files.nsis, "other.exe")), /NSIS payload/);
  assert.throws(() => verifyPackageContents("msi", listing(...files.msi, "Binary.Other")), /MSI binary/);
  assert.throws(() => verifyPackageContents("cab", listing(...files.cab, "Extra")), /MSI payload/);
});
