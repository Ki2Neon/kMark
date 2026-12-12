import {
  collectKmarkDirectiveOccurrences,
  parseKmarkBody,
  type KmarkDirectiveOccurrence,
  type KmarkParsedBody,
  type KmarkParsedNode,
} from "./kmarkScopeSyntax";

/** Source ranges and insertions use the editor's UTF-16 coordinates. */
export type InputRange = { readonly from: number; readonly to: number };
export type InputChange = InputRange & { readonly insert: string };
type Target = InputRange & { readonly commented: boolean };

function intersects(range: InputRange, from: number, to: number): boolean {
  return range.from === range.to
    ? range.from >= from && range.from <= to
    : range.from < to && range.to > from;
}

/** A group's key, own value and delimiters address the entire group. Merely
 * crossing whitespace inside a group never selects its siblings or parent. */
function touchesNode(node: KmarkParsedNode, selection: InputRange): boolean {
  if (node.open === undefined) return intersects(selection, node.nameStart, node.end);
  return intersects(selection, node.nameStart, node.open + 1)
    || (node.close !== undefined && intersects(selection, node.close, node.close + 1));
}

function targetsInBody(body: string, parsed: KmarkParsedBody, selection: InputRange): Target[] {
  if (selection.to < 0 || selection.from > body.length) return [];
  const disabled = parsed.comments
    .filter(c => intersects(selection, c.start, c.end))
    .map(c => ({ from: c.start, to: c.end, commented: true }));
  const settings = parsed.nodes
    .filter(n => touchesNode(n, selection))
    .map(n => ({ from: n.nameStart, to: n.end, commented: false }));
  if (selection.from !== selection.to) return [...settings, ...disabled];

  // At a shared boundary prefer the smallest setting under the caret.
  const containing = [...disabled, ...settings].sort((a, b) => b.from - a.from);
  if (containing.length) return containing.slice(0, 1);

  // An indented caret immediately before a setting addresses that setting.
  const start = body.lastIndexOf("\n", selection.from - 1) + 1;
  const next = parsed.nodes.find(n => n.nameStart >= selection.from
    && /^[ \t]*$/u.test(body.slice(selection.from, n.nameStart)));
  if (next) return [{ from: next.nameStart, to: next.end, commented: false }];
  const last = [...parsed.nodes].reverse().find(n => n.end <= selection.from && n.end >= start
    && /^[ \t]*$/u.test(body.slice(n.end, selection.from)));
  return last ? [{ from: last.nameStart, to: last.end, commented: false }] : [];
}

function removeComment(body: string, { from, to }: InputRange): InputChange[] {
  if (body.startsWith("//", from)) {
    return [{ from, to: from + (body.startsWith("// ", from) ? 3 : 2), insert: "" }];
  }
  if (!body.startsWith("/*", from) || !body.slice(from, to).endsWith("*/")) return [];
  const pad = to - from >= 6 && body[from + 2] === " " && body[to - 3] === " " ? 3 : 2;
  return [{ from, to: from + pad, insert: "" }, { from: to - pad, to, insert: "" }];
}

function toggleBody(directive: KmarkDirectiveOccurrence, ranges: readonly InputRange[]): InputChange[] {
  const body = directive.directiveText;
  const offset = directive.rangeStart;
  const parsed = parseKmarkBody(body);
  const targets = ranges.flatMap(r => targetsInBody(body, parsed, {
    from: r.from - offset, to: r.to - offset,
  })).sort((a, b) => a.from - b.from || b.to - a.to);
  const outer: Target[] = [];
  for (const target of targets) {
    if (!outer.length || target.to > outer[outer.length - 1].to) outer.push(target);
  }
  const changes: InputChange[] = [];
  if (outer.every(t => t.commented)) {
    for (const target of outer) changes.push(...removeComment(body, target));
  } else {
    // Preserve nested disabled settings and exact whitespace on a second toggle.
    const spans: InputRange[] = [];
    for (const target of outer) {
      const previous = spans[spans.length - 1];
      if (previous && !body.slice(previous.to, target.from).trim()) {
        spans[spans.length - 1] = { from: previous.from, to: target.to };
      } else {
        spans.push(target);
      }
    }
    for (const { from, to } of spans) {
      const block = "/* " + body.slice(from, to) + " */";
      const comment = parseKmarkBody(block).comments[0];
      if (!comment?.closed || comment.end !== block.length) return [];
      changes.push({ from, to: from, insert: "/* " }, { from: to, to, insert: " */" });
    }
  }
  return changes.map(c => ({ from: c.from + offset, to: c.to + offset, insert: c.insert }));
}

/** null means ordinary Markdown. An empty patch still consumes Ctrl+/ inside
 * kMark so malformed or unfinished settings cannot lose their HTML delimiters. */
export function toggleKmarkSettings(markdown: string, ranges: readonly InputRange[]): InputChange[] | null {
  let inside = false;
  const changes: InputChange[] = [];
  for (const directive of collectKmarkDirectiveOccurrences(markdown)) {
    const matching = ranges.filter(r => intersects(r, directive.commentStart, directive.commentEnd));
    if (matching.length === 0) continue;
    inside = true;
    if (directive.executable) changes.push(...toggleBody(directive, matching));
  }
  return inside ? changes : null;
}

export function isKmarkLiteral(body: string, offset: number): boolean {
  const { comments, nodes } = parseKmarkBody(body);
  if (comments.some(c => offset > c.start && (offset < c.end
    || (offset === c.end && (!c.closed || body.startsWith("//", c.start)))))) return true;
  return nodes.some(n => {
    if (n.valueStart === undefined || n.valueEnd === undefined
      || offset <= n.valueStart || offset > n.valueEnd) return false;
    // An incomplete next key can still be included in the preceding value.
    // Only a quote that is open at the actual input offset inhibits pairing.
    let quote = "";
    for (let i = n.valueStart; i < offset; i += 1) {
      if (body[i] === "\\") {
        i += 1;
      } else if (quote) {
        if (body[i] === quote) quote = "";
      } else if (body[i] === '"' || body[i] === "'") {
        quote = body[i];
      }
    }
    return quote !== "";
  });
}

/** Return the innermost containing settings group. CSS functions and quoted
 * parentheses have no group node and must never trigger automatic indentation. */
export function kmarkGroupAt(body: string, offset: number): KmarkParsedNode | null {
  if (isKmarkLiteral(body, offset)) return null;
  const nodes = parseKmarkBody(body).nodes;
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node.valueStart !== undefined && node.valueEnd !== undefined
      && node.valueStart < offset && node.valueEnd > offset) return null;
    if (node.open !== undefined && node.open < offset && offset <= (node.close ?? body.length)) return node;
  }
  return null;
}
