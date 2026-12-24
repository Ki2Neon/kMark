import {
  collectKmarkDirectiveOccurrences, isKmarkParserReady, kmarkDirectiveAt, parseKmarkBody, visibleKmarkBody,
  type KmarkDirectiveOccurrence, type KmarkParsedNode,
} from "../../../domain/kmarkScopeSyntax";
import { layoutLocalKeys } from "../schema/kmarkParamSpecs";
import { collectKmarkDefinitionsFromOccurrences } from "./collectKmarkDefinitions";
import { bindKmarkDirectives, resolveKmarkSpec } from "./kmarkBindings";
import { type KmarkCompletionContext, type KmarkParamContext } from "./types";

const INACTIVE: KmarkCompletionContext = {
  active: false, mode: "unknown", lineText: "", cursorInLine: 0, directiveText: "",
  contexts: [], replaceRange: { start: 0, end: 0 }, usedParamNames: new Set(), suffixAfterCursor: "",
};

/** Only the active chain and definitions it can reference need binding. */
function activeBindings(markdown: string, active: KmarkDirectiveOccurrence) {
  const all = collectKmarkDirectiveOccurrences(markdown);
  const index = all.indexOf(active);
  let first = index;
  let last = index;
  if (!active.inline) {
    while (first > 0 && !all[first - 1].inline && all[first - 1].endLineNumber + 1 >= all[first].lineNumber) first--;
    while (last + 1 < all.length && !all[last + 1].inline && all[last].endLineNumber + 1 >= all[last + 1].lineNumber) last++;
  }
  const relevant = all.slice(first, last + 1);
  const prior = markdown.lastIndexOf("define", active.commentStart) === -1 ? []
    : all.slice(0, index).filter(item => item.directiveText.includes("define"));
  const definitions = collectKmarkDefinitionsFromOccurrences(prior);
  // A named layout can span several consecutive comments. Include those
  // lines when resolving use: so parent and child keys stay independent.
  const presets: KmarkDirectiveOccurrence[] = [];
  if (prior.length && relevant.some(item => item.directiveText.includes("use"))) {
    for (let i = first - 1; i >= 0; i--) {
      if (!all[i].directiveText.includes("define")) continue;
      presets.push(all[i]);
      while (i > 0 && !all[i - 1].inline && all[i - 1].endLineNumber + 1 >= all[i].lineNumber) {
        presets.push(all[--i]);
      }
    }
    presets.reverse();
  }
  const chain = bindKmarkDirectives(markdown, presets.concat(relevant));
  const binding = chain.find(entry => entry.occurrence === active);
  return { binding, chain, definitions };
}

type EditingRange = { from: number; to: number; value?: KmarkParsedNode; name?: KmarkParsedNode; component?: boolean };

