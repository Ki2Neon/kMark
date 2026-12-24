import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";

const targetDir = resolve("target", "e2e");
const binary = resolve(targetDir, "debug", process.platform === "win32" ? "kmark.exe" : "kmark");
const environment = { ...process.env, VITE_KMARK_E2E: "1", CARGO_TARGET_DIR: targetDir };

// Commands are fixed here. All workspace paths are passed through the environment.
function run(command, env = process.env) {
  const result = spawnSync(command, { env, shell: true, stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

// Build only after this invocation has prepared WASM and the shared host sidecar.
export function buildTauriE2e() {
  const build = "pnpm exec tauri build --debug --no-bundle --features e2e --config src-tauri/tauri.e2e.conf.json";
  if (run(build, environment) !== 0) throw new Error("Tauri E2E build failed");
}

// Each suite starts with its own temporary workspace, even when sharing the binary.
export async function runTauriE2e(args) {
  const smoke = args.includes("--smoke");
  const perf = args.includes("--perf");
  const memoOnly = args.includes("--memo");
  const portableOnly = args.includes("--portable");
  const presenterOnly = args.includes("--presenter");
  const runStandard = !memoOnly && !portableOnly && !presenterOnly;
  const runAll = runStandard && !smoke && !perf;
  const wdio = "pnpm exec wdio run wdio.conf.mjs";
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

    const configured = run(wdio, { ...testEnvironment, KMARK_E2E_MEMO_PHASE: "configure" });
    if (configured !== 0) return configured;
    return run(wdio, { ...testEnvironment, KMARK_E2E_MEMO_PHASE: "verify" });
  }

  let status = 1;
  try {
    const suite = perf ? "pnpm exec wdio run tests/perf/wdio.perf.conf.mjs" : smoke ? wdio + " --suite smoke" : wdio;
    const standardStatus = runStandard ? run(suite, testEnvironment) : 0;
    const memoStatus = runAll || memoOnly ? runMemoWorkflow() : 0;
    const portableStatus = runAll || portableOnly
      ? run(wdio, {
          ...testEnvironment, KMARK_E2E_PORTABLE_EXPORT: "1",
        })
      : 0;
    const presenterStatus = runAll || presenterOnly
      ? run(wdio, {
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
  if (status !== 0) throw new Error(`WebdriverIO exited with code ${status}`);
}

if (import.meta.main ?? (process.argv[1] === import.meta.filename)) {
  for (const name of ["build:mcp-sidecar", "build:wasm", "typecheck", "check:licenses"]) {
    if (run("pnpm run " + name) !== 0) process.exit(1);
  }
  buildTauriE2e();
  await runTauriE2e(process.argv.slice(2));
}
