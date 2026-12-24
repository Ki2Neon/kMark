# Test architecture

## Architecture Core

| Layer | Runner | Boundary and responsibility |
| --- | --- | --- |
| Rust Core | `cargo test` | `kmark-core` and `kmark-application`: documents, UTF-16 mutations, revision checks, dirty state, section patches, stale Preview rejection and error propagation. No WebView or Tauri dependency. |
| Frontend Unit | Vitest in Node | TypeScript state, mapping, policy, adapter helpers and the Rust kMark parser. The command builds WASM from source and binds the parser before loading tests. No DOM assertions. |
| Browser Integration | Vitest Browser with Playwright Chromium | React DOM, A4 physical pagination and print, layout, Worker, current-source WASM, Mermaid and local PlantUML renderer. No Tauri command mock is used as evidence of desktop integration. |
| Performance | Separate Vitest Browser suite | Browser/WASM/renderer timings and node counts. Records measurements; no fixed-time functional pass criterion. |

The Rust Core owns canonical document and revision rules. The WASM and desktop crates adapt that Core to their runtime. A Browser test selects the smallest observable rendering boundary; Core correctness is asserted natively rather than repeated through every adapter.

## Tauri Adapter

WebdriverIO with `@wdio/tauri-service` starts the actual Tauri binary and Windows WebView2. The E2E suite follows UI action → React → `invoke` → Rust command → Application/Core → filesystem → IPC result → React DOM. The build uses `target/e2e` to avoid locking an application started by `tauri dev`. The service uses a dedicated temporary workspace. The E2E build requires `KMARK_E2E_DATA_DIR` and stores application state there; WebView2 also uses a temporary data folder. The `e2e` Cargo feature exposes a read-only diagnostic snapshot only in that build. It must never expose a state mutation command.

The Windows E2E build enables WebView2 focus emulation for the main window so that a background desktop session can run CodeMirror tests. DOM focus, selection and keyboard handling still run in WebView2. The embedded driver omits the click count, so the mid-value click uses a single-click mouse event at the rendered text coordinates. Chromium also tests native pointer input.

No real Tauri E2E test may mock IPC, desktop Rust, or filesystem. Browser tests may stub their outer platform boundary when that boundary is unrelated to the behavior under test.

## Commands

| Command | Scope |
| --- | --- |
| `pnpm test` | Daily fast Rust Core + TypeScript Unit |
| `pnpm test:unit` | `cargo test` for Core/Application, then Vitest Unit |
| `pnpm test:browser` | Fresh WASM build, then Vitest Browser functional suite |
| `pnpm check:docs` | README navigation, local screenshots, document links, the generated parameter reference and the code language catalogue |
| `pnpm test:handbook` | Build the app and test both pages together with external traffic blocked in Chromium |
| `pnpm test:tauri` | E2E-feature Tauri build, then real desktop critical path |
| `pnpm test:tauri --memo` | Hidden WebView2 memo setup and restart, shared file history across concurrent launches, preview, rename and retention limits |
| `pnpm test:tauri --portable` | Hidden WebView2 export through the file menu, cancel, confirm missing assets and save to an isolated destination |
| `pnpm test:tauri --presenter` | Hidden WebView2 presentation, private comments, zoom, laser, video, navigation, timer, live edits, saved layout and independent preview window lifecycle |
| `pnpm test:portable` | Render and save with the Rust exporter, move the HTML, then check offline media, diagrams, 3D controls and attachment bytes in a new browser context |
| `pnpm check:licenses` | Verify the reviewed package versions, grammar data, diagram assets and local notices. Use `node tools/check-licenses.mjs --dist dist` to check a built distribution. |
| `node tests/production/offline-syntax.mjs` | Load the 308 languages from the built worker and kMark parser with all non-local requests blocked. Run after a web build. |
| `pnpm test:perf` | Fresh WASM build, then Node and headless Browser performance measurements |
| `pnpm build:web && node tests/perf/code-startup.mjs` | Cold editor startup, lazy syntax worker assets, 100 TypeScript blocks, typing latency and renderer JavaScript heap in a fresh Chromium profile with external requests blocked |
| `pnpm test:perf:tauri` | E2E-feature desktop build, then WebView2/IPC performance measurements |
| `pnpm test:ci` | Local release checks on Windows including formatting, typecheck, lint, contracts, docs, Clippy, Rust workspace, Unit, Browser, portable export, production handbook and syntax, Tauri smoke |
| `pnpm test:all` | Functional, Browser performance and Tauri performance suites |

Windows requires Rust stable with `wasm32-unknown-unknown`, `wasm-pack`, Node 24, pnpm 10, Microsoft Edge WebView2 Runtime and the Tauri Windows build prerequisites. Install dependencies with `pnpm install --frozen-lockfile` and Chromium with `pnpm exec playwright install chromium`. Browser or desktop driver launch failures fail the run.

