export type KmarkScopeSyntaxConfig = {
  readonly directiveNames: readonly string[];
  readonly openScopeToken: string;
  readonly closeScopeToken: string;
  readonly allowBareClose: boolean;
};

export type ParsedKmarkScopeCommentBody = {
  readonly directiveName: string | null;
  readonly directiveText: string;
  readonly directiveTextStart: number;
  readonly directiveNameStart: number;
  readonly directiveNameEnd: number;
};

export const defaultKmarkScopeSyntaxConfig: KmarkScopeSyntaxConfig = {
  directiveNames: ["k", "kmark"],
  openScopeToken: "{",
  closeScopeToken: "}",
  allowBareClose: true,
};

export function parseKmarkScopeCommentBody(
  body: string,
  config: KmarkScopeSyntaxConfig = defaultKmarkScopeSyntaxConfig,
): ParsedKmarkScopeCommentBody | null {
  const leadingWhitespace = body.match(/^\s*/u)?.[0].length ?? 0;
  const trimmedStart = leadingWhitespace;
  const trimmedBody = body.slice(trimmedStart);
  const bareCloseStart = trimmedBody.indexOf(config.closeScopeToken);

  if (
    config.allowBareClose
    && bareCloseStart >= 0
    && trimmedBody.slice(0, bareCloseStart).trim().length === 0
    && trimmedBody.slice(bareCloseStart + config.closeScopeToken.length).trim().length === 0
  ) {
    const tokenStart = trimmedStart + bareCloseStart;

    return {
      directiveName: null,
      directiveText: body.slice(tokenStart),
      directiveTextStart: tokenStart,
      directiveNameStart: tokenStart,
      directiveNameEnd: tokenStart + config.closeScopeToken.length,
    };
  }

  for (const directiveName of [...config.directiveNames].sort((left, right) => right.length - left.length)) {
    if (!trimmedBody.startsWith(directiveName)) {
      continue;
    }

    const afterName = trimmedBody.charAt(directiveName.length);

    if (afterName.length > 0 && isKmarkDirectiveNameCharacter(afterName)) {
      continue;
    }

    const directiveNameStart = trimmedStart;
    const directiveTextStart = trimmedStart + directiveName.length;

    return {
      directiveName,
      directiveText: body.slice(directiveTextStart),
      directiveTextStart,
      directiveNameStart,
      directiveNameEnd: directiveNameStart + directiveName.length,
    };
  }

  return null;
}

export function findLastKmarkDirectiveMarker(
  lineBeforeCursor: string,
  config: KmarkScopeSyntaxConfig = defaultKmarkScopeSyntaxConfig,
): { readonly index: number; readonly text: string } | null {
  let lastMatch: { index: number; text: string } | null = null;

  for (const match of lineBeforeCursor.matchAll(/<!--\s*[A-Za-z][A-Za-z0-9_-]*/gu)) {
    if (match.index === undefined) {
      continue;
    }

    const text = match[0];
    const marker = text.match(/[A-Za-z][A-Za-z0-9_-]*$/u)?.[0] ?? "";

    if (!config.directiveNames.includes(marker)) {
      continue;
    }

    lastMatch = {
      index: match.index,
      text,
    };
  }

  return lastMatch;
}

function isKmarkDirectiveNameCharacter(character: string): boolean {
  return /^[A-Za-z0-9_-]$/u.test(character);
}

/** Offsets use the editor's UTF-16 coordinates. The end of each range is exclusive. */
export type KmarkDirectiveOccurrence = {
  readonly directiveText: string;
  readonly rangeStart: number;
  readonly markerRange: { readonly start: number; readonly end: number };
  readonly commentStart: number;
  readonly commentEnd: number;
  readonly lineNumber: number;
  readonly endLineNumber: number;
  readonly inline: boolean;
  readonly multiline: boolean;
  readonly closed: boolean;
  /** Only standalone multiline comments with the marker on the opening line execute. */
  readonly executable: boolean;
};

type MarkdownFence = { readonly marker: string; readonly quoteDepth: number };

