import { execSync } from "node:child_process";
import { buildTauriE2e, runTauriE2e } from "./run-tauri-e2e.mjs";

// This process owns the prerequisites. Standalone test commands still build from source.
const perf = process.argv.includes("--perf");
function run(command) {
  console.log(`\n> ${command}`);
  execSync(command, { stdio: "inherit" });
}

run("cargo fmt --all -- --check");
run("pnpm run build:wasm");
run("pnpm run typecheck");
run("pnpm run lint");
run("pnpm run check:contracts");
run("pnpm run check:docs");
run("pnpm run build:mcp-sidecar");
run("cargo clippy --workspace --all-targets");
run("cargo test --workspace");
run("pnpm exec vitest run --config vitest.unit.config.ts");
run("node tools/run-browser-tests.mjs");
run("pnpm run test:portable");

// Test the production bundle separately. WebDriver code belongs only in the E2E build.
run("pnpm run bundle:web");
run("node tests/help/handbook.mjs");
run("node tests/production/offline-syntax.mjs");
buildTauriE2e();
await runTauriE2e(["--smoke"]);
if (perf) {
  run("pnpm run measure:perf");
  await runTauriE2e(["--perf"]);
}
