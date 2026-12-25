import {
  ChangeSet, EditorState, MapMode, StateEffect, StateField, Transaction, type ChangeDesc, type Text,
} from "@codemirror/state";
import { invertedEffects, isolateHistory } from "@codemirror/commands";
import type { RatioSource } from "../../domain/kmarkFormat";
import type { MarkdownSyntax } from "../../domain/markdownSyntax";
import { ratioSources, syncMarkdownLists, syncMarkdownTables, syncRatios } from "../browser/browserRustCore";
import { isKmarkWebInitialized } from "../../wasm/kmarkWeb";

// A direct edit may invalidate a table until its separator catches up. Retain
// only these transient anchors and restore them on undo to an incomplete table.
function mapped(sources: readonly RatioSource[], changes: ChangeDesc): RatioSource[] {
  return sources.flatMap(source => {
    const anchor = changes.mapPos(source.anchor, 1, MapMode.TrackAfter);
    if (anchor === null) return [];
    const slots = source.slots.map(([at, id]) => [
      at === null ? null : changes.mapPos(at, 1, MapMode.TrackAfter), id,
    ] as const);
    return [{ ...source, anchor, slots }];
  });
}

const setPending = StateEffect.define<readonly RatioSource[]>({ map: mapped });
const pendingRatios = StateField.define<readonly RatioSource[]>({
  create: () => [],
  update(prior, tr) {
    if (tr.annotation(Transaction.remote)) return [];
    for (const effect of tr.effects) if (effect.is(setPending)) return effect.value;
    return tr.docChanged && prior.length ? mapped(prior, tr.changes) : prior;
  },
});

function ratioPatch(state: EditorState, after: Text, delta: ChangeDesc, syntax?: MarkdownSyntax) {
  const prior = state.field(pendingRatios);
  const markdown = state.doc.toString();
  if (!prior.length && !markdown.includes("ratio:")) return;
  const indexed = ratioSources({markdown, syntax});
  const sources = mapped([...indexed, ...prior], delta);
  if (!sources.length && !prior.length) return;
  const { changes, pending } = syncRatios({markdown: after.toString(), syntax}, sources);
  if (!changes.length && !pending.length && !prior.length) return;
  const patch = ChangeSet.of(changes, after.length);
  const waiting = new Set(pending);
  const effects = pending.length || prior.length
    ? setPending.of(mapped(sources.filter(source => waiting.has(source.anchor)), patch)) : undefined;
  return {sequential: true, changes: patch, effects};
}

// Pass only newly entered lines that could complete a table. The parser
// checks for a real separator in those lines before aligning the document.
// Do not rewrite an unfinished row as the user types its dashes or colons.
function addedTableLines(after: Text, delta: ChangeDesc) {
  const ranges: { startLine: number; endLine: number }[] = [];
  delta.iterChangedRanges((_from, _to, start, end) => {
    if (start === end) return;
    const first = after.lineAt(start);
    const last = after.lineAt(end);
    if (first.number !== last.number) {
      const inserted = after.sliceString(start, end);
      if (inserted.includes("|") && inserted.includes("-")) {
        ranges.push({ startLine: first.number, endLine: last.number });
      } else if (first.text.includes("|") && first.text.includes("-") && start === first.to) {
        // Enter confirms a separator without a trailing boundary pipe.
        ranges.push({ startLine: first.number, endLine: first.number });
      }
      return;
    }
    if (end !== last.to || !last.text.includes("|")) return;
    if (!last.text.endsWith("|") && !(start === first.from && end - start > 1)) return;
    if (last.text.includes("-")) ranges.push({ startLine: last.number, endLine: last.number });
  });
  return ranges;
}

