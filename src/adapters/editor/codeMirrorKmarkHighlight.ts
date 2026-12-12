import { StateEffect, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { collectKmarkDirectiveOccurrences, parseKmarkBody } from "../../domain/kmarkScopeSyntax";

const refresh = StateEffect.define<void>();

/** Decoration positions come from the same parser as completion and diagnostics.
 * Changing the selection only updates the delimiter pair under the caret. */
class KmarkHighlight {
  decorations: DecorationSet = Decoration.none;
  private tokens: DecorationSet = Decoration.none;
  private partners = new Map<number, number>();
  private timer: number | undefined;

  constructor(view: EditorView) {
    this.rebuild(view);
  }

  update(update: ViewUpdate) {
    if (update.docChanged) {
      if (update.state.doc.length < 32_768) {
        this.rebuild(update.view);
      } else {
        // Keep editing responsive on a large document; share the next scanner
        // pass with the delayed scope and validation extensions.
        this.tokens = this.tokens.map(update.changes);
        this.decorations = this.tokens;
        this.partners.clear();
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
          this.timer = undefined;
          update.view.dispatch({ effects: refresh.of(undefined) });
        }, 120);
      }
    } else if (update.transactions.some(t => t.effects.some(e => e.is(refresh)))) {
      this.rebuild(update.view);
    } else if (update.selectionSet) {
      this.match(update.view);
    }
  }

  destroy() {
    window.clearTimeout(this.timer);
  }

  private rebuild(view: EditorView) {
    const source = view.state.doc.toString();
    const tokens: Range<Decoration>[] = [];
    const scopes: number[] = [];
    this.partners.clear();
    const mark = (from: number, to: number, name: string) => {
      if (from < to && to <= source.length) tokens.push(Decoration.mark({ class: "cm-kmark-" + name }).range(from, to));
    };
    const pair = (open: number, close: number) => {
      this.partners.set(open, close);
      this.partners.set(close, open);
    };
    for (const d of collectKmarkDirectiveOccurrences(source)) {
      if (!d.executable) continue;
      const base = d.rangeStart;
      const body = d.directiveText;
      const first = body.search(/\S/u);
      mark(d.markerRange.start, d.markerRange.end, "marker");
      if (body[first] === "{") {
        scopes.push(base + first);
        mark(base + first, base + first + 1, "delimiter");
      } else if (body[first] === "}") {
        const start = scopes.pop();
        if (start !== undefined) pair(start, base + first);
        mark(base + first, base + first + 1, "delimiter");
      }
      const parsed = parseKmarkBody(body);
      for (const node of parsed.nodes) {
        mark(base + node.nameStart, base + node.nameEnd, node.open === undefined ? "key" : "group");
        if (node.valueStart !== undefined && node.valueEnd !== undefined) {
          mark(base + node.valueStart, base + node.valueEnd, "value");
        }
        if (node.open === undefined) continue;
        mark(base + node.open, base + node.open + 1, "delimiter");
        if (node.close !== undefined) {
          mark(base + node.close, base + node.close + 1, "delimiter");
          pair(base + node.open, base + node.close);
        }
      }
      for (const comment of parsed.comments) mark(base + comment.start, base + comment.end, "comment");
    }
    this.tokens = Decoration.set(tokens, true);
    this.match(view);
  }

  private match(view: EditorView) {
    const offsets = new Set<number>();
    for (const range of view.state.selection.ranges) {
      if (!range.empty) continue;
      const at = this.partners.has(range.head - 1) ? range.head - 1 : range.head;
      const other = this.partners.get(at);
      if (other !== undefined) {
        offsets.add(at);
        offsets.add(other);
      }
    }
    const marker = Decoration.mark({ class: "cm-kmark-match" });
    this.decorations = offsets.size === 0 ? this.tokens : this.tokens.update({
      add: [...offsets].map(at => marker.range(at, at + 1)), sort: true,
    });
  }
}

export const kmarkHighlight = [
  ViewPlugin.fromClass(KmarkHighlight, { decorations: plugin => plugin.decorations }),
  EditorView.baseTheme({
    ".cm-kmark-marker, .cm-kmark-group": { color: "#7843a8" },
    ".cm-kmark-key": { color: "#005da3" },
    ".cm-kmark-value": { color: "#13704c" },
    ".cm-kmark-delimiter": { color: "#9e4d04" },
    ".cm-kmark-comment": { color: "#637280", fontStyle: "italic" },
    "&dark .cm-kmark-marker, &dark .cm-kmark-group": { color: "#d7a2f6" },
    "&dark .cm-kmark-key": { color: "#82c7ff" },
    "&dark .cm-kmark-value": { color: "#a9d881" },
    "&dark .cm-kmark-delimiter": { color: "#f7cc78" },
    "&dark .cm-kmark-comment": { color: "#93a2b4" },
    ".cm-kmark-match": {
      borderRadius: "2px", backgroundColor: "color-mix(in srgb, currentColor 20%, transparent)",
      outline: "1px solid currentColor",
    },
  }),
];
