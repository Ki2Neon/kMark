import { Prec, StateEffect, type Range, type Text } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { codeTokens } from "./highlight";
import { getCodeGrammarRevision, subscribeCodePreferences } from "./preferences";
import { codeBlocks, type CodeBlock } from "./regions";
import { findCodeLanguage } from "./registry";
import { MAX_CODE_CHARS, type TokenKind } from "./tokens";

const rendered = StateEffect.define<DecorationSet>();
const markers = new Map<TokenKind, Decoration>();
function marker(kind: TokenKind) {
  let mark = markers.get(kind);
  if (!mark) {
    mark = Decoration.mark({ class: "kmark-code-" + kind });
    markers.set(kind, mark);
  }
  return mark;
}

/** A quote or a list prefix occupies space in CodeMirror but isn't part
 * of the code seen by the grammar. Project each token onto real lines. */
async function blockMarks(doc: Text, block: CodeBlock, marks: Range<Decoration>[]) {
  if (!findCodeLanguage(block.language) || block.bodyTo - block.bodyFrom > MAX_CODE_CHARS) return;
  if (block.infoTo > block.infoFrom) marks.push(marker("type").range(block.infoFrom, block.infoTo));
  const lines = block.lines;
  const source = lines.map(line => doc.sliceString(line.from, line.to)).join("\n");
  const spans = await codeTokens(block.language, source);
  let start = 0;
  let cursor = 0;
  for (const { from, to } of lines) {
    const end = start + to - from;
    while (cursor < spans.length && spans[cursor][1] <= start) cursor++;
    for (let i = cursor; i < spans.length && spans[i][0] < end; i++) {
      const [a, b, kind] = spans[i];
      const left = from + Math.max(start, a) - start;
      const right = from + Math.min(end, b) - start;
      if (left < right) marks.push(marker(kind).range(left, right));
    }
    start = end + 1;
  }
}

class CodeHighlight {
  decorations = Decoration.none;
  private readonly view: EditorView;
  private revision = getCodeGrammarRevision();
  private sequence = 0;
  private timer?: number;
  private readonly unsubscribe: () => void;

  constructor(view: EditorView) {
    this.view = view;
    this.unsubscribe = subscribeCodePreferences(() => {
      const revision = getCodeGrammarRevision();
      if (revision === this.revision) return;
      this.revision = revision;
      this.schedule(0);
    });
    this.schedule(0);
  }

  update(update: ViewUpdate) {
    if (update.docChanged) {
      this.decorations = this.decorations.map(update.changes);
      this.schedule(70);
    }
    for (const tr of update.transactions) for (const effect of tr.effects) {
      if (effect.is(rendered)) this.decorations = effect.value;
    }
  }

  private schedule(after: number) {
    window.clearTimeout(this.timer);
    const sequence = ++this.sequence;
    this.timer = window.setTimeout(() => {
      const doc = this.view.state.doc;
      const blocks = codeBlocks(doc);
      if (!blocks.length && !this.decorations.size) return;
      const marks: Range<Decoration>[] = [];
      void Promise.all(blocks.map(block => blockMarks(doc, block, marks))).then(() => {
        if (this.sequence !== sequence || this.view.state.doc !== doc) return;
        this.view.dispatch({ effects: rendered.of(Decoration.set(marks, true)) });
      });
    }, after);
  }

  destroy() {
    this.sequence++;
    window.clearTimeout(this.timer);
    this.unsubscribe();
  }
}

export const codeHighlightExtension = [
  EditorView.editorAttributes.compute([EditorView.darkTheme], state => ({
    class: state.facet(EditorView.darkTheme) ? "cm-dark" : "cm-light",
  })),
  Prec.highest(ViewPlugin.fromClass(CodeHighlight, { decorations: plugin => plugin.decorations })),
];
