import { closeCompletion, hasNextSnippetField, hasPrevSnippetField } from "@codemirror/autocomplete";
import { isolateHistory, redo, redoDepth, undo, undoDepth } from "@codemirror/commands";
import { Annotation, EditorSelection, EditorState, StateEffect, StateField, Transaction, type ChangeDesc, type Text, type TransactionSpec } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { editKmarkFormat, emphasisSpans, inspectKmarkFormat, legacyItalicCount } from "../browser/browserRustCore";
import { markdownPatch, markdownSyncExtension } from "./codeMirrorMarkdownSync";
import { editTablesWithWasmSync } from "../../wasm/kmarkWeb";
import { setEditTables, tableDisplay } from "./codeMirrorTableDisplay";
import type { MarkdownSyntax } from "../../domain/markdownSyntax";
import type { FormatHistoryEntry, FormatHistoryItem } from "../../domain/formatHistory";
import type {
  BlockInsert, KmarkFormatEdit, KmarkFormatInspection, KmarkFormatParam, KmarkFormatResult,
} from "../../domain/kmarkFormat";
import { findKmarkParamSpec, isValidKmarkValue } from "../../features/kmark-completion/schema/kmarkParamSpecs";
import {
  inspectTableColumnAlignment, setTableColumnAlignment, TABLE_ALIGNMENT_EVENT, tableFormatApplied,
} from "../../features/table-assist/adapter/codeMirrorMarkdownTableEditExtension";

export type FormatCommand = Omit<KmarkFormatEdit, "markdown" | "ranges" | "mainIndex" | "syntax">;
type Pending = Readonly<Record<string, string>>;

// A caret move reads the cached source index. Rapid typing in a long document
// invalidates the index on every keystroke, so rebuild it after a short pause.
const LARGE_BUFFER_UTF16 = 64 * 1024;
const TYPING_IDLE_MS = 180;

const emphasisStyles = {
  underline: Decoration.mark({ class: "cm-kmark-underline" }),
  italic: Decoration.mark({ class: "cm-kmark-italic" }),
  bold: Decoration.mark({ class: "cm-kmark-bold" }),
};
const setEmphasis = StateEffect.define<DecorationSet>();
const emphasisField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(previous, tr) {
    for (const effect of tr.effects) if (effect.is(setEmphasis)) return effect.value;
    return tr.docChanged ? previous.map(tr.changes) : previous;
  },
  provide: field => EditorView.decorations.from(field),
});

export type ToolbarState = {
  readonly inspection: KmarkFormatInspection;
  readonly columnAlignment?: { readonly value: string | null; readonly mixed: boolean };
  readonly pending: Pending;
  readonly hasSelection: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly blocked: boolean;
  readonly revision: number;
  readonly message: string;
};

export function isFormatOn(name: string, param: KmarkFormatParam | undefined) {
  if (!param?.value || param.mixed) return false;
  if (name === "font_weight") return ["bold", "bolder"].includes(param.value) || Number(param.value) >= 600;
  if (name === "font_style") return ["italic", "oblique"].includes(param.value);
  return param.value === "true";
}

export function currentParam(state: ToolbarState, name: string): KmarkFormatParam | undefined {
  const param = state.inspection.params[name];
  const pending = state.pending[name];
  return pending === undefined ? param : { value: pending, mixed: false, source: "direct", applicable: true };
}

const formatApplied = Annotation.define<FormatHistoryItem>();
// Copying media for another document changes its relative path. Replaying
// that operation promotes the original source only if this edit commits.
const replaySource = Annotation.define<FormatHistoryEntry>();
type HistoryListener = (item: FormatHistoryItem, source?: FormatHistoryEntry) => void;

function asTransaction(result: KmarkFormatResult, userEvent = "input.format", block?: BlockInsert): TransactionSpec {
  // Isolate the first formatted keystroke, then join subsequent typing.
  // An IME commit already inserted the text and finishes the same undo group.
  const annotations: Annotation<unknown>[] = [
    isolateHistory.of(userEvent === "input.type" ? "before" : userEvent === "input.type.compose" ? "after" : "full"),
  ];
  if (result.applied) {
    const { scope, values } = result.applied;
    annotations.push(formatApplied.of(block ? { kind: "insert", block, values } : { kind: "format", scope, values }));
  }
  return {
    changes: result.changes,
    selection: EditorSelection.create(
      result.ranges.map(({ anchor, head }) => EditorSelection.range(anchor, head)),
      result.mainIndex,
    ),
    annotations,
    scrollIntoView: true,
    userEvent,
  };
}

