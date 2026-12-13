import {
  collectKmarkDirectiveOccurrences, parseKmarkBody, parseKmarkScopeCommentBody, visibleKmarkBody,
} from "../../../domain/kmarkScopeSyntax";
import { canonicalKmarkValue, findKmarkParamSpec, isValidKmarkValue } from "../schema/kmarkParamSpecs";
import { collectKmarkScopeDelimiters, type ScopeDelimiter } from "./kmarkScopeDelimiters";
import { type KmarkParamSpec } from "./types";

export type KmarkHighlightKind =
  | "boundary" | "marker" | "group" | "key" | "separator" | "delimiter" | "comment"
  | "string" | "boolean" | "enum" | "identifier" | "number" | "unit" | "color" | "value";

/** Non-overlapping UTF-16 source spans, ordered by start. `partner` is the
 * opposite delimiter's absolute offset. A swatch is a validated literal color. */
export type KmarkHighlightRange = {
  readonly from: number;
  readonly to: number;
  readonly kind: KmarkHighlightKind;
  readonly depth?: number;
  readonly partner?: number;
  readonly swatch?: string;
};

type Ranges = KmarkHighlightRange[];

function highlightColor(ranges: Ranges, from: number, raw: string, spec: KmarkParamSpec) {
  const color = canonicalKmarkValue(spec.name, raw);
  const to = from + raw.length;
  if (color === "paper" || color === "none") {
    ranges.push({ from, to, kind: "enum" });
  } else if (/^(?:var\(|currentcolor$)/iu.test(color) || !isValidKmarkValue(spec, raw)) {
    ranges.push({ from, to, kind: "color" });
  } else {
    ranges.push({ from, to, kind: "color", swatch: color });
  }
}

/** Only split numeric fields. Colons and commas in titles, paths, CSS
 * functions and quoted strings are part of the value, not delimiters. */
function highlightValue(ranges: Ranges, from: number, raw: string, spec: KmarkParamSpec | undefined) {
  const to = from + raw.length;
  if (spec?.type === "color") return highlightColor(ranges, from, raw, spec);
  if (/^["']/u.test(raw)) {
    ranges.push({ from, to, kind: "string" });
  } else if (!spec) {
    ranges.push({ from, to, kind: "value" });
  } else if (spec.type === "identifier" || spec.type === "boolean" || spec.type === "enum") {
    ranges.push({ from, to, kind: spec.type });
  } else if (spec.type === "string" && !["time", "lineHeight", "shadow"].includes(spec.rule)) {
    ranges.push({ from, to, kind: "string" });
  } else {
    for (const match of raw.matchAll(/rgba?\([^()]*\)|[^\s,:]+|[:,]/gu)) {
      const part = match[0];
      const start = from + match.index;
      const end = start + part.length;
      const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(?=[a-zA-Z%]*$)/u.exec(part);
      if (number) {
        const split = start + number[0].length;
        ranges.push({ from: start, to: split, kind: "number" });
        if (split < end) ranges.push({ from: split, to: end, kind: "unit" });
      } else if (part === "," || part === ":") {
        ranges.push({ from: start, to: end, kind: "separator" });
      } else if (spec.rule === "shadow" && part !== "inset" && !spec.values?.includes(part)) {
        highlightColor(ranges, start, part, findKmarkParamSpec("color")!);
      } else {
        ranges.push({ from: start, to: end, kind: /^(?:true|false)$/u.test(part) ? "boolean" : "enum" });
      }
    }
  }
}

function highlightBody(ranges: Ranges, body: string, base: number, scope?: Readonly<ScopeDelimiter>) {
  const { nodes, comments } = parseKmarkBody(body);
  const visible = visibleKmarkBody(body);
  // Bare examples and unfinished comments can have an unpaired brace.
  const first = scope ? scope.from - base : visible.search(/\S/u);
  const scoped = visible[first] === "{" || visible[first] === "}";
  const depth = scoped ? (scope?.depth ?? 0) + 1 : 0;
  if (scoped) {
    const from = base + first;
    ranges.push({ from, to: from + 1, kind: "delimiter", depth: depth - 1, partner: scope?.partner });
  }
  const depths: number[] = [];
  let commentIndex = 0;
  for (const node of nodes) {
    const level = node.parent === undefined ? depth : depths[node.parent] + 1;
    depths.push(level);
    ranges.push({
      from: base + node.nameStart, to: base + node.nameEnd, kind: node.open === undefined ? "key" : "group",
    });
    if (node.valueStart !== undefined && node.valueEnd !== undefined) {
      const colon = base + node.nameEnd;
      ranges.push({ from: colon, to: colon + 1, kind: "separator" });
      // Classify the whole visible value once. In particular, a comment in
      // rgb(...) must not split one color into multiple invalid literals.
      const first = ranges.length;
      const raw = visible.slice(node.valueStart, node.valueEnd);
      if (raw.length) highlightValue(ranges, base + node.valueStart, raw, findKmarkParamSpec(node.key));
      while (commentIndex < comments.length && comments[commentIndex].end <= node.valueStart) commentIndex++;
      if (commentIndex < comments.length && comments[commentIndex].start < node.valueEnd) {
        for (const span of ranges.splice(first)) {
          let remaining = span;
          while (commentIndex < comments.length && base + comments[commentIndex].start < span.to) {
            const { start, end } = comments[commentIndex++];
            if (remaining.from >= base + end) continue;
            if (remaining.from < base + start) ranges.push({ ...remaining, to: base + start });
            remaining = { ...span, from: base + end, swatch: undefined };
          }
          if (remaining.from < span.to) ranges.push(remaining);
        }
      }
    }
    if (node.open === undefined) continue;
    const open = base + node.open;
    const close = node.close === undefined ? undefined : base + node.close;
    ranges.push({ from: open, to: open + 1, kind: "delimiter", depth: level, partner: close });
    if (close !== undefined) {
      ranges.push({ from: close, to: close + 1, kind: "delimiter", depth: level, partner: open });
    }
  }
  for (const { start, end } of comments) {
    ranges.push({ from: base + start, to: base + end, kind: "comment" });
  }
}

/** Markdown only executes directives. Explicit kmark samples also accept
 * bare parameter lists with or without a leading k/kmark marker. */
export function highlightKmarkSource(
  source: string, mode: "markdown" | "kmark" = "markdown",
): readonly KmarkHighlightRange[] {
  const ranges: Ranges = [];
  const occurrences = collectKmarkDirectiveOccurrences(source);
  if (mode === "kmark" && !occurrences.length && !/^\s*<!--/u.test(source)) {
    const prefix = parseKmarkScopeCommentBody(source);
    const body = prefix?.directiveText ?? source;
    const base = prefix?.directiveTextStart ?? 0;
    if (prefix?.directiveName) {
      ranges.push({ from: prefix.directiveNameStart, to: prefix.directiveNameEnd, kind: "marker" });
    }
    highlightBody(ranges, body, base);
  } else {
    const scopes = collectKmarkScopeDelimiters(source, occurrences);
    let index = 0;
    for (const d of occurrences) {
      if (!d.executable) continue;
      ranges.push({ from: d.commentStart, to: d.commentStart + 4, kind: "boundary" });
      if (d.closed) ranges.push({ from: d.commentEnd - 3, to: d.commentEnd, kind: "boundary" });
      // A bare closing brace occupies the marker slot itself.
      if (d.markerRange.end <= d.rangeStart) {
        ranges.push({ from: d.markerRange.start, to: d.markerRange.end, kind: "marker" });
      }
      const scope = index < scopes.length && scopes[index].from < d.commentEnd ? scopes[index++] : undefined;
      highlightBody(ranges, d.directiveText, d.rangeStart, scope);
    }
  }
  return ranges.sort((left, right) => left.from - right.from);
}
