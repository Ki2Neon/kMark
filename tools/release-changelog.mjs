import { execFileSync } from "node:child_process";

const RELEASE_CATEGORIES = new Set(["追加", "変更", "修正", "削除", "セキュリティ"]);

function readGit(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function readReleaseNotes(changelog, tag) {
  const sections = changelog.replaceAll("\r\n", "\n").split(/^## /mu);
  const releases = sections.filter((section) => section.split("\n", 1)[0] === tag);
  if (releases.length !== 1) {
    throw new Error(`CHANGELOG.md に ## ${tag} を1件記載してください。`);
  }

  const notes = releases[0].slice(tag.length + 1).trim();
  const groups = notes.split(/^### /mu);
  if (groups.length < 2 || groups.shift()?.trim()) {
    throw new Error(`## ${tag} の変更をカテゴリ見出しの下に記載してください。`);
  }

  const usedCategories = new Set();
  for (const group of groups) {
    const [category, ...items] = group.trim().split("\n");
    if (!RELEASE_CATEGORIES.has(category) || usedCategories.has(category)) {
      throw new Error(`## ${tag} のカテゴリ見出しを確認してください (${category})。`);
    }
    const entries = items.filter((line) => line.trim());
    if (entries.length === 0 || entries.some((line) => !/^[-*] \S/u.test(line))) {
      throw new Error(`### ${category} の変更を箇条書きで記載してください。`);
    }
    usedCategories.add(category);
  }
  return notes;
}

function run() {
  const push = process.argv[2] === "--push";
  const [tag, ...extra] = process.argv.slice(push ? 3 : 2);
  if (!/^v[0-9]+\.[0-9]+\.[0-9]+$/u.test(tag ?? "") || extra.length > 0) {
    throw new Error("使用方法: node tools/release-changelog.mjs [--push] vX.Y.Z");
  }

  const ref = `refs/tags/${tag}`;
  let tagObject;
  let changelog;
  try {
    tagObject = readGit("rev-parse", "--verify", ref);
    const commit = readGit("rev-parse", "--verify", `${tagObject}^{commit}`);
    changelog = readGit("show", `${commit}:CHANGELOG.md`);
  } catch {
    throw new Error(`${tag} の指すコミットから CHANGELOG.md を取得できません。`);
  }

  const notes = readReleaseNotes(changelog, tag);
  if (!push) {
    process.stdout.write(`${notes}\n`);
    return;
  }

  // Publish the validated object, including its annotation. Disable implicit pushes of other tags.
  execFileSync("git", ["push", "--no-follow-tags", "origin", `${tagObject}:${ref}`], { stdio: "inherit" });
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