function toInput(markdown: string, selection: EditorSelection) {
  return {
    markdown,
    ranges: selection.ranges.map(({ anchor, head }) => ({ anchor, head })),
    mainIndex: selection.mainIndex,
  };
}

/**
 * Keeps editor-local UI state only. Rust resolves the selected targets, effective
 * formatting and exact source edits. The existing CodeMirror transaction path
 * remains responsible for undo history, saving, revision checks and preview.
 */
export class KmarkFormatting {
  private syntax?: MarkdownSyntax;
  private highlighted?: Text;
  private view: EditorView | null = null;
  private source?: { doc: Text; markdown: string };
  private snapshot: ToolbarState | null = null;
  private revision = 0;
  private listeners = new Set<() => void>();
  private historyListeners = new Set<HistoryListener>();
  private pending: Pending = {};
  // A value chosen in the parameter panel must keep its explicit kMark syntax.
  private explicitKeys: readonly string[] = [];
  private message = "";
  private frame: number | null = null;
  private idle: number | null = null;
  private composing = false;
  private composition: { start: EditorState; latest: EditorState; changes: ChangeDesc } | null = null;
  private commitFrame: number | null = null;

  readonly subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => { this.listeners.delete(notify); };
  };

  readonly subscribeHistory = (listener: HistoryListener): (() => void) => {
    this.historyListeners.add(listener);
    return () => { this.historyListeners.delete(listener); };
  };

  readonly getSnapshot = () => this.snapshot;
  readonly focus = () => this.view?.focus();
  /** Resolve a click that arrives before the queued selection refresh. */
  currentRevision() {
    if (this.snapshot?.revision !== this.revision) this.refresh();
    return this.revision;
  }

  attach(view: EditorView | null) {
    this.endPending();
    this.composing = false;
    this.source = undefined;
    this.highlighted = undefined;
    this.message = "";
    this.view = view;
    this.revision++;
    this.refresh();
  }

  private input({doc, selection}: Pick<EditorState, "doc" | "selection">) {
    if (this.source?.doc !== doc) {
      this.source = { doc, markdown: doc.toString() };
    }
    return { ...toInput(this.source.markdown, selection), syntax: this.syntax };
  }

  private highlight(doc: Text, selection: EditorSelection) {
    const input = this.input({ doc, selection });
    const spans = emphasisSpans(input);
    const tables = input.markdown.includes("|") ? editTablesWithWasmSync(input.markdown, input.syntax) : [];
    this.highlighted = doc;
    const marks = Decoration.set(spans.map(([from, to, mark]) => emphasisStyles[mark].range(from, to)), true);
    return [setEmphasis.of(marks), setEditTables.of(tables)] as const;
  }

  configureSyntax(syntax?: MarkdownSyntax) {
    if (this.syntax === syntax) return;
    this.syntax = syntax;
    this.highlighted = undefined;
    this.message = "";
    this.revision++;
    this.refresh();
  }

  legacyItalicCount() {
    return this.view ? legacyItalicCount(this.input(this.view.state)) : 0;
  }

  private endPending() {
    this.pending = {};
    this.explicitKeys = [];
    this.composition = null;
    if (this.commitFrame !== null) cancelAnimationFrame(this.commitFrame);
    this.commitFrame = null;
  }

  private refresh = () => {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    if (this.idle !== null) clearTimeout(this.idle);
    this.idle = null;
    const view = this.view;
    if (!view) {
      this.snapshot = null;
    } else {
      const { state } = view;
      let inspection: KmarkFormatInspection;
      let invalid = false;
      try {
        inspection = this.snapshot?.revision === this.revision && !this.snapshot.blocked
          ? this.snapshot.inspection
          : inspectKmarkFormat(this.input(state));
        if (this.highlighted !== state.doc && !this.composing) {
          const effects = this.highlight(state.doc, state.selection);
          if (effects[0].value.size || state.field(emphasisField).size ||
              effects[1].value.length || state.field(tableDisplay).decorations.size) {
            // A refresh can originate in a view update. Never dispatch into it.
            queueMicrotask(() => {
              if (view === this.view && view.state.doc === state.doc && !this.composing) {
                view.dispatch({ effects });
              }
            });
          }
        }
      } catch (error) {
        // A programmatic selection can land between UTF-16 surrogate halves.
        // Keep the source editor usable and refuse to apply an invalid patch.
        invalid = true;
        this.message = String(error);
        inspection = {
          details: { available: [], unavailable: [], availableGroups: [], tableRatio: false },
          target: "", targets: [], params: {}, presets: [], hasPageScope: false, protected: true, canType: false,
        };
      }
      this.snapshot = {
        inspection,
        columnAlignment: inspection.target === "table"
          ? inspectTableColumnAlignment(state, inspection.params.align?.value) : undefined,
        pending: this.pending,
        hasSelection: state.selection.ranges.some(range => !range.empty),
        canUndo: undoDepth(state) > 0,
        canRedo: redoDepth(state) > 0,
        blocked: state.readOnly || this.composing || invalid,
        revision: this.revision,
        message: this.message,
      };
    }
    this.listeners.forEach(notify => notify());
  };

  private onUpdate = (update: ViewUpdate) => {
    if (!update.docChanged && !update.selectionSet) return;
    if (update.view !== this.view) return;
    if (!update.docChanged && update.startState.selection.eq(update.state.selection)) return;
    this.revision++;
    this.message = "";
    // A transaction filter can replace or cancel a proposed edit. Notify
    // only after the view has committed a real change, once per operation.
    for (const transaction of update.transactions) {
      const item = transaction.annotation(formatApplied) ?? transaction.annotation(tableFormatApplied);
      if (item && transaction.docChanged && !transaction.annotation(Transaction.remote)
          && !transaction.startState.doc.eq(transaction.newDoc)) {
        const source = transaction.annotation(replaySource);
        this.historyListeners.forEach(notify => notify(item, source));
      }
    }
    const composing = this.composition;
    if (composing && update.transactions.every(tr =>
      !tr.annotation(Transaction.remote) && (!tr.docChanged || tr.isUserEvent("input.type")),
    )) {
      composing.latest = update.state;
      composing.changes = composing.changes.composeDesc(update.changes);
    } else if (!update.transactions.every(tr => tr.isUserEvent(TABLE_ALIGNMENT_EVENT))) {
      // A column edit only moves the caret along with the Markdown separator.
      this.endPending();
    }
    if (this.idle !== null) clearTimeout(this.idle);
    this.idle = null;
    if (update.docChanged && update.state.doc.length >= LARGE_BUFFER_UTF16
        && update.transactions.every(transaction => transaction.isUserEvent("input.type") || transaction.isUserEvent("delete"))) {
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.frame = null;
      this.idle = window.setTimeout(this.refresh, TYPING_IDLE_MS);
    } else if (this.frame === null) {
      this.frame = requestAnimationFrame(this.refresh);
    }
  };

  private canEdit(view: EditorView): boolean {
    return !this.composing && !view.composing && !view.state.readOnly
      && !hasNextSnippetField(view.state) && !hasPrevSnippetField(view.state);
  }

  history(action: "undo" | "redo") {
    const view = this.view;
    if (!view || view.compositionStarted || view.state.readOnly) return;
    this.endPending();
    (action === "undo" ? undo : redo)(view);
    this.refresh();
    view.focus();
  }

  alignTable(value: "left" | "center" | "right"): boolean {
    const view = this.view;
    if (!view || !this.canEdit(view)) return false;
    this.currentRevision();
    if (!this.snapshot?.columnAlignment || this.snapshot.blocked) return false;
    closeCompletion(view);
    if (!setTableColumnAlignment(view, value)) return false;
    this.refresh();
    view.focus();
    return true;
  }

  /** Panel actions must refer to the exact document + selection used to open the panel. */
  validateInsert(command: FormatCommand, revision: number): string | null {
    const view = this.view;
    if (!view || !this.canEdit(view) || revision !== this.revision) return "現在の対象には適用できない";
    return editKmarkFormat({ ...this.input(view.state), ...command }).error;
  }

  run(
    command: FormatCommand,
    expectedRevision?: number,
    source?: FormatHistoryEntry,
    keepPanel?: (revision: number) => void,
  ): boolean {
    const view = this.view;
    if (!view || !this.canEdit(view)) return false;
    if (expectedRevision !== undefined && expectedRevision !== this.revision) return false;
    if (this.snapshot?.revision !== this.revision) this.refresh();
    const snapshot = this.snapshot;
    if (!snapshot || snapshot.blocked) return false;
    const { action, values, keys, scope = "auto" } = command;
    const name = keys?.[0] ?? Object.keys(values ?? {})[0];
    const spec = name && findKmarkParamSpec(name);
    const fields = action === "set" ? Object.keys(values ?? {}) : action === "toggle" ? keys ?? [] : [];
    if (action === "set" && !snapshot.hasSelection && (scope === "selection" || (scope === "inline" && values?.use))) {
      this.message = "対象範囲を選択してください";
      this.refresh();
      return false;
    }
    if (fields.some(key => !snapshot.inspection.params[key]?.applicable)) {
      this.message = "選択した対象に適用できない項目";
      this.refresh();
      return false;
    }
    closeCompletion(view);
    this.message = "";
    if (!snapshot.hasSelection && snapshot.inspection.canType && fields.length
      && (scope === "inline" || scope === "auto") && fields.every(key => {
        const field = findKmarkParamSpec(key);
        return field?.group === "text" && field.contexts.includes("inline");
      })) {
      const pending = { ...this.pending };
      const explicit = new Set(this.explicitKeys);
      for (const key of fields) {
        const on = isFormatOn(key, currentParam(snapshot, key));
        const value = action === "set" ? values?.[key]
          : key === "font_weight" ? (on ? "normal" : "bold")
          : key === "font_style" ? (on ? "normal" : "italic")
          : on ? "false" : "true";
        if (value === undefined || !isValidKmarkValue(findKmarkParamSpec(key)!, value)) {
          this.message = "指定値または単位が不正";
          this.refresh();
          return false;
        }
        if (action === "toggle" && this.pending[key] !== undefined
          && isFormatOn(key, snapshot.inspection.params[key]) === !on) {
          delete pending[key];
        } else pending[key] = value;
        if (action === "set") explicit.add(key);
        else explicit.delete(key);
      }
      this.pending = pending;
      this.explicitKeys = [...explicit];
    } else if (action === "clear" && !snapshot.hasSelection && Object.keys(this.pending).length
        && (!keys || keys.every(key => key in this.pending))) {
      const pending = { ...this.pending };
      if (keys) keys.forEach(key => delete pending[key]);
      this.pending = keys ? pending : {};
      this.explicitKeys = this.explicitKeys.filter(key => key in this.pending);
    } else {
      const result = editKmarkFormat({ ...this.input(view.state), ...command });
      if (result.error !== null) {
        this.message = result.error;
        this.refresh();
        return false;
      }
      if (result.changes.length) {
        const pending = this.pending;
        const explicitKeys = this.explicitKeys;
        const edit = asTransaction(result, "input.format", action === "insertBlock" ? command.block : undefined);
        if (source) view.dispatch(edit, { annotations: replaySource.of(source) });
        else view.dispatch(edit);
        // Moving the caret along with a paragraph directive should not
        // discard character formatting awaiting the next input.
        if (!snapshot.hasSelection && spec && spec.group === "paragraph"
            && (action === "set" || action === "clear")) {
          this.pending = pending;
          this.explicitKeys = explicitKeys;
        }
      }
      if (action === "migrate" || action === "migrateItalic") {
        this.message = result.changes.length ? "旧記法を変換した" : "変換対象なし";
      }
    }
    // Accept only this command's revision before publishing it to the toolbar.
    // Focusing CodeMirror would dismiss the panel through the focusin handler.
    keepPanel?.(this.revision);
    this.refresh();
    if (!keepPanel) view.focus();
    return true;
  }

  private formatTyped = (transaction: Transaction): Transaction | TransactionSpec => {
    if (this.composing || this.composition || !transaction.docChanged || !Object.keys(this.pending).length
        || !transaction.isUserEvent("input.type") || transaction.annotation(Transaction.remote) || transaction.annotation(formatApplied)
        || transaction.startState !== this.view?.state) return transaction;
    const { startState } = transaction;
    const { ranges } = startState.selection;
    const inserted: string[] = [];
    let eligible = true;
    transaction.changes.iterChanges((from, to, _fromB, _toB, text) => {
      const range = ranges[inserted.length];
      if (!range || from !== range.head || to !== from || text.lines !== 1 || !text.length) eligible = false;
      inserted.push(text.toString());
    });
    if (!eligible || inserted.length !== ranges.length || !inserted.every(text => text === inserted[0])) return transaction;
    const result = editKmarkFormat({
      ...this.input(startState), action: "insert", values: this.pending, keys: this.explicitKeys, insert: inserted[0],
    });
    if (result.error || !result.changes.length) return transaction;
    return asTransaction(result, "input.type");
  };

  /**
   * Leave the IME's composing DOM untouched. Apply only after the composition
   * has committed and only if the entire delta is insertion at the saved carets.
   * The composition transaction is joined to the IME undo step by CodeMirror.
   */
  private finishComposition = () => {
    this.commitFrame = null;
    const composition = this.composition;
    const view = this.view;
    this.composition = null;
    if (composition && view && view.state.doc === composition.latest.doc) {
      const { start, latest } = composition;
      let finalDoc = latest.doc;
      let mapping = composition.changes;
      const edits: TransactionSpec[] = [];
      const { ranges } = start.selection;
      const delta = latest.doc.length - start.doc.length;
      const length = delta / ranges.length;
      if (Object.keys(this.pending).length && Number.isInteger(length) && length > 0) {
        const insert = latest.sliceDoc(ranges[0].head, ranges[0].head + length);
        const expected = start.changes(ranges.map(({ head }) => ({ from: head, insert })));
        if (latest.selection.ranges.length === ranges.length && expected.apply(start.doc).eq(latest.doc)
            && latest.selection.ranges.every((range, i) =>
              range.empty && range.head === expected.mapPos(ranges[i].head, 1))) {
          const result = editKmarkFormat({
            ...this.input(start), action: "insert", values: this.pending, keys: this.explicitKeys, insert,
          });
          if (!result.error && result.changes.length) {
            const formatted = start.changes(result.changes);
            // Add the markers around the already committed input without
            // re-submitting the IME's original source as a second edit.
            const changes = expected.invert(start.doc).compose(formatted);
            edits.push({ ...asTransaction(result, "input.type.compose"), changes });
            finalDoc = changes.apply(latest.doc);
            mapping = mapping.composeDesc(changes);
          }
        }
      }
      // Compare only the committed text with the pre-composition snapshot.
      const patch = markdownPatch(start, finalDoc, mapping, this.syntax);
      if (patch) edits.push({ ...patch, userEvent: "input.type.compose" });
      if (edits.length) view.dispatch(...edits);
      if (delta !== 0) this.endPending();
    }
    this.refresh();
  };

  readonly extension = [
    emphasisField,
    tableDisplay,
    // Replacing a DOM text node in a second transaction during keydown can
    // collapse a reverse selection. Commit marks together with the edit.
    EditorState.transactionExtender.of(tr => {
      if (!tr.docChanged || this.composing
        || (tr.newDoc.length >= LARGE_BUFFER_UTF16 && (tr.isUserEvent("input.type") || tr.isUserEvent("delete")))) {
        return null;
      }
      return { effects: this.highlight(tr.newDoc, tr.newSelection) };
    }),
    markdownSyncExtension(() => this.syntax, () => this.composing),
    EditorState.transactionFilter.of(this.formatTyped),
    EditorView.updateListener.of(this.onUpdate),
    EditorView.domEventObservers({
      compositionstart: (_event, view) => {
        if (this.commitFrame !== null) this.finishComposition();
        this.composing = true;
        // Composition can introduce the first list in a document.
        this.composition = { start: view.state, latest: view.state, changes: view.state.changes([]) };
        this.refresh();
      },
      compositionend: () => {
        this.composing = false;
        if (this.composition) this.commitFrame = requestAnimationFrame(this.finishComposition);
        else this.refresh();
      },
    }),
  ];
}
