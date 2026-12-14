import type { FormatHistoryActionPayload as Action, FormatHistoryEntryPayload as Entry } from "../../contracts/generated";
import type { BlockInsert } from "../../domain/kmarkFormat";
import type { FormatHistoryItem } from "../../domain/formatHistory";
import { createWebJsonStateStore } from "../../infra/webStateStore";
import { invokeTauriCommand, listenTauriEvent } from "../../infra/tauriCommand";
import { isTauri } from "../../runtime/runtime";
import { reduceFormatHistoryWithWasm } from "../../wasm/kmarkWeb";
import { pickMarkdownAsset } from "./browserMarkdownAssetImporter";
import { t } from "../../i18n";

export type HistoryEntry = Entry;
const store = createWebJsonStateStore<Entry[]>({
  fileName: "format-history.json",
  storageKey: "kmark:state:format-history:v1",
  async normalize(input) {
    const text = await reduceFormatHistoryWithWasm(input, '{"kind":"load"}');
    return { text, value: JSON.parse(text) as Entry[] };
  },
});

async function apply(action: Action): Promise<Entry[]> {
  if (isTauri()) {
    return invokeTauriCommand<Entry[]>("format_history", { action }, "書式履歴を更新できませんでした。");
  }
  if (action.kind === "load") return store.load();
  return store.update(async entries => JSON.parse(await reduceFormatHistoryWithWasm(
    JSON.stringify(entries), JSON.stringify(action),
  )), action.kind !== "record");
}

// Keep edits, deletions, and the panel's initial load in the order they were
// requested. The persistent store performs cross-window read/modify/write.
let pending = Promise.resolve();
const subscribers = new Set<() => void>();
let failure = false;
export function changeHistory(action: Action): Promise<Entry[]> {
  const work = pending.then(() => apply(action));
  pending = work.then(() => {
    if (action.kind !== "load") {
      failure = false;
      subscribers.forEach(refresh => refresh());
    }
  }, () => { failure = true; });
  return work;
}

export function recordHistory(entry: Entry) {
  void changeHistory({ kind: "record", entry }).catch(() => {
    subscribers.forEach(refresh => refresh());
  });
}

export function observeHistory(onUpdate: (entries: Entry[], failed: boolean) => void) {
  let active = true;
  let stop: (() => void) | undefined;
  let request = 0;
  function refresh() {
    const current = ++request;
    void changeHistory({ kind: "load" }).then(entries => {
      if (active && current === request) onUpdate(entries, failure);
    }, () => { if (active && current === request) onUpdate([], true); });
  }
  subscribers.add(refresh);
  window.addEventListener("focus", refresh);
  const subscription = isTauri() ? listenTauriEvent("format-history-changed", refresh) : store.listen(refresh);
  void subscription.then(dispose => {
    if (active) { stop = dispose; refresh(); } else dispose();
  }, refresh);
  return () => {
    active = false;
    subscribers.delete(refresh);
    window.removeEventListener("focus", refresh);
    stop?.();
  };
}

type ImportAsset = (file: string, valid: () => boolean) => Promise<string | null>;
type Media = "image" | "video" | "model";

/** Resolve a stored local reference against its original document before
 * importing it into the destination. Never reuse a coincidental basename. */
async function restoreAsset(
  reference: string, kind: Media, origin: string | null, destination: string | null,
  valid: () => boolean, insertAsset: ImportAsset | undefined, replaced: () => void,
): Promise<string | null> {
  if (/^(?:https?:)?\/\//iu.test(reference)) return reference;
  if (!isTauri()) {
    // Assets materialized by a template are already resolvable from IndexedDB.
    if (/^assets-[0-9a-f]{32}\//u.test(reference)) return reference;
    const replacement = window.prompt(t("素材の参照先を確認または再指定してください。"), reference);
    return replacement?.trim() || null;
  }
  const source = await invokeTauriCommand<string | null>("resolve_history_asset", {
    origin, reference,
  }, "素材の参照先を確認できませんでした。");
  if (!valid()) return null;
  if (source && origin !== null && origin === destination) return reference;
  if (!source) replaced();
  const selected = source ?? await pickMarkdownAsset(kind);
  if (!selected || !valid() || !insertAsset) return null;
  const path = await insertAsset(selected, valid);
  if (!path || !valid()) return null;
  return path + (source ? reference.match(/[?#].*$/u)?.[0] ?? "" : "");
}

export function localizedBlock(block: BlockInsert): BlockInsert {
  return block.kind === "table" || block.kind === "layout"
    ? { ...block, label: t(block.kind === "table" ? "列" : "項目") } : block;
}

export async function prepareHistoryItem(
  entry: Entry, destination: string | null, valid: () => boolean, insertAsset?: ImportAsset,
): Promise<{ item: FormatHistoryItem; source?: Entry } | null> {
  const { item, origin } = entry;
  if (item.kind === "column") return { item };
  let source: Entry | undefined = origin && origin !== destination ? entry : undefined;
  const replaced = () => { source = undefined; };
  const values = { ...item.values };
  if (values.video_poster) {
    const poster = await restoreAsset(values.video_poster, "image", origin, destination, valid, insertAsset, replaced);
    if (!poster) return null;
    values.video_poster = poster;
  }
  if (item.kind === "format") return { item: { ...item, values }, source };
  let block = localizedBlock(item.block);
  if (block.kind === "media") {
    const path = await restoreAsset(block.path, block.media, origin, destination, valid, insertAsset, replaced);
    if (!path) return null;
    block = { ...block, path };
  }
  return { item: { kind: "insert", block, values }, source };
}