/** Code and math use matching delimiters. An unmatched run is literal Markdown. */
function literalSpanEnd(markdown: string, start: number): number {
  const math = markdown[start] === "$";
  let end = start + 1;
  while (markdown[end] === markdown[start]) end += 1;
  const count = end - start;
  if (math && (count > 2 || (count === 1 && /\s/u.test(markdown[end])))) return end;
  const run = math ? /\\.|\$+|\r?\n[ \t]*\r?\n/gu : /`+|\r?\n[ \t]*\r?\n/gu;
  run.lastIndex = end;
  let next: RegExpExecArray | null;
  while ((next = run.exec(markdown)) !== null) {
    if (next[0][0] === "\\") continue;
    if (next[0][0] !== markdown[start]) break;
    if (math && count === 1 && /\s/u.test(markdown[next.index - 1])) break;
    if (next[0].length === count) return run.lastIndex;
  }
  return end;
}

let lastDocument: { markdown: string; occurrences: readonly KmarkDirectiveOccurrence[] } | undefined;

/** Immutable source ranges shared by completion, warnings, syntax highlighting and rails. */
export function collectKmarkDirectiveOccurrences(
  markdown: string,
  syntaxConfig: KmarkScopeSyntaxConfig = defaultKmarkScopeSyntaxConfig,
): readonly KmarkDirectiveOccurrence[] {
  if (syntaxConfig !== defaultKmarkScopeSyntaxConfig) return scanDocument(markdown, syntaxConfig);
  if (lastDocument?.markdown !== markdown) {
    lastDocument = { markdown, occurrences: scanDocument(markdown, syntaxConfig) };
  }
  return lastDocument.occurrences;
}

/** Cursor on the first '-' of '-->' is still in the body, past it is outside. */
export function kmarkDirectiveAt(markdown: string, cursorOffset: number): KmarkDirectiveOccurrence | null {
  const start = markdown.lastIndexOf("<!--", cursorOffset);
  if (start < 0) return null;
  const close = markdown.indexOf("-->", start + 4);
  if (close >= 0 && close < cursorOffset) return null;
  const directives = collectKmarkDirectiveOccurrences(markdown);
  let lo = 0;
  let hi = directives.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (directives[mid].commentStart < start) lo = mid + 1;
    else hi = mid;
  }
  const item = directives[lo];
  return item?.commentStart === start && item.executable && cursorOffset >= item.rangeStart
    && cursorOffset <= item.rangeStart + item.directiveText.length ? item : null;
}

function scanDocument(
  markdown: string,
  syntaxConfig: KmarkScopeSyntaxConfig,
): readonly KmarkDirectiveOccurrence[] {
  const occurrences: KmarkDirectiveOccurrence[] = [];
  let activeFence: MarkdownFence | null = null;
  let skipUntil = 0;
  let lineNumber = 0;
  if (!markdown.includes("<!--")) return occurrences;

  for (const lineMatch of markdown.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/gu)) {
    lineNumber += 1;
    const lineStart = lineMatch.index;
    const line = lineMatch[0].replace(/[\r\n]+$/u, "");
    const lineEnd = lineStart + line.length;
    const quote = /^(?: {0,3}> ?)+/u.exec(line)?.[0] ?? "";
    const quoteDepth = quote.split(">").length - 1;
    if (activeFence && quoteDepth < activeFence.quoteDepth) activeFence = null;
    if (activeFence !== null) {
      const fenceLine = activeFence.quoteDepth === 0 ? line : line.slice(quote.length);
      const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/u.exec(fenceLine);
      if (close && close[1].startsWith(activeFence.marker)) {
        activeFence = null;
      }
      continue;
    }
    if (lineEnd <= skipUntil) continue;
    if (lineStart >= skipUntil) {
      const content = line.slice(quote.length);
      if (/^(?: {4}| {0,3}\t)/u.test(content)) continue;
      const fence = /^ {0,3}(?:[-+*]\s+|\d+[.)]\s+)?(`{3,}|~{3,})(.*)$/u.exec(content);
      if (fence && (fence[1][0] !== "`" || !fence[2].includes("`"))) {
        activeFence = { marker: fence[1], quoteDepth };
        continue;
      }
    }
    if (!line.includes("<!--") && !line.includes("`") && !line.includes("$")) continue;

    const firstOnLine = occurrences.length;
    let inline = skipUntil > lineStart;
    let pos = Math.max(skipUntil, lineStart);
    while (pos < lineEnd) {
      if (markdown.startsWith("<!--", pos)) {
        const close = markdown.indexOf("-->", pos + 4);
        const bodyEnd = close < 0 ? markdown.length : close;
        const commentEnd = close < 0 ? markdown.length : close + 3;
        const parsed = parseKmarkScopeCommentBody(markdown.slice(pos + 4, bodyEnd), syntaxConfig);
        if (parsed !== null) {
          const multiline = bodyEnd > lineEnd;
          const endLineNumber = multiline
            ? lineNumber + (markdown.slice(pos, bodyEnd).match(/\r\n?|\n/gu)?.length ?? 0)
            : lineNumber;
          if (multiline && /^[ \t]*[^\s]/u.test(markdown.slice(commentEnd))) inline = true;
          occurrences.push({
            directiveText: parsed.directiveText,
            rangeStart: pos + 4 + parsed.directiveTextStart,
            markerRange: {
              start: pos + 4 + parsed.directiveNameStart,
              end: pos + 4 + parsed.directiveNameEnd,
            },
            commentStart: pos,
            commentEnd,
            lineNumber,
            endLineNumber,
            inline: false,
            multiline,
            closed: close >= 0,
            executable: pos + 4 + parsed.directiveNameStart <= lineEnd,
          });
        }
        pos = commentEnd;
      } else {
        const character = markdown[pos];
        if (!/\s/u.test(character)) inline = true;
        if (character === "`" || character === "$") {
          pos = literalSpanEnd(markdown, pos);
        } else if (character === "\\" && pos + 1 < lineEnd) {
          pos += 2;
        } else {
          pos += 1;
        }
      }
    }
    skipUntil = pos;
    if (inline) {
      for (let i = firstOnLine; i < occurrences.length; i += 1) {
        occurrences[i] = { ...occurrences[i], inline: true, executable: occurrences[i].executable && !occurrences[i].multiline };
      }
    }
  }
  return occurrences;
}

