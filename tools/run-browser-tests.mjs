import { fork, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const idleLimit = 5 * 60_000;

// Only reporter events count as progress. Repeated console output must not hide a stall.
export function watchProgress(child, onStall) {
  const pending = new Map();
  let lastEvent = null;
  const timer = setTimeout(() => onStall({
    pid: child.pid,
    idleMs: idleLimit,
    lastEvent,
    pending: [...pending.values()],
  }), idleLimit);

  function progress(event) {
    if (event?.type !== "kmark-browser") return;
    const { file, phase, test } = event;
    lastEvent = { at: new Date().toISOString(), file, phase, test };
    if (phase === "end") pending.delete(file);
    else pending.set(file, lastEvent);
    timer.refresh();
  }
  child.on("message", progress);
  return () => {
    clearTimeout(timer);
    child.off("message", progress);
  };
}

// The runner and Chromium belong to this invocation, never terminate by executable name.
function terminate(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    const result = spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true, timeout: 10_000,
    });
    if (result.status !== 0) child.kill("SIGKILL");
  } else {
    try { process.kill(-child.pid, "SIGKILL"); }
    catch (error) { if (error.code !== "ESRCH") throw error; }
  }
}

if (import.meta.main ?? (process.argv[1] === import.meta.filename)) {
  const child = fork(resolve("node_modules/vitest/vitest.mjs"), [
    "run", "--config", "vitest.browser.config.ts", ...process.argv.slice(2),
  ], { detached: process.platform !== "win32" });
  const stop = watchProgress(child, snapshot => {
    const path = resolve("artifacts/browser", `stall-${Date.now()}.json`);
    process.exitCode = 1;
    try {
      mkdirSync(resolve("artifacts/browser"), { recursive: true });
      writeFileSync(path, JSON.stringify(snapshot, null, 2) + "\n");
      console.error("Browser tests made no progress for 5 minutes. Diagnostics:", path);
    } finally {
      terminate(child);
    }
  });
  const interrupt = () => {
    process.exitCode = 1;
    terminate(child);
  };
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", interrupt);
  child.once("close", status => {
    stop();
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
    process.exitCode ||= status ?? 1;
  });
}
