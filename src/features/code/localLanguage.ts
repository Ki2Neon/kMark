import { EditorState, type Text } from "@codemirror/state";
import { indentUnit, type LanguageSupport } from "@codemirror/language";
import { getCodePreferences } from "./preferences";
import { indentation, type CodeBlock } from "./regions";
import { findCodeLanguage } from "./registry";

export function codeIndent(state: EditorState, block: CodeBlock) {
  const id = findCodeLanguage(block.language)?.id ?? "";
  const style = indentation(state, block, id, getCodePreferences().indents[id]);
  return { ...style, unit: style.useTabs ? "\t" : " ".repeat(style.width) };
}

export function codeLine(state: EditorState, block: CodeBlock, pos: number) {
  const line = state.doc.lineAt(pos);
  const index = line.number - state.doc.lineAt(block.bodyFrom).number;
  const start = block.lines[index]?.from ?? line.from;
  return { line, start, prefix: state.sliceDoc(line.from, start), index };
}

type Projection = {
  readonly doc: Text;
  readonly support?: LanguageSupport;
  readonly state: EditorState;
  readonly first: number;
  readonly last: number;
  readonly unit: string;
};

// Keep a language's parser, completion data and identifiers local to one
// fence. No language keymap, DOM handler or nested editor is installed.
const projections = new WeakMap<CodeBlock, Projection>();
const WINDOW_CHARS = 64 * 1024;

export function localCode(state: EditorState, block: CodeBlock, pos: number) {
  const { start, index } = codeLine(state, block, pos);
  if (!block.lines[index] || pos < start) return null;
  const support = findCodeLanguage(block.language)?.cm?.support;
  const { unit, width } = codeIndent(state, block);
  let projection = projections.get(block);
  if (!projection || projection.doc !== state.doc || projection.support !== support
      || projection.unit !== unit || index < projection.first || index > projection.last) {
    let first = index, last = index;
    while (first > 0 && pos - block.lines[first - 1].from <= WINDOW_CHARS) first--;
    while (last + 1 < block.lines.length && block.lines[last + 1].to - pos <= WINDOW_CHARS) last++;
    const lines = block.lines.slice(first, last + 1).map(line => state.sliceDoc(line.from, line.to));
    const inner = EditorState.create({
      doc: lines.join("\n"),
      extensions: [indentUnit.of(unit), EditorState.tabSize.of(width), support ?? []],
    });
    projection = { doc: state.doc, support, state: inner, first, last, unit };
    projections.set(block, projection);
  }
  const local = projection.state;
  const line = local.doc.line(index - projection.first + 1);
  return { state: local, pos: line.from + pos - start, line };
}
