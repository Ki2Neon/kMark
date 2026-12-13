import {
  closeCompletion, completionStatus, hasNextSnippetField, hasPrevSnippetField, insertBracket,
} from "@codemirror/autocomplete";
import { isolateHistory, toggleComment } from "@codemirror/commands";
import { getIndentation, IndentContext, indentUnit } from "@codemirror/language";
import {
  countColumn, EditorSelection, EditorState, Prec, StateEffect, StateField, type ChangeSpec, type Extension,
} from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { codeIndent, codeLine, localCode } from "./localLanguage";
import { codeBlocks, codeContext, commentTokens, type CodeBlock } from "./regions";
import { getCodePreferences, subscribeCodePreferences } from "./preferences";
import { findCodeLanguage } from "./registry";

export function touchesCode(state: EditorState) {
  return state.selection.ranges.some(r => r.empty
    ? !!codeContext(state, r.head)
    : codeBlocks(state.doc).some(b => r.from < b.to && b.from < r.to));
}

function continuation(state: EditorState, block: CodeBlock) {
  const header = state.doc.lineAt(block.from).text;
  // A list item's continuation is aligned with its content, not another bullet.
  return header.slice(0, header.indexOf(block.fence)).replace(/(?:[*+-]|\d+[.)])[ \t]+$/u, marker => " ".repeat(marker.length));
}