/** Offsets from the Rust parser are UTF-16 spans relative to directiveText.
 * A parent:value(child:...) node may carry both a value and children. */
export type KmarkParsedNode = {
  readonly key: string;
  readonly nameStart: number;
  readonly nameEnd: number;
  readonly valueStart?: number;
  readonly valueEnd?: number;
  readonly open?: number;
  readonly close?: number;
  readonly parent?: number;
  readonly end: number;
};

export type KmarkParsedBody = {
  readonly nodes: readonly KmarkParsedNode[];
  readonly comments: readonly { start: number; end: number; closed: boolean }[];
  readonly errors: readonly { start: number; end: number; message: string }[];
};

const emptyBody: KmarkParsedBody = { nodes: [], comments: [], errors: [] };
let bodyParser: ((body: string) => string) | undefined;
const parsedBodies = new Map<string, KmarkParsedBody>();
let largeBody: { source: string; parsed: KmarkParsedBody } | undefined;

export function bindKmarkParser(parse: (body: string) => string): void {
  bodyParser = parse;
  parsedBodies.clear();
  largeBody = undefined;
}

export function isKmarkParserReady(): boolean {
  return bodyParser !== undefined;
}

/** Bound the cache by both count and body size. Never retain a whole unfinished
 * document as an additional parser cache entry. */
export function parseKmarkBody(body: string): KmarkParsedBody {
  if (!bodyParser) return emptyBody;
  if (largeBody?.source === body) return largeBody.parsed;
  const cached = parsedBodies.get(body);
  if (cached) return cached;
  const parsed = JSON.parse(bodyParser(body)) as KmarkParsedBody;
  if (body.length <= 4096) {
    if (parsedBodies.size >= 256) parsedBodies.delete(parsedBodies.keys().next().value!);
    parsedBodies.set(body, parsed);
  } else if (body.length <= 128 * 1024) {
    largeBody = { source: body, parsed };
  }
  return parsed;
}

const maskedBodies = new WeakMap<KmarkParsedBody, string>();

/** Ignore braces/keys in comments without moving any UTF-16 source positions. */
export function visibleKmarkBody(body: string): string {
  if (!body.includes("/")) return body;
  const parsed = parseKmarkBody(body);
  if (!parsed.comments.length) return body;
  const cached = maskedBodies.get(parsed);
  if (cached !== undefined) return cached;
  let start = 0;
  let masked = "";
  for (const comment of parsed.comments) {
    masked += body.slice(start, comment.start) + " ".repeat(comment.end - comment.start);
    start = comment.end;
  }
  masked += body.slice(start);
  maskedBodies.set(parsed, masked);
  return masked;
}

export type KmarkParamToken = {
  readonly name: string;
  readonly value: string;
  readonly nameStart: number;
  readonly nameEnd: number;
  readonly valueStart: number;
  readonly tokenEnd: number;
  readonly nested: boolean;
};

/** Flatten only leaves and groups with an explicit own value. The source
 * ranges of group delimiters and comments stay in the parser tree. */
export function parseKmarkParamTokens(directiveText: string, rangeStart = 0): readonly KmarkParamToken[] {
  const tokens: KmarkParamToken[] = [];
  const visible = visibleKmarkBody(directiveText);
  for (const node of parseKmarkBody(directiveText).nodes) {
    if (node.open !== undefined && node.valueStart === undefined) continue;
    const valueStart = node.valueStart ?? node.nameEnd;
    const valueEnd = node.valueEnd ?? valueStart;
    const raw = directiveText.slice(valueStart, valueEnd);
    const value = visible !== directiveText && raw.includes("/*") && !/^['"]/u.test(raw)
      ? visible.slice(valueStart, valueEnd).trim().replace(/\s+/gu, " ") : raw;
    tokens.push({
      name: node.key, value,
      nameStart: rangeStart + node.nameStart, nameEnd: rangeStart + node.nameEnd,
      valueStart: rangeStart + valueStart, tokenEnd: rangeStart + valueEnd,
      nested: node.parent !== undefined,
    });
  }
  return tokens;
}