function editingRange(body: string, cursor: number, nodes: readonly KmarkParsedNode[]): EditingRange {
  for (const node of nodes) {
    if (cursor >= node.nameStart && cursor <= node.nameEnd) {
      return { from: node.nameStart, to: node.nameEnd, name: node };
    }
    const { valueStart: from, valueEnd: to } = node;
    if (from === undefined || to === undefined || cursor < from) continue;
    if (cursor > to) {
      // A new track after a separator and spaces has no value span yet.
      if (from < to && /[:,]/u.test(body[to - 1]) && resolveKmarkSpec(node.key, [])?.rule === "ratio"
        && /^[ \t]+$/u.test(body.slice(to, cursor))) {
        return { from: cursor, to: cursor, value: node, component: true };
      }
      continue;
    }
    // Individual length presets replace just one component of a compound box.
    const rule = resolveKmarkSpec(node.key, [])?.rule;
    const raw = body.slice(from, to);
    if (rule && ["padding", "margin", "tablePadding"].includes(rule) && /\s/u.test(raw)) {
      for (const match of raw.matchAll(/[^\s"']+/gu)) {
        const start = from + match.index;
        const end = start + match[0].length;
        if (cursor >= start && cursor <= end) {
          if (/^[a-z_]/iu.test(match[0]) && !(rule === "margin" && "auto".startsWith(match[0]))) {
            return { from: start, to: end };
          }
          return { from: start, to: end, value: node, component: true };
        }
      }
    }
    // In an incomplete "color:red fo|" the final word begins a new key.
    // A quoted string or a function call may itself contain whitespace.
    const partial = /\s+((?:3d|[\p{L}_])[\p{L}\w-]*)$/u.exec(raw)?.[1];
    if (partial && cursor >= to - partial.length) {
      const before = raw.slice(0, -partial.length).trimEnd();
      const finished = /^['"]/u.test(raw)
        ? before.length > 1 && before.endsWith(raw[0])
        : raw.includes("(") ? before.endsWith(")") : !["shadow", "position", "vector3"].includes(rule ?? "");
      if (finished) return { from: to - partial.length, to };
    }
    const outerQuote = /^["']/u.test(raw) && (cursor === from || (cursor === to && raw.endsWith(raw[0])));
    if (rule === "ratio" && /[:,]/u.test(raw) && !outerQuote) {
      // Preserve sibling tracks, quotes, comments and the user's separator spacing.
      const left = body.slice(from, cursor);
      const right = body.slice(cursor, to);
      const before = left.slice(Math.max(left.lastIndexOf(":"), left.lastIndexOf(",")) + 1).replace(/^["']?\s*/u, "");
      const after = right.split(/[:,]/u, 1)[0].replace(/\s*["']?$/u, "");
      return { from: cursor - before.length, to: cursor + after.length, value: node, component: true };
    }
    return { from, to, value: node };
  }
  // Rust deliberately ignores malformed identifiers. Recover the in-progress
  // prefix (including a Japanese search term) but never cross a delimiter.
  const left = body.slice(0, cursor).match(/[\p{L}\w-]+$/u)?.[0] ?? "";
  const right = body.slice(cursor).match(/^[\p{L}\w-]+/u)?.[0] ?? "";
  return { from: cursor - left.length, to: cursor + right.length };
}

export function detectKmarkCompletionContext(input: {
  readonly markdown: string;
  readonly cursorOffset: number;
  readonly explicit?: boolean;
}): KmarkCompletionContext {
  const { markdown } = input;
  const cursor = Math.max(0, Math.min(input.cursorOffset, markdown.length));
  const occurrence = kmarkDirectiveAt(markdown, cursor);
  if (!occurrence || !isKmarkParserReady()) return INACTIVE;
  const { rangeStart, directiveText: body } = occurrence;
  const relative = cursor - rangeStart;
  const { nodes, comments } = parseKmarkBody(body);
  const blocked = { ...INACTIVE, active: true };
  if (body.trim() === "}" || comments.some(c => relative >= c.start
    && (relative < c.end || (relative === c.end && (!c.closed || body.startsWith("//", c.start)))))) return blocked;
  const { binding, chain, definitions } = activeBindings(markdown, occurrence);
  if (!binding || binding.contexts.length === 0) return blocked;

  const { from, to, value, name, component } = editingRange(visibleKmarkBody(body), relative, nodes);
  // A whole-value replacement must never erase a disabled fragment.
  if (comments.some(c => from < c.end && to > c.start)) return blocked;
  const start = rangeStart + from;
  const end = rangeStart + to;
  const prefix = body.slice(from, relative);
  let group: string | undefined;
  for (const node of nodes) {
    if (node.open !== undefined && node.open < relative && relative <= (node.close ?? body.length)) group = node.key;
  }
  const contexts: KmarkParamContext[] = [...binding.contexts];
  const usedParamNames = new Set<string>();
  for (const entry of chain) {
    if (entry.contexts !== binding.contexts) continue;
    for (const token of entry.tokens) {
      if (token.nameStart === start) continue;
      const key = resolveKmarkSpec(token.name, contexts)?.name ?? token.name;
      if (entry.layoutOpening !== binding.layoutOpening && layoutLocalKeys.has(key)) continue;
      usedParamNames.add(key);
    }
  }

  // A new directive may not have a following target yet.
  if (contexts.length === 2 && contexts.includes("single") && !contexts.includes("inline")) {
    const full = value?.key ?? name?.key ?? group ?? prefix;
    const target = full.toLowerCase().split("_")[0];
    const targets: Record<string, KmarkParamContext> = {
      "3d": "model", video: "video", table: "table", mermaid: "mermaid", heading: "heading", toc: "toc",
    };
    const ratio = (target.length >= 2 && "ratio".startsWith(target)) || resolveKmarkSpec(full, contexts)?.name === "ratio";
    contexts.push(targets[target] ?? (ratio ? "table" : "text"));
  }

  const lineStart = markdown.lastIndexOf("\n", cursor - 1) + 1;
  const lineEnd = markdown.indexOf("\n", cursor);
  const common = {
    active: true,
    lineText: markdown.slice(lineStart, lineEnd < 0 ? undefined : lineEnd).replace(/\r$/u, ""),
    cursorInLine: cursor - lineStart,
    directiveText: body.slice(0, relative),
    group, contexts, usedParamNames, definitions,
    explicit: input.explicit === true || cursor < end || (component === true && resolveKmarkSpec(value?.key ?? "", contexts)?.name === "ratio"),
    replaceRange: { start, end },
    suffixAfterCursor: markdown.slice(end, occurrence.commentEnd),
  };
  if (value) {
    if (value.parent !== undefined && resolveKmarkSpec(value.key, contexts)?.name !== value.key) return blocked;
    return {
      ...common,
      mode: value.key === "use" ? "style-use" : value.key === "define" ? "style-define" : "parameter-value",
      currentParamName: value.key, currentValuePrefix: prefix,
      quote: !component && /['"]/u.test(body[from]) ? body[from] : undefined,
      component,
    };
  }
  return {
    ...common,
    mode: prefix.length === 0 ? "directive-start" : "parameter-name",
    paramPrefix: prefix,
    existingGroup: name?.open !== undefined,
    existingValue: name?.valueStart !== undefined || body[to] === ":",
  };
}
