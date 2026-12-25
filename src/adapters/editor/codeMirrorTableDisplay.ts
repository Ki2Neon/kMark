import { StateEffect, StateField, Transaction, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { editTablePaddingWithWasmSync, type EditTableLayout } from "../../wasm/kmarkWeb";
import { clearEditFontMetrics, editFontMetrics, type EditFontMetrics } from "./editFontMetrics";

// The mark wraps the original pipe. Its padding affects paint and hit testing
// without inserting a widget, a selectable space, or an undoable text change.
type Padding = Map<number, { left: number; right: number }>;
type Layout = {
  tables: readonly EditTableLayout[];
  decorations: DecorationSet;
  padding: Padding;
};
export const setEditTables = StateEffect.define<readonly EditTableLayout[]>();
const setPadding = StateEffect.define<Padding>();
const tableLine = Decoration.line({ class: "cm-edit-table" });

function decorate(tables: readonly EditTableLayout[], padding: Padding): Layout {
  const ranges: Range<Decoration>[] = [];
  for (const [, rows] of tables) {
    for (const [start, , pipes, tabs] of rows) {
      ranges.push(tableLine.range(start));
      for (const [at, width] of tabs) {
        // An inline formatting context starts its tab stops at zero. Otherwise
        // correcting the preceding column changes the tab's own advance.
        ranges.push(Decoration.mark({
          class: "cm-edit-table-tab",
          attributes: { style: "display:inline-block;white-space:pre;tab-size:" + width + ";width:" + width + "ch" },
        }).range(at, at + 1));
      }
      for (const pos of pipes) {
        const pad = padding.get(pos);
        const attributes: Record<string, string> = { "data-edit-pipe": String(pos) };
        if (pad) attributes.style = "padding-inline:" + pad.left + "px " + pad.right + "px";
        ranges.push(Decoration.mark({ class: "cm-edit-pipe", attributes }).range(pos, pos + 1));
      }
    }
  }
  return { tables, padding, decorations: Decoration.set(ranges, true) };
}

export const tableDisplay = StateField.define<Layout>({
  create: () => decorate([], new Map()),
  update(previous, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setEditTables)) return decorate(effect.value, new Map());
      if (effect.is(setPadding)) return decorate(previous.tables, effect.value);
    }
    // IME and large-buffer input defer reparsing until composition/typing ends.
    return tr.docChanged
      ? { tables: [], padding: new Map(), decorations: previous.decorations.map(tr.changes) }
      : previous;
  },
  provide: field => EditorView.decorations.from(field, value => value.decorations),
});

function equalPadding(a: Padding, b: Padding) {
  if (a.size !== b.size) return false;
  for (const [pos, value] of a) {
    const other = b.get(pos);
    if (!other || other.left !== value.left || other.right !== value.right) return false;
  }
  return true;
}

