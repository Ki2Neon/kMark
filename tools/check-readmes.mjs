// Read-only, offline checks for the documentation shipped with kMark.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const languages = {
  ja: "日本語", en: "English", "zh-CN": "简体中文", "zh-TW": "繁體中文", ko: "한국어",
  es: "Español", fr: "Français", de: "Deutsch", "pt-BR": "Português (Brasil)", ru: "Русский",
};
const fileName = lang => lang === "ja" ? "README.md" : `README.${lang}.md`;
const readmes = Object.keys(languages).map(fileName);
const overview = "docs/screenshots/overview.gif";
const screenshots = ["editor", "toolbar", "completion", "code", "table", "diagrams", "model", "paper", "ratio", "shortcuts", "help"]
  .map(name => `docs/screenshots/${name}.png`);
screenshots.unshift(overview);
const errors = new Set();
const documents = new Map();
const check = (condition, file, message) => {
  if (!condition) errors.add(`${file} — ${message}`);
};

// The guides contain sample file links inside both inline code and fences,
// including four-backtick Markdown examples with nested Mermaid fences.
function parseDocument(file) {
  if (documents.has(file)) return documents.get(file);
  const source = readFileSync(resolve(root, file), "utf8");
  const headings = new Set();
  const links = [];
  let fence;
  for (const line of source.split(/\r?\n/u)) {
    if (fence) {
      if (line.trim().startsWith(fence) && !line.trim().slice(fence.length).replaceAll(fence[0], "")) fence = undefined;
      continue;
    }
    fence = line.match(/^ {0,3}(`{3,}|~{3,})/u)?.[1];
    if (fence) continue;
    const title = line.match(/^#{1,6}\s+(.+)/u)?.[1];
    if (title) {
      const slug = title.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N} _-]/gu, "").replaceAll(" ", "-");
      let id = slug;
      for (let i = 1; headings.has(id); i++) id = `${slug}-${i}`;
      headings.add(id);
    }
    const text = line.replace(/`+[^\x60]*`+/gu, "");
    for (const [, image, label, href] of text.matchAll(/(!?)\[([^\]]*)\]\(([^)]+)\)/gu)) {
      links.push({ image: Boolean(image), label, href });
    }
  }
  check(!fence, file, "Unclosed fenced example");
  check(!/^(?:<<<<<<<|=======|>>>>>>>)/mu.test(source), file, "Unresolved merge conflict");
  const doc = { source, headings, links };
  documents.set(file, doc);
  return doc;
}

function checkLocalLink(file, href) {
  if (/^https?:\/\//iu.test(href)) return;
  const [path, fragment] = href.split("#").map(decodeURIComponent);
  const target = path ? relative(root, resolve(root, dirname(file), path)) : file;
  // Match exact file names on Windows too. GitHub Pages is case-sensitive.
  let current = root;
  for (const part of target.split(/[\\/]/u)) {
    if (isAbsolute(target) || part === ".." || !readdirSync(current).includes(part)) {
      errors.add(`${file} — Missing local target or incorrect case: ${href}`);
      return;
    }
    current = resolve(current, part);
  }
  if (fragment && target.endsWith(".md")) {
    check(parseDocument(target.split(sep).join("/")).headings.has(fragment), file, `Missing heading in ${href}`);
  }
}

// Walk GIF blocks so bytes in the compressed image data cannot masquerade
// as a second frame, a loop instruction or a trailer.
function isLoopingOverview(gif) {
  if (gif.length < 14 || gif.toString("ascii", 0, 6) !== "GIF89a") return false;
  const width = gif.readUInt16LE(6), height = gif.readUInt16LE(8);
  if (width < 1000 || !height || width <= height) return false;
  const paletteSize = flags => (flags & 0x80) ? 6 << (flags & 7) : 0;
  let pos = 13 + paletteSize(gif[10]);
  let frames = 0, loops = false;
  while (pos < gif.length) {
    const block = gif[pos++];
    if (block === 0x3b) return pos === gif.length && frames >= 2 && loops;
    if (block === 0x21) {
      const label = gif[pos++];
      if (label === 0xf9 && (gif[pos] !== 4 || gif[pos + 5] !== 0)) return false;
      if (label === 0xff && gif[pos] === 11 &&
          ["NETSCAPE2.0", "ANIMEXTS1.0"].includes(gif.toString("ascii", pos + 1, pos + 12))) {
        loops = gif.subarray(pos + 12, pos + 17).toString("hex") === "0301000000";
      }
    } else if (block === 0x2c && pos + 9 < gif.length) {
      const w = gif.readUInt16LE(pos + 4), h = gif.readUInt16LE(pos + 6);
      if (!w || !h || gif.readUInt16LE(pos) + w > width || gif.readUInt16LE(pos + 2) + h > height) return false;
      const local = paletteSize(gif[pos + 8]);
      if (!local && !paletteSize(gif[10])) return false;
      pos += 9 + local;
      const codeSize = gif[pos++];
      if (codeSize < 2 || codeSize > 8 || !gif[pos]) return false;
      // Encoders start each image with the LZW clear code, least significant bit first.
      const clear = 1 << codeSize;
      const second = gif[pos + (gif[pos] === 1 ? 3 : 2)];
      if (((gif[pos + 1] | (second << 8)) & (2 * clear - 1)) !== clear) return false;
      frames++;
    } else return false;
    // Both extension data and image data end in a zero-length sub-block.
    while (gif[pos]) pos += 1 + gif[pos];
    if (gif[pos++] !== 0) return false;
  }
  return false;
}

const actual = readdirSync(root).filter(name => /^README(?:\.[\w-]+)?\.md$/u.test(name));
check(actual.length === readmes.length, "README", `Expected ${readmes.length} languages, found ${actual.length}`);
const policyRoot = resolve(root, "public/licenses");
const notices = JSON.parse(readFileSync(resolve(policyRoot, "index.json"), "utf8")).files;
const policies = notices.filter(entry => entry.kind || entry.lang);
check(policies.length === 2 * readmes.length, "licenses", "Expected one terms and privacy notice per README");
const policyTypes = [
  { kind: "terms", hub: "TERMS_OF_USE.md", tokens: ["MIT", "kmark.txt", "rust.txt"] },
  { kind: "privacy", hub: "PRIVACY.md", tokens: ["GitHub Pages", "SmartScreen", "127.0.0.1", "MCP", "REST", "UTF-8"] },
];
const urls = text => text.match(/^https:\/\/\S+/gmu) ?? [];
// Match the edition shown before download and catch missing paragraphs in translations.
const paragraphsBySection = text => text.trim().split(/^\d+\. .+$/gmu).slice(1)
  .map(section => section.trim().split(/\r?\n\r?\n/u).filter(Boolean).length);
for (const [lang, name] of Object.entries(languages)) {
  const file = fileName(lang);
  check(actual.includes(file), file, "Missing translation");
  if (!actual.includes(file)) continue;
  const { source, links } = parseDocument(file);
  const intro = source.split(/^\[[^\]]+\]\(#|^`{3,}|^~{3,}/mu, 1)[0];
  check(links.find(link => link.image)?.href === overview && intro.includes(`](${overview})`),
    file, "The first image must be the overview GIF in the introduction");
  check(/\bA4\b/u.test(intro) && /\bB5\b/u.test(intro), file, "Mention both A4 and B5 in the introduction");
  for (const { kind, hub, tokens } of policyTypes) {
    const leaf = `${kind}-${lang}.txt`;
    const dst = "public/licenses/" + leaf;
    const entry = policies.find(item => item.file === leaf);
    check(entry?.kind === kind && entry.lang === lang && entry.title.startsWith(name + " · "), dst, "Wrong policy metadata");
    const index = parseDocument(hub);
    check(index.links.some(link => link.href === dst), hub, "Missing " + leaf);
    const edition = index.source.match(/^\d{4}-\d{2}-\d{2} · r\d+$/mu)?.[0];
    const content = readFileSync(resolve(policyRoot, leaf), "utf8");
    const reference = readFileSync(resolve(policyRoot, kind + "-en.txt"), "utf8");
    check(edition && content.split(/\r?\n/u)[1] === `${name} · ${edition} · Ki2Neon`, dst, "Incorrect language or edition");
    const headings = [...content.matchAll(/^(\d+)\. /gmu)].map(m => Number(m[1]));
    check(headings.length === 6 && headings.every((n, i) => n === i + 1), dst, "Wrong section order");
    const counts = paragraphsBySection(content);
    check(counts.every(n => n > 0) && counts.join() === paragraphsBySection(reference).join(),
      dst, "Review translated section lengths");
    check(JSON.stringify(urls(content)) === JSON.stringify(urls(reference)), dst, "Review external references");
    for (const token of ["GitHub Issues", "Microsoft", "WebView2", ...tokens]) check(content.includes(token), dst, "Missing " + token);
    if (kind === "terms") check(content.includes(`privacy-${lang}.txt`), dst, "Wrong privacy document");
  }
  check(!source.includes("with-webview2"), file, "Obsolete WebView2 offering");
  for (const token of ["no-webview2", ".deb", ".rpm"]) {
    check(source.includes("`" + token + "`"), file, "Missing installer choice " + token);
  }
  const bar = source.split(/\r?\n/u).find(line => line.includes("](README.md)")) ?? "";
  check((bar.match(/\]\(README[^)]*\)/gu) ?? []).length === readmes.length, file, "Incorrect language bar length");
  for (const [locale, label] of Object.entries(languages)) {
    check(bar.includes(`[${label}](${fileName(locale)})`), file, `Missing language link for ${label}`);
  }
  check(new Set(links.filter(link => link.href.startsWith("#")).map(link => link.href)).size >= 7, file,
    "Missing chapter links");
  const help = lang.startsWith("zh") ? "zh" : ["ja", "ko"].includes(lang) ? lang : "en";
  for (const href of [
    `public/licenses/terms-${lang}.txt`, `public/licenses/privacy-${lang}.txt`,
    "https://ki2neon.github.io/kMark/", "https://github.com/Ki2Neon/kMark/releases",
    `https://ki2neon.github.io/kMark/help.html?lang=${help}`, "docs/usage.md", "docs/development.md", "docs/ratio-example.md",
    "Manual/kmark-user-manual.md", "Manual/kmark-parameter-reference.md", "Manual/kmark-parameter-reference.md#旧記法からの移行",
    "docs/external-api-mcp.md", "docs/testing.md", "LICENSE", "THIRD-PARTY-NOTICES.md",
  ]) check(links.some(link => link.href === href), file, `Missing link: ${href}`);
  for (const path of screenshots) {
    const pictures = links.filter(link => link.image && link.href === path);
    check(pictures.length === 1 && pictures[0].label.trim().length > 0, file, `Expected one screenshot with alt text: ${path}`);
  }
  check(source.startsWith("# kMark"), file, `Missing kMark title for ${name}`);
}

for (const path of screenshots) {
  const file = resolve(root, path);
  checkLocalLink("README.md", path);
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
    errors.add(`Missing screenshot: ${path}`);
    continue;
  }
  if (path === overview) {
    check(isLoopingOverview(readFileSync(file)), path, "Expected a looping landscape GIF at least 1000 pixels wide");
    continue;
  }
  const png = readFileSync(file);
  check(png.length > 32 && png.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    && png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0, path, "Invalid PNG screenshot");
}

for (const file of ["TERMS_OF_USE.md", "PRIVACY.md", "THIRD-PARTY-NOTICES.md"]) parseDocument(file);
for (const directory of ["docs", "Manual"]) {
  for (const file of readdirSync(resolve(root, directory))) {
    if (file.endsWith(".md")) parseDocument(`${directory}/${file}`);
  }
}
for (const [file, { links }] of documents) {
  for (const { href } of links) {
    if (readmes.includes(file) && screenshots.includes(href)) continue;
    checkLocalLink(file, href);
  }
}
if (errors.size) {
  console.error([...errors].join("\n"));
  process.exitCode = 1;
} else {
  console.info(`Checked ${readmes.length} languages, ${screenshots.length} screenshots and links in ${documents.size} documents.`);
}
