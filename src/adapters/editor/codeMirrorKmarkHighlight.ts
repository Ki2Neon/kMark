import { Prec, StateEffect, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { highlightKmarkSource, type KmarkHighlightKind } from "../../features/kmark-completion/core/kmarkHighlight";

const refresh = StateEffect.define<void>();

class ColorSwatch extends WidgetType {
  constructor(private readonly color: string) {
    super();
  }

  eq(other: ColorSwatch) {
    return this.color === other.color;
  }

  toDOM(view: EditorView) {
    const element = view.dom.ownerDocument.createElement("span");
    element.className = "cm-kmark-swatch";
    element.setAttribute("aria-hidden", "true");
    element.style.backgroundColor = this.color;
    return element;
  }
}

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
      window.clearTimeout(this.timer);
      if (update.state.doc.length < 32_768) {
        this.rebuild(update.view);
      } else {
        // Keep editing responsive on a large document; share the next scanner
        // pass with the delayed scope and validation extensions.
        this.tokens = this.tokens.map(update.changes);
        this.decorations = this.tokens;
        this.partners.clear();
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
    const tokens: Range<Decoration>[] = [];
    this.partners.clear();
    for (const { from, to, kind, depth, partner, swatch } of highlightKmarkSource(view.state.doc.toString())) {
      const level = depth === undefined ? "" : " cm-kmark-depth-" + depth % 3;
      tokens.push(Decoration.mark({ class: "cm-kmark-" + kind + level }).range(from, to));
      if (partner !== undefined) this.partners.set(from, partner);
      if (swatch) tokens.push(Decoration.widget({ widget: new ColorSwatch(swatch), side: -1 }).range(from));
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

// Each pair is foreground on light and dark editor surfaces respectively.
const colors = {
  boundary: ["#59636e", "#afbacb"],
  marker: ["#97326c", "#f7b0dc"],
  group: ["#733791", "#dfb1ff"],
  key: ["#005c9c", "#89cfff"],
  separator: ["#4a5663", "#bfcbdd"],
  delimiter: ["#934400", "#ffcc75"],
  "depth-1": ["#853589", "#efadff"],
  "depth-2": ["#006776", "#6ee2ff"],
  comment: ["#57656c", "#acb6c7"],
  string: ["#26621f", "#b0e696"],
  boolean: ["#a6214d", "#ffadc1"],
  enum: ["#5845a1", "#c4bbfc"],
  identifier: ["#006560", "#82e2dc"],
  number: ["#953f09", "#ffc793"],
  unit: ["#795700", "#f4e195"],
  color: ["#096746", "#84e2b6"],
  value: ["#444f5e", "#d0d9e8"],
} satisfies Record<KmarkHighlightKind | "depth-1" | "depth-2", [string, string]>;

const foregrounds: Record<string, { color: string }> = {};
for (const [name, [light, dark]] of Object.entries(colors)) {
  const selector = ".cm-kmark-" + name;
  foregrounds[selector] = { color: light };
  foregrounds["&dark " + selector] = { color: dark };
}

export const kmarkHighlight = [
  // Place our spans inside the Markdown HTML-comment highlighter. Otherwise
  // its innermost foreground overrides every parameter in actual documents.
  Prec.highest(ViewPlugin.fromClass(KmarkHighlight, { decorations: plugin => plugin.decorations })),
  EditorView.baseTheme({
    ...foregrounds,
    ".cm-kmark-comment": { ...foregrounds[".cm-kmark-comment"], fontStyle: "italic" },
    ".cm-kmark-swatch": {
      display: "inline-block", boxSizing: "border-box", width: "0.78em", height: "0.78em",
      marginInline: "0.12em 0.22em", border: "1px solid currentColor", borderRadius: "0.15em",
      verticalAlign: "-0.02em", pointerEvents: "none",
    },
    ".cm-kmark-match": {
      borderRadius: "2px", backgroundColor: "color-mix(in srgb, currentColor 20%, transparent)",
      outline: "1px solid currentColor",
    },
  }),
];
