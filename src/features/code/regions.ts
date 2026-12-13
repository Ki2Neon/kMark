import type { EditorState, Text } from "@codemirror/state";
import { codeBlocksJsonWithWasmSync, codeLanguageDefaultsJsonWithWasmSync } from "../../wasm/kmarkWeb";

type Indent = { useTabs: boolean; width: number };
type Comments = { line?: string; block?: { open: string; close: string } };
type Defaults = { indent: Indent; comments: Comments };

/** UTF-16 ranges refer to one immutable CodeMirror document. Lines exclude
 * block quote/list prefixes and line endings. A closer begins at bodyTo. */
export type CodeBlock = {
  readonly from: number;
  readonly to: number;
  readonly language: string;
  readonly infoFrom: number;
  readonly infoTo: number;
  readonly bodyFrom: number;
  readonly bodyTo: number;
  readonly closed: boolean;
  readonly fence: string;
  readonly lines: readonly { readonly from: number; readonly to: number }[];
  readonly indent?: Indent;
};

const snapshots = new WeakMap<Text, readonly CodeBlock[]>();
const candidates = new WeakMap<Text, boolean>();
const preferences = new Map<string, Defaults>();
const noBlocks: readonly CodeBlock[] = [];

// CodeMirror shares unchanged subtrees between edits and splits on line
// boundaries. Prose-only documents need neither flattening nor a WASM parse.
function mayHaveCode(doc: Text): boolean {
  const cached = candidates.get(doc);
  if (cached !== undefined) return cached;
  const found = doc.children
    ? doc.children.some(mayHaveCode)
    : /`{3}|~{3}| {4}|\t/u.test(doc.toString());
  candidates.set(doc, found);
  return found;
}

export function codeBlocks(doc: Text): readonly CodeBlock[] {
  const cached = snapshots.get(doc);
  if (cached) return cached;
  if (!mayHaveCode(doc)) return noBlocks;
  const raw = codeBlocksJsonWithWasmSync(doc.toString());
  if (raw === undefined) return noBlocks; // Never cache an uninitialized module.
  const blocks = JSON.parse(raw) as readonly CodeBlock[];
  snapshots.set(doc, blocks);
  return blocks;
}

export type CodeContext = { block: CodeBlock; part: "info" | "body" | "delimiter" };

export function codeContext(state: EditorState, pos: number): CodeContext | null {
  const { doc } = state;
  if (pos < 0 || pos > doc.length) return null;
  const blocks = codeBlocks(doc);
  let lo = 0;
  let hi = blocks.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (blocks[mid].to < pos) lo = mid + 1;
    else hi = mid;
  }
  const block = blocks[lo];
  if (!block || pos < block.from) return null;
  if (block.fence) {
    const header = doc.lineAt(block.from);
    if (pos <= header.to) {
      const markerEnd = header.from + header.text.indexOf(block.fence) + block.fence.length;
      return { block, part: pos < markerEnd ? "delimiter" : "info" };
    }
    if (block.closed && pos >= block.bodyTo) return { block, part: "delimiter" };
  }
  return { block, part: "body" };
}

function defaults(languageId: string): Defaults {
  const cached = preferences.get(languageId);
  if (cached) return cached;
  const raw = codeLanguageDefaultsJsonWithWasmSync(languageId);
  if (raw === undefined) return { indent: { useTabs: false, width: 2 }, comments: {} };
  const loaded = JSON.parse(raw) as Defaults;
  preferences.set(languageId, loaded);
  return loaded;
}

export function commentTokens(languageId: string): Comments {
  return defaults(languageId).comments;
}

export function defaultIndent(languageId: string): Indent {
  return defaults(languageId).indent;
}

export function indentation(_state: EditorState, block: CodeBlock, languageId: string, override?: Indent): Indent {
  return block.indent ?? override ?? defaultIndent(languageId);
}
