import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";

const smoke = process.argv.includes("--smoke");
const perf = process.argv.includes("--perf");
const memoOnly = process.argv.includes("--memo");
const portableOnly = process.argv.includes("--portable");
const presenterOnly = process.argv.includes("--presenter");
const runStandard = !memoOnly && !portableOnly && !presenterOnly;
const runAll = runStandard && !smoke && !perf;
const targetDir = resolve("target", "e2e");
const binary = resolve(targetDir, "debug", process.platform === "win32" ? "kmark.exe" : "kmark");
const environment = { ...process.env, VITE_KMARK_E2E: "1", CARGO_TARGET_DIR: targetDir };

function run(args, env = process.env) {
  const result = spawnSync("pnpm", args, {
    cwd: process.cwd(),
    env,
    shell: process.platform === "win32",
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

// Build the sidecar in the shared Cargo cache; isolate the desktop executable from tauri dev.
if (run(["run", "build:mcp-sidecar"]) !== 0) process.exit(1);
// Tauri's E2E beforeBuildCommand builds fresh WASM and Vite frontend.
if (run([
  "exec", "tauri", "build", "--debug", "--no-bundle", "--features", "e2e",
  "--config", "src-tauri/tauri.e2e.conf.json",
], environment) !== 0) process.exit(1);

const runRoot = mkdtempSync(join(tmpdir(), "kmark-e2e-"));
const testEnvironment = {
  ...process.env,
  KMARK_E2E_APP_BINARY: binary,
  KMARK_E2E_RUN_ROOT: runRoot,
};

function runMemoWorkflow() {
  const stateDirectory = join(runRoot, "memo-app-config", "state");
  const memoDirectory = join(runRoot, "memos");
  mkdirSync(stateDirectory, { recursive: true });
  mkdirSync(memoDirectory);
  writeFileSync(join(stateDirectory, "editor-preferences.json"), JSON.stringify({
    appFontId: "Aptos",
    editFontId: "Iosevka Term",
    editFontSizePx: 15,
    multiCursorModifier: "alt",
    showLineNumbers: false,
    startupEditMode: "blank",
    windowsStartupTrayResidentEnabled: false,
    memoDirectory,
  }));

  const args = ["exec", "wdio", "run", "wdio.conf.mjs"];
  const configured = run(args, { ...testEnvironment, KMARK_E2E_MEMO_PHASE: "configure" });
  if (configured !== 0) return configured;
  return run(args, { ...testEnvironment, KMARK_E2E_MEMO_PHASE: "verify" });
}

let status = 1;
try {
  const standardStatus = runStandard ? run([
    "exec", "wdio", "run",
    perf ? "tests/perf/wdio.perf.conf.mjs" : "wdio.conf.mjs",
    ...(smoke ? ["--suite", "smoke"] : []),
  ], testEnvironment) : 0;
  const memoStatus = runAll || memoOnly ? runMemoWorkflow() : 0;
  const portableStatus = runAll || portableOnly
    ? run(["exec", "wdio", "run", "wdio.conf.mjs"], {
        ...testEnvironment, KMARK_E2E_PORTABLE_EXPORT: "1",
      })
    : 0;
  const presenterStatus = runAll || presenterOnly
    ? run(["exec", "wdio", "run", "wdio.conf.mjs"], {
        ...testEnvironment, KMARK_E2E_PRESENTER: "1",
      })
    : 0;
  status = standardStatus || memoStatus || portableStatus || presenterStatus;
} finally {
  const realTmp = realpathSync(tmpdir());
  const realRunRoot = realpathSync(runRoot);
  if (!basename(realRunRoot).startsWith("kmark-e2e-") || !realRunRoot.startsWith(`${realTmp}${sep}`)) {
    throw new Error(`Refusing E2E workspace cleanup outside temporary directory: ${realRunRoot}`);
  }
  const cleanupDeadline = Date.now() + 60_000;
  while (existsSync(realRunRoot)) {
    try {
      rmSync(realRunRoot, { recursive: true, force: false });
    } catch (error) {
      if (!new Set(["EPERM", "EBUSY", "ENOTEMPTY", "EACCES"]).has(error?.code) || Date.now() >= cleanupDeadline) {
        throw new Error(`E2E workspace cleanup failed: ${realRunRoot}`, { cause: error });
      }
      // WebView2 may release its user-data files after the WebDriver process exits.
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
    }
  }
  if (existsSync(realRunRoot)) throw new Error(`E2E workspace cleanup failed: ${realRunRoot}`);
}
if (status !== 0) process.exit(status);