function newline(state: EditorState, block: CodeBlock, at: number) {
  const { prefix, line, start } = codeLine(state, block, at);
  const before = state.sliceDoc(start, at);
  const after = state.sliceDoc(at, line.to);
  const leading = before.match(/^\s*/u)![0];
  const { unit, width, useTabs } = codeIndent(state, block);
  const id = findCodeLanguage(block.language)?.id;
  const pair = (before.endsWith("{") && after.startsWith("}"))
    || (before.endsWith("(") && after.startsWith(")"))
    || (before.endsWith("[") && after.startsWith("]"))
    || (before.endsWith(">") && after.startsWith("</"));
  let indent = leading;
  if (id) {
    const inner = localCode(state, block, at);
    const columns = inner && getIndentation(new IndentContext(inner.state, {
      simulateBreak: inner.pos, simulateDoubleBreak: pair,
    }), inner.pos);
    const opens = /[({[]\s*$/u.test(before)
      || (id === "python" && /:\s*(?:#.*)?$/u.test(before))
      || (id === "shellscript" && /\b(?:then|do|else)\s*$/u.test(before))
      || (id === "html" && /<[a-z][^>]*[^/]>$/iu.test(before));
    if (opens || pair) indent += unit;
    else if (columns != null && columns >= 0 && columns <= 512) {
      indent = useTabs ? "\t".repeat(Math.floor(columns / width)) + " ".repeat(columns % width) : " ".repeat(columns);
    }
  }
  const first = "\n" + prefix + indent;
  return { insert: first + (pair && id ? "\n" + prefix + leading : ""), length: first.length };
}

export function codeEnter(view: EditorView): boolean {
  const { state } = view;
  if (state.readOnly || view.compositionStarted || completionStatus(state) === "active") return false;
  const contexts = state.selection.ranges.map(range => codeContext(state, range.from));
  if (!contexts.every(ctx => ctx && ctx.part !== "delimiter")) return false;
  let index = 0;
  const edit = state.changeByRange(range => {
    const { block, part } = contexts[index++]!;
    let insert = "\n", length = 1;
    if (part === "info" && range.empty && range.head === state.doc.lineAt(range.head).to) {
      const prefix = continuation(state, block);
      insert += prefix;
      length = insert.length;
      if (getCodePreferences().closeBrackets && !block.closed) insert += "\n" + prefix + block.fence;
    } else if (part === "body" && range.to <= block.bodyTo) {
      const { start, prefix } = codeLine(state, block, range.from);
      if (getCodePreferences().autoIndent && range.empty && range.head >= start) {
        ({ insert, length } = newline(state, block, range.head));
      } else {
        insert += prefix;
        length = insert.length;
      }
    }
    return { changes: { from: range.from, to: range.to, insert }, range: EditorSelection.cursor(range.from + length) };
  });
  view.dispatch({ ...edit, scrollIntoView: true, userEvent: "input" });
  return true;
}

export function codeTab(view: EditorView, outdent: boolean): boolean {
  const { state } = view;
  if (state.readOnly || view.compositionStarted || completionStatus(state) === "active"
      || hasNextSnippetField(state) || hasPrevSnippetField(state)) return false;
  const edits: ChangeSpec[] = [];
  const visited = new Set<number>();
  for (const range of state.selection.ranges) {
    const ctx = codeContext(state, range.from);
    if (ctx?.part !== "body" || range.to > ctx.block.bodyTo) return false;
    const { block } = ctx;
    const { width, unit, useTabs } = codeIndent(state, block);
    if (!outdent && range.empty) {
      const { start } = codeLine(state, block, range.head);
      const column = countColumn(state.sliceDoc(start, range.head), width);
      edits.push({ from: range.head, insert: useTabs ? unit : " ".repeat(width - column % width) });
      continue;
    }
    const first = codeLine(state, block, range.from).index;
    const last = codeLine(state, block, Math.max(range.to - 1, range.from)).index;
    for (const { from, to } of block.lines.slice(first, last + 1)) {
      if (visited.has(from)) continue;
      visited.add(from);
      if (outdent) {
        const leading = state.sliceDoc(from, Math.min(to, from + width)).match(/^(?:\t| +)/u)?.[0];
        if (leading) edits.push({ from, to: from + leading.length });
      } else {
        edits.push({ from, insert: unit });
      }
    }
  }
  const changes = state.changes(edits);
  if (!changes.empty) view.dispatch({
    changes, selection: EditorSelection.create(state.selection.ranges.map(r =>
      EditorSelection.range(changes.mapPos(r.anchor, 1), changes.mapPos(r.head, 1))), state.selection.mainIndex),
    scrollIntoView: true, userEvent: "input.indent",
  });
  return true;
}

/** Run CodeMirror's comment command on code only, never on a quote/list prefix. */
export function codeComment(view: EditorView): boolean {
  const { state } = view;
  const ctx = codeContext(state, state.selection.main.from);
  if (!ctx || ctx.part !== "body" || view.compositionStarted || state.readOnly) return false;
  const { block } = ctx;
  const language = findCodeLanguage(block.language);
  if (!language || !state.selection.ranges.every(r => r.from >= block.bodyFrom && r.to <= block.bodyTo)) return false;
  const tokens = commentTokens(language.id);
  if (!tokens.line && !tokens.block && !language.cm?.support) return false;
  const lines = block.lines.map(r => state.sliceDoc(r.from, r.to));
  const doc = state.toText(lines.join("\n"));
  const offset = (pos: number) => {
    const { index, start } = codeLine(state, block, pos);
    return index >= lines.length ? doc.length : doc.line(index + 1).from + Math.max(0, pos - start);
  };
  const original = (pos: number) => {
    const line = doc.lineAt(pos);
    return block.lines[line.number - 1].from + pos - line.from;
  };
  const inner = EditorState.create({
    doc, selection: EditorSelection.create(state.selection.ranges.map(r => EditorSelection.range(offset(r.anchor), offset(r.head)))),
    extensions: [
      EditorState.allowMultipleSelections.of(true),
      language.cm?.support ?? [],
      EditorState.languageData.of(() => tokens.line || tokens.block ? [{ commentTokens: tokens }] : []),
    ],
  });
  return toggleComment({
    state: inner,
    dispatch(transaction) {
      const changes: ChangeSpec[] = [];
      transaction.changes.iterChanges((from, to, _a, _b, insert) => {
        changes.push({ from: original(from), to: original(to), insert });
      });
      view.dispatch({ changes, annotations: isolateHistory.of("full"), scrollIntoView: true, userEvent: "input.format" });
    },
  });
}

const voidTags = /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/iu;
function closeTag(view: EditorView, from: number, to: number, text: string) {
  const { state } = view;
  if (text !== ">" || from !== to || state.selection.ranges.length !== 1 || !getCodePreferences().closeBrackets
      || view.compositionStarted || state.readOnly) return false;
  const ctx = codeContext(state, from);
  if (ctx?.part !== "body") return false;
  const id = findCodeLanguage(ctx.block.language)?.id;
  if (!id || !["html", "vue", "vue-html", "xml", "svelte", "jsx", "tsx"].includes(id)) return false;
  const line = state.doc.lineAt(from);
  const match = /<([A-Za-z][\w:.-]*)(?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*)?$/u.exec(state.sliceDoc(line.from, from));
  if (!match || match[0].endsWith("/") || (id !== "xml" && voidTags.test(match[1]))) return false;
  const close = "</" + match[1] + ">";
  const following = state.sliceDoc(from, line.to);
  if (following.startsWith(close) || following.startsWith(">")) return false;
  view.dispatch({ changes: { from, insert: ">" + close }, selection: { anchor: from + 1 }, userEvent: "input.type" });
  return true;
}

export function insertCodeInput(view: EditorView, text: string) {
  if (view.compositionStarted || view.state.readOnly || !touchesCode(view.state)) return false;
  const { from, to } = view.state.selection.main;
  if (closeTag(view, from, to, text)) return true;
  const transaction = insertBracket(view.state, text);
  if (!transaction) return false;
  view.dispatch(transaction);
  return true;
}

const refresh = StateEffect.define<null>();
const revision = StateField.define<number>({
  create: () => 0,
  update: (n, tr) => tr.effects.some(e => e.is(refresh)) ? n + 1 : n,
});

// Indentation, pairs and comments use language data even when the user
// disables completion. Load just the grammar under the primary caret.
function prepareLanguage(state: EditorState) {
  const ctx = codeContext(state, state.selection.main.head);
  if (ctx?.part !== "body") return;
  const cm = findCodeLanguage(ctx.block.language)?.cm;
  if (cm && !cm.support) void cm.load().catch(() => { /* Keep the local defaults. */ });
}

export const codeInputExtension: Extension = [
  revision,
  ViewPlugin.define(view => {
    prepareLanguage(view.state);
    const unsubscribe = subscribeCodePreferences(() => {
      closeCompletion(view);
      view.dispatch({ effects: refresh.of(null) });
    });
    return {
      update(update) {
        if (update.docChanged || update.selectionSet) prepareLanguage(update.state);
      },
      destroy: unsubscribe,
    };
  }),
  indentUnit.compute(["selection", "doc", revision], state => {
    const ctx = codeContext(state, state.selection.main.head);
    return ctx?.part === "body" ? codeIndent(state, ctx.block).unit : "  ";
  }),
  Prec.highest(EditorState.languageData.of((state, pos) => {
    const ctx = codeContext(state, pos);
    if (!ctx) return [];
    if (ctx.part !== "body" || !getCodePreferences().closeBrackets) return [{ closeBrackets: { brackets: [] } }];
    const language = findCodeLanguage(ctx.block.language);
    const inner = language?.cm?.support && localCode(state, ctx.block, pos);
    const config = inner?.state.languageDataAt("closeBrackets", inner.pos)[0];
    if (config) return [{ closeBrackets: config }];
    const brackets = ["(", "[", "{", '"', "'"];
    if (language && ["javascript", "typescript", "jsx", "tsx"].includes(language.id)) brackets.push("`");
    return [{ closeBrackets: { brackets } }];
  })),
  Prec.highest(EditorView.inputHandler.of(closeTag)),
];
