import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const stable = /^v(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/u;

function localTag(root) {
  // Limit Git to this checkout, even for source archives unpacked inside another repository.
  const git = spawnSync("git", [
    "--git-dir=.git", "tag", "--merged", "HEAD", "--sort=-version:refname", "--list", "v*",
  ], { cwd: root, encoding: "utf8", windowsHide: true });
  if (git.status === 0) {
    const tag = git.stdout.split(/\r?\n/u).find(name => stable.test(name));
    if (tag) return tag;
  }
  const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
  for (const [, name] of changelog.matchAll(/^## (\S+)$/gmu)) {
    if (stable.test(name)) return name;
  }
}

// CI supplies its verified tag even when the checkout is shallow.
export function desktopRelease(root, verifiedTag = process.env.KMARK_RELEASE_TAG) {
  const tag = verifiedTag || localTag(root);
  if (!stable.test(tag)) throw new Error("Expected a kMark release tag in the form vX.Y.Z");
  const version = tag.slice(1);
  return { tag, version, config: ["--config", JSON.stringify({ version })] };
}