Standalone `test:browser` builds WASM from the checked-out Rust source. Each aggregate run builds WASM and the host MCP sidecar once. The production checks use `dist/`. The E2E build enables WebDriver only in `target/e2e/frontend/`. Smoke and performance runs share a binary and use separate temporary workspaces.

## Choose a test layer

| Failure origin | First regression test | Escalate when |
| --- | --- | --- |
| Rust algorithm, document, revision, patch | Rust Native | An adapter may change the outcome |
| Pure TS state, DTO or policy | Vitest Unit | DOM behavior is relevant |
| React DOM, CSS, layout, scroll | Vitest Browser | Desktop-only behavior is relevant |
| Worker, WASM, PlantUML, SVG | Vitest Browser | Real IPC is relevant |
| Tauri IPC, filesystem, desktop workflow | WebdriverIO Tauri | Keep a narrower Core test for the root cause |

Add shared source fixtures under `tests/fixtures/documents`; deterministic generators belong under `tests/fixtures/generators`. Tests needing filesystem state copy fixtures into their own temporary directory. Do not use a user's document or config directory.
Desktop save assertions compare the Rust draft's canonical LF content with the saved file after line-ending normalization, and verify the draft's `lineEnding` DTO separately.

## Debug workflow

1. Reproduce the bug. Pick the lowest layer that can observe the root cause.
2. Add a regression test and confirm it fails before editing product code.
3. Inspect failure artifacts and correlate session ID, operation ID and revision across frontend log, IPC, Rust log and diagnostic state.
4. Fix the owning layer; do not mask a backend bug with a frontend workaround.
5. Rerun the regression and nearby unit tests. Run Browser tests for DOM, Worker or WASM changes; run real Tauri E2E for IPC or filesystem changes.
6. Run relevant static checks (`cargo fmt --check`, Clippy, typecheck and lint). A single narrow passing test does not close the investigation.

Use state/revision-based waits with a bounded timeout and a diagnostic error. Functional tests must not synchronize through arbitrary sleeps. The two-frame boundary in a benchmark is a named measurement point, not a readiness condition.

## Failure artifacts

Browser tests save screenshots, frontend logs, state, machine-readable results and Playwright traces on failure under `artifacts/browser/`. Desktop E2E writes artifacts below `artifacts/tauri/<test-name>/`, including screenshots, frontend and backend logs, a read-only state snapshot and machine-readable results. Inspect `state.json` with `frontend.log` and `backend.log` before rerunning. Keep the original evidence locally. Git excludes `artifacts/`.

The functional browser runner logs file starts and completions. An independent Node process tracks Vitest file and case events from startup through shutdown. After five minutes without progress it writes `artifacts/browser/stall-<timestamp>.json`, terminates the test process tree and exits with an error. Inspect `lastEvent` and `pending` to distinguish files awaiting collection from running tests. A pending file alone does not establish the cause of a hang.

Performance output belongs under `artifacts/perf/`. Browser timings describe headless Chromium with the Browser adapter. They do not measure WebView2, desktop Rust or real IPC. The Tauri benchmark has a separate result file and label. No benchmark timing currently fails a PR by crossing an absolute threshold.

Metric boundaries: `initialCommitMs` / `updateCommitMs` measure synchronous React `flushSync` render and effects; `initialPaginationReadyMs` / `updatePaginationReadyMs` measure through the physical-page DOM commit, including the scheduled pagination delay. `a4-one-source-overflow` separately measures direct Browser pagination for one source page that produces at least 20 or 200 physical pages. `scrollHeightReadMs` measures the A4 viewport `scrollHeight` read, which does not guarantee a forced layout; `updateTwoFramesMs` measures through two animation frames. `wasmInitialMs` / `wasmEditMs` measure the Rust WASM Markdown-to-HTML call; `plantumlInitialMs` / `plantumlUpdateMs` include local `@plantuml/core` SVG rendering and finalization. Tauri `editToRustRevisionMs` and `editToPreviewDomMs` begin at the WebDriver edit command and include driver overhead through the observed state or DOM condition. These values are not interchangeable.

## Local verification and release

Run `pnpm test:ci` on the release revision before pushing the tag. Use `pnpm test:all` for a single run that also measures performance. No push hook, branch workflow, PR workflow or scheduled job runs these checks. The [release workflow](../.github/workflows/release.yml) builds and verifies the distribution for a version tag, publishes all desktop bundles and deploys the matching Web build to GitHub Pages. Manual dispatch is reserved for release recovery.

The four runners are intentional: Rust `cargo test`, Vitest Unit, Vitest Browser with Playwright, and WebdriverIO Tauri. Do not add a second Browser control harness or a custom CDP launcher.
