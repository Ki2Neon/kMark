import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { desktopRelease } from "../../tools/tauri-version.mjs";

test("desktop builds follow the highest reachable stable version, including commits after the tag", { timeout: 20_000 }, ({ onTestFinished }) => {
  const repo = mkdtempDisposableSync(join(tmpdir(), "kmark-version-"));
  onTestFinished(() => repo.remove());
  const git = (...args) => execFileSync("git", args, { cwd: repo.path, encoding: "utf8" }).trim();
  const commit = () => git("-c", "user.name=kMark", "-c", "user.email=test@example.invalid",
    "commit", "--quiet", "--allow-empty", "--no-gpg-sign", "-m", "test");
  git("init", "--quiet");
  commit();
  for (const tag of ["v0.2.9", "v0.2.10", "v0.3.0-rc1", "v1.02.0", "v1.0.0.0"]) git("tag", "--no-sign", tag);
  commit();
  const revision = git("rev-parse", "HEAD");
  commit();
  git("tag", "--no-sign", "v1.0.0");
  git("checkout", "--quiet", "--detach", revision);
  assert.deepEqual(desktopRelease(repo.path, ""), {
    tag: "v0.2.10", version: "0.2.10", config: ["--config", '{"version":"0.2.10"}'],
  });
});

test("CI uses its verified tag and archives without Git tags use the first stable changelog entry", ({ onTestFinished }) => {
  const archive = mkdtempDisposableSync(join(tmpdir(), "kmark-archive-"));
  onTestFinished(() => archive.remove());
  writeFileSync(join(archive.path, "CHANGELOG.md"), "## Unreleased\r\n## v0.4.0-rc1\r\n## v0.3.1\r\n## v0.3.0\r\n");
  assert.equal(desktopRelease(archive.path, "").tag, "v0.3.1");
  assert.equal(desktopRelease(archive.path, "v0.2.1").version, "0.2.1");
  assert.throws(() => desktopRelease(archive.path, "v0.3.1-beta"), /release tag/);
});