// List and table edits preserve physical line numbers. Map the original
// anchors through both repairs before asking Rust to synchronize ratios.
export function markdownPatch(
  state: EditorState, after: Text, delta: ChangeDesc, syntax?: MarkdownSyntax, typingPrefix = false,
) {
  if (delta.empty || !isKmarkWebInitialized()) return;
  const markdown = after.toString();
  // Skip parsing documents without candidate list lines. Rust determines
  // which of those markers are real items and which are protected text.
  const edits = !typingPrefix && /^[ \t>]*(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/mu.test(markdown)
    ? syncMarkdownLists(markdown) : [];
  const ranges = addedTableLines(after, delta);
  if (!edits.length && !ranges.length) return ratioPatch(state, after, delta, syntax);

  let patch = ChangeSet.of(edits, after.length);
  if (ranges.length) {
    const source = edits.length ? patch.apply(after).toString() : markdown;
    const tables = syncMarkdownTables(source, ranges, true);
    if (tables.length) patch = patch.compose(ChangeSet.of(tables, source.length));
  }
  if (patch.empty) return ratioPatch(state, after, delta, syntax);
  const ratios = ratioPatch(state, patch.apply(after), delta.composeDesc(patch), syntax);
  return {
    sequential: true,
    changes: ratios ? patch.compose(ratios.changes) : patch,
    effects: ratios?.effects,
  };
}

// While typing, a bare "-" may still become "---", "3." a decimal,
// or "[x]" a link. A following space confirms the list syntax. A paste
// and a completed edit of existing digits can be applied immediately.
function typingPrefix(tr: Transaction) {
  if (!tr.isUserEvent("input.type")) return false;
  let pending = false;
  tr.changes.iterChangedRanges((from, to, start, end) => {
    if (end <= start || end - start > 2 || to > tr.startState.doc.lineAt(from).to) return;
    const line = tr.newDoc.lineAt(start);
    const unfinished = end === line.to || (end === line.to - 1 && line.text.endsWith("]"));
    if (unfinished && /^[ \t>]*(?:[-+*]|\d{1,9}[.)])(?:[ \t]+\[[ xX]\])?$/u.test(line.text)) {
      pending = true;
    }
  });
  return pending;
}

// Ordinary word edits inside existing prose cannot change the number of
// blocks. Keep the large-buffer editor's deferred parsing on this hot path.
function onlyProse(tr: Transaction) {
  if (!tr.isUserEvent("input.type") && !tr.isUserEvent("delete")) return false;
  let plain = true;
  tr.changes.iterChangedRanges((from, to, newFrom, newTo) => {
    if (!plain) return;
    const before = tr.startState.doc.lineAt(from);
    const after = tr.newDoc.lineAt(newFrom);
    const prose = /^[\p{L}\p{N}][\p{L}\p{N} 、。，．]*$/u;
    if (to > before.to || newTo > after.to) {
      plain = false;
      return;
    }
    if (prose.test(before.text) && prose.test(after.text)) return;
    // Typing inside a word in a list body cannot alter the marker.
    // Keep digit edits and changes to the leading checkbox on the parser path.
    const body = /^([ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)[\p{L}\p{N}][\p{L}\p{N} 、。，．]*$/u;
    const prefix = body.exec(before.text)?.[1];
    plain = prefix !== undefined && prefix === body.exec(after.text)?.[1];
  });
  return plain;
}

export function markdownSyncExtension(syntax: () => MarkdownSyntax | undefined, composing: () => boolean) {
  return [
    pendingRatios,
    invertedEffects.of(tr => tr.effects.some(e => e.is(setPending))
      ? [setPending.of(tr.startState.field(pendingRatios))] : []),
    EditorState.transactionFilter.of(tr => {
      if (!tr.docChanged || tr.annotation(Transaction.remote) || tr.isUserEvent("undo") || tr.isUserEvent("redo")
        || composing() || tr.isUserEvent("input.type.compose") || onlyProse(tr)) return tr;
      // Patch offsets are relative to the edited text. CodeMirror composes
      // both edits and maps the caret and effects into the final document.
      const patch = markdownPatch(tr.startState, tr.newDoc, tr.changes, syntax(), typingPrefix(tr));
      if (!patch) return tr;
      // Correcting a mistyped number back to its original value changes
      // just the selection. Avoid an empty undo step and a spurious save.
      if (!patch.effects && tr.isUserEvent("input.type") && patch.changes.apply(tr.newDoc).eq(tr.startState.doc)) {
        return { selection: tr.newSelection.map(patch.changes) };
      }
      // Typing and pasting can generate a checkbox or a closing table
      // pipe right at the caret. Continue beyond the generated text.
      const forward = tr.isUserEvent("input.type") || tr.isUserEvent("input.paste") || tr.isUserEvent("input.drop");
      const selection = forward ? tr.newSelection.map(patch.changes, 1) : undefined;
      return [tr, { ...patch, selection, annotations: isolateHistory.of("full") }];
    }),
  ];
}