function measureTable(
  view: EditorView, table: EditTableLayout, metrics: EditFontMetrics,
  nodes: Map<number, HTMLElement>, previous: Padding, next: Padding,
) {
  const [columns, rows] = table;
  const stride = columns.length + 1;
  if (rows[0][0] > view.viewport.to || rows[rows.length - 1][0] < view.viewport.from) return;
  // The first slot measures the prefix. Each other slot includes one pipe,
  // the two spaces around the cell, and its canonical content width.
  const distances = new Float64Array((rows.length + 1) * stride).fill(NaN);
  distances[0] = 0;
  columns.forEach(([width], index) => { distances[index + 1] = (width + 3) * metrics.space; });
  let available = Infinity;
  let measured = false;
  rows.forEach(([start, first, pipes, tabs], index) => {
    const line = nodes.get(pipes[0])?.closest<HTMLElement>(".cm-line");
    const bounds = line?.getBoundingClientRect();
    if (line && bounds && !measured) {
      measured = true;
      if (getComputedStyle(line).whiteSpace !== "pre") available = bounds.width;
    }
    const base = stride * (index + 1);
    let origin = bounds?.left;
    let y: number | undefined;
    for (let i = 0; i < pipes.length; i++) {
      const pos = pipes[i];
      const slot = first + i;
      if (slot >= stride) break;
      const from = i ? pipes[i - 1] : start;
      const text = view.state.sliceDoc(from, pos);
      metrics.measureCharacters(text);
      const rect = nodes.get(pos)?.getBoundingClientRect();
      // Use natural advances for virtualized or already wrapped cells. For
      // visible cells, remove the previous pass's padding before comparing.
      const gap = rect && origin !== undefined && (y === undefined || Math.abs(rect.top - y) < 1)
        ? rect.left - origin : metrics.cellWidth(text, from, tabs);
      distances[base + slot] = gap;
      const pad = previous.get(pos);
      origin = rect && rect.left + (pad ? pad.left + pad.right : 0);
      y = rect?.top;
    }
  });
  if (!measured) return;
  editTablePaddingWithWasmSync(stride, distances);
  const required = distances.subarray(0, stride).reduce((sum, width) => sum + width, metrics.space);
  if (required > available) return;
  rows.forEach(([, first, pipes], index) => {
    const base = stride * (index + 1);
    let padRight = 0;
    for (let i = pipes.length - 1; i >= 0; i--) {
      const pos = pipes[i];
      const slot = first + i;
      const extra = Math.round(distances[base + slot] * 64) / 64;
      const alignment = columns[slot - 1]?.[1];
      const before = !i ? 0 : alignment === "right" ? extra : alignment === "center" ? Math.floor(extra * 32) / 64 : 0;
      const left = extra - before;
      if (left || padRight) next.set(pos, { left, right: padRight });
      padRight = before;
    }
  });
}

export const tableMeasurements = ViewPlugin.fromClass(class {
  private metrics: EditFontMetrics | null = null;
  private readonly observer = new MutationObserver(() => this.schedule());
  private destroyed = false;
  private revision = 0;

  constructor(private readonly view: EditorView) {
    this.observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "lang"] });
    document.fonts.addEventListener("loadingdone", this.fontsLoaded);
    window.addEventListener("resize", this.schedule);
    window.visualViewport?.addEventListener("resize", this.schedule);
    this.schedule();
  }

  update(update: ViewUpdate) {
    if (update.viewportChanged || update.geometryChanged ||
      update.transactions.some(tr => tr.reconfigured || tr.effects.some(effect => effect.is(setEditTables)))) {
      this.schedule();
    }
  }

  private fontsLoaded = () => {
    clearEditFontMetrics();
    this.schedule();
  };

  private schedule = () => {
    if (this.destroyed) return;
    const revision = ++this.revision;
    this.view.requestMeasure({
      key: this,
      read: view => {
        const style = getComputedStyle(view.contentDOM);
        const metrics = editFontMetrics(style, document.documentElement.lang || navigator.language);
        if (metrics !== this.metrics) this.metrics?.pause();
        this.metrics = metrics;
        if (!metrics || !metrics.space) return;
        metrics.warm();
        const layout = view.state.field(tableDisplay);
        if (!layout.tables.length || view.composing) return;
        const nodes = new Map<number, HTMLElement>();
        view.contentDOM.querySelectorAll<HTMLElement>(".cm-edit-pipe").forEach(node => {
          nodes.set(Number(node.dataset.editPipe), node);
        });
        const next: Padding = new Map();
        for (const table of layout.tables) measureTable(view, table, metrics, nodes, layout.padding, next);
        if (!equalPadding(next, layout.padding)) return { layout, next };
      },
      write: result => {
        if (!result) return;
        queueMicrotask(() => {
          const { view } = this;
          if (this.destroyed || this.revision !== revision || view.composing ||
            view.state.field(tableDisplay) !== result.layout) return;
          view.dispatch({ effects: setPadding.of(result.next), annotations: Transaction.addToHistory.of(false) });
        });
      },
    });
  };

  destroy() {
    this.destroyed = true;
    this.metrics?.pause();
    this.observer.disconnect();
    document.fonts.removeEventListener("loadingdone", this.fontsLoaded);
    window.removeEventListener("resize", this.schedule);
    window.visualViewport?.removeEventListener("resize", this.schedule);
  }
});
