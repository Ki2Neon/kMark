import {
  ChangeSet, EditorState, MapMode, StateEffect, StateField, Transaction, type ChangeDesc, type Text,
} from "@codemirror/state";
import { invertedEffects } from "@codemirror/commands";
import type { RatioSource } from "../../domain/kmarkFormat";
import type { MarkdownSyntax } from "../../domain/markdownSyntax";
import { ratioSources, syncRatios } from "../browser/browserRustCore";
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

export function ratioPatch(state: EditorState, after: Text, delta: ChangeDesc, syntax?: MarkdownSyntax) {
  if (delta.empty || !isKmarkWebInitialized()) return;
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
    plain = to <= before.to && newTo <= after.to && prose.test(before.text) && prose.test(after.text);
  });
  return plain;
}

export function ratioSyncExtension(syntax: () => MarkdownSyntax | undefined, composing: () => boolean) {
  return [
    pendingRatios,
    invertedEffects.of(tr => tr.effects.some(e => e.is(setPending))
      ? [setPending.of(tr.startState.field(pendingRatios))] : []),
    EditorState.transactionFilter.of(tr => {
      if (!tr.docChanged || tr.annotation(Transaction.remote) || tr.isUserEvent("undo") || tr.isUserEvent("redo")
        || composing() || tr.isUserEvent("input.type.compose") || onlyProse(tr)) return tr;
      // Patch offsets are relative to the edited text. CodeMirror composes
      // both edits and maps the caret and effects into the final document.
      const patch = ratioPatch(tr.startState, tr.newDoc, tr.changes, syntax());
      return patch ? [tr, patch] : tr;
    }),
  ];
}
