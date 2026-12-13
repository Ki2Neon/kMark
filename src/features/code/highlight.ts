import { getCodeGrammarRevision, getCodePreferences } from "./preferences";
import { findCodeLanguage, type CodeLanguage } from "./registry";
import { MAX_CODE_CHARS, type CodeToken, type TokenKind, type TokenRequest, type TokenResponse } from "./tokens";

type Job = {
  readonly input: TokenRequest;
  readonly key: string;
  readonly finish: (tokens: readonly CodeToken[]) => void;
};
const ready = new Map<string, readonly CodeToken[]>();
const pending = new Map<string, Promise<readonly CodeToken[]>>();
const queue: Job[] = [];
let weight = 0;
let revision = -1;
let current: Job | undefined;
let worker: Worker | undefined;
let isolatedLanguage: string | undefined;
let timeout: number | undefined;
const loaded = new Set<string>();
const disabled = new Set<string>();

function dispose() {
  window.clearTimeout(timeout);
  worker?.terminate();
  worker = undefined;
  isolatedLanguage = undefined;
  loaded.clear();
}

function complete(job: Job, tokens: readonly CodeToken[], failed = false) {
  if (current !== job) return;
  window.clearTimeout(timeout);
  pending.delete(job.key);
  current = undefined;
  if (failed && job.input.grammar) disabled.add(job.input.language);
  // Bound source and token memory, including large, rapidly edited documents.
  ready.set(job.key, tokens);
  weight += job.key.length + tokens.length * 24;
  while (ready.size > 128 || weight > 2_000_000) {
    const [key, marks] = ready.entries().next().value!;
    weight -= key.length + marks.length * 24;
    ready.delete(key);
  }
  job.finish(tokens);
  pump();
}

const parameterColors = {
  boundary: "punctuation", marker: "keyword", group: "type", key: "variable", separator: "operator",
  delimiter: "punctuation", comment: "comment", string: "string", boolean: "keyword", enum: "string",
  identifier: "variable", number: "number", unit: "type", color: "string", value: "string",
} as const satisfies Record<string, TokenKind>;

// Only one job is in flight, so a timeout never includes queueing time.
// Imported TextMate rules never run on the UI thread or in a built-in grammar's registry.
function pump() {
  if (current) return;
  const job = queue.shift();
  if (!job) return;
  current = job;
  const { input } = job;
  if (disabled.has(input.language)) return complete(job, []);
  if (input.language === "kmark") {
    void import("../kmark-completion/core/kmarkHighlight").then(({ highlightKmarkSource }) => {
      const spans = highlightKmarkSource(input.source, "kmark");
      complete(job, spans.map(({ from, to, kind }) => [from, to, parameterColors[kind]]));
    }).catch(() => complete(job, [], true));
    return;
  }
  const fail = () => {
    if (current !== job) return;
    dispose();
    complete(job, [], true);
  };
  try {
    const isolated = input.grammar ? input.language : undefined;
    if (isolatedLanguage !== isolated || (loaded.size >= 32 && !loaded.has(input.language))) dispose();
    isolatedLanguage = isolated;
    const thread = worker ??= new Worker(new URL("./highlightWorker.ts", import.meta.url), {
      type: "module", name: "kmark-code",
    });
    loaded.add(input.language);
    thread.onmessage = ({ data }: MessageEvent<TokenResponse>) => {
      if (worker !== thread || current !== job) return;
      if (input.grammar && data.failed) dispose();
      complete(job, data.tokens, data.failed);
    };
    thread.onerror = fail;
    thread.onmessageerror = fail;
    timeout = window.setTimeout(fail, input.grammar ? 2500 : 12000);
    thread.postMessage(input);
  } catch {
    fail();
  }
}

function resetIfNeeded() {
  const next = getCodeGrammarRevision();
  if (revision === next) return;
  revision = next;
  dispose();
  ready.clear();
  weight = 0;
  pending.clear();
  disabled.clear();
  current?.finish([]);
  current = undefined;
  for (const stale of queue.splice(0)) stale.finish([]);
}

function request(language: CodeLanguage, source: string): Promise<readonly CodeToken[]> {
  resetIfNeeded();
  const key = language.id + "\0" + source;
  const cached = ready.get(key);
  if (cached) {
    ready.delete(key);
    ready.set(key, cached);
    return Promise.resolve(cached);
  }
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  const input: TokenRequest = {
    source, language: language.id,
    cmName: language.engine === "codemirror" ? language.cm?.name : undefined,
    grammar: language.engine === "custom"
      ? getCodePreferences().grammars.find(g => g.id === language.id && g.enabled)?.grammar : undefined,
  };
  const promise = new Promise<readonly CodeToken[]>(finish => queue.push({ input, key, finish }));
  pending.set(key, promise);
  pump();
  return promise;
}

/** Editor and preview share the same immutable offsets for identical source.
 * Unknown languages and impractically large inputs stay plain and editable. */
export async function codeTokens(label: string, source: string): Promise<readonly CodeToken[]> {
  const language = findCodeLanguage(label);
  if (!language || !source || source.length > MAX_CODE_CHARS) return [];
  const lines = source.split("\n");
  if (lines.length > 20000 || lines.some(line => line.length > 32768)) return [];
  return request(language, source);
}

function textRuns(element: Element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const runs: { until: number; wrapper: Element | null }[] = [];
  let until = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (!length) continue;
    until += length;
    runs.push({ until, wrapper: node.parentElement?.closest(".kmark-inline") ?? null });
  }
  return runs;
}

/** Rebuild from text nodes, never from grammar-generated HTML. Both the line
 * ending and cloned inline formatting belong to the same physical line. */
function paint(element: Element, source: string, tokens: readonly CodeToken[]) {
  const runs = textRuns(element);
  const output = document.createDocumentFragment();
  let pos = 0, run = 0, token = 0;
  while (pos < source.length) {
    const line = document.createElement("span");
    line.className = "kmark-code-line";
    const lf = source.indexOf("\n", pos);
    const end = lf < 0 ? source.length : lf + 1;
    while (pos < end) {
      const { until, wrapper } = runs[run];
      const part = wrapper ? wrapper.cloneNode(false) as Element : line;
      const segmentEnd = Math.min(end, until);
      while (pos < segmentEnd) {
        while (token < tokens.length && tokens[token][1] <= pos) token++;
        const mark = tokens[token];
        if (!mark || mark[0] > pos) {
          const next = mark ? Math.min(mark[0], segmentEnd) : segmentEnd;
          part.append(source.slice(pos, next));
          pos = next;
        } else {
          const next = Math.min(segmentEnd, mark[1]);
          const span = document.createElement("span");
          span.className = "kmark-code-" + mark[2];
          span.textContent = source.slice(pos, next);
          part.append(span);
          pos = next;
        }
      }
      if (wrapper) line.append(part);
      if (until === pos) run++;
    }
    output.append(line);
  }
  element.replaceChildren(output);
}

export async function highlightCodeHtml(html: string, signal?: AbortSignal): Promise<string> {
  if (!html.includes("language-") || !html.includes("<pre")) return html;
  signal?.throwIfAborted();
  const template = document.createElement("template");
  template.innerHTML = html;
  let changed = false;
  const blocks = template.content.querySelectorAll<HTMLElement>('pre > code[class*="language-"]');
  await Promise.all(Array.from(blocks, async code => {
    const label = [...code.classList].find(c => c.startsWith("language-"))?.slice(9);
    if (!label || code.parentElement?.style.color || code.querySelector(".kmark-code-line")) return;
    const source = code.textContent ?? "";
    // Markdown appends a final LF to fenced code. Use the same cache entry
    // as the editor and keep the physical line ending when painting.
    const tokens = await codeTokens(label, source.endsWith("\n") ? source.slice(0, -1) : source);
    signal?.throwIfAborted();
    if (!tokens.length) return;
    paint(code, source, tokens);
    changed = true;
  }));
  return changed ? template.innerHTML : html;
}
