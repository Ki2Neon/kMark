import { useEffect, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { changeHistory, localizedBlock, observeHistory, prepareHistoryItem, type HistoryEntry } from "../../adapters/browser/browserFormatHistory";
import type { KmarkFormatting, ToolbarState } from "../../adapters/editor/codeMirrorKmarkFormatting";
import type { FormatHistoryItem } from "../../domain/formatHistory";
import { parameterLocale } from "../../features/help/parameterLocale";
import { findKmarkParamSpec } from "../../features/kmark-completion/schema/kmarkParamSpecs";
import { t, useUiLanguage, type UiLanguage } from "../../i18n";
import { displayValue, useToolbarPanel } from "./KmarkFormatPanel";
import { FormatIcon, type FormatIconName } from "./KmarkFormatIcon";
import type { InsertAsset } from "./KmarkInsertPanel";
import "./kmarkHistoryPanel.css";

type Props = {
  formatting: KmarkFormatting;
  state: ToolbarState;
  anchor: HTMLElement;
  mobile: boolean;
  currentDocumentFilePath: string | null;
  onAssetInsert?: InsertAsset;
  close: () => void;
};

const mediaNames = { image: "画像", video: "動画", model: "3D モデル" };
const scopeNames = { auto: "自動", inline: "文字", block: "ブロック", scope: "範囲", page: "用紙", document: "文書全体", section: "セクション", selection: "選択範囲" };

function describe(item: FormatHistoryItem, language: UiLanguage) {
  let icon: FormatIconName = "text";
  let label = "";
  let value = "";
  let color: string | undefined;
  const fields = item.kind === "column" ? [] : Object.entries(item.values);
  const detail = fields.map(([name, v]) => name + ":" + v).join("  ");
  const title = (key: string) => parameterLocale(key, language)?.label ?? findKmarkParamSpec(key)?.label ?? key;
  let note = detail;
  if (item.kind === "column") {
    icon = item.alignment;
    label = t("列の配置");
    value = displayValue(item.alignment);
  } else if (item.kind === "format") {
    const [key, first] = fields[0];
    icon = findKmarkParamSpec(key)?.group ?? "text";
    label = title(key);
    value = displayValue(first);
    if (fields.length > 1) label += " +" + (fields.length - 1);
    if (findKmarkParamSpec(key)?.control === "color" && CSS.supports("color", first)) color = first;
    note = [t(scopeNames[item.scope]), fields.length > 1 ? detail : key].join(" · ");
  } else {
    const block = item.block;
    if (block.kind === "media") {
      icon = block.media;
      label = t(mediaNames[icon]);
      value = block.path.split(/[?#]/u)[0].split(/[\\/]/u).pop() || block.path;
      note = [block.alt, detail].filter(Boolean).join(" · ");
    } else if (block.kind === "sample") {
      icon = "dummy";
      label = title(block.key);
      value = block.key === "dummy_text" ? [block.value, block.language].filter(Boolean).join(" · ") : "";
    } else {
      icon = block.kind === "table" ? "table" : block.vertical ? "column" : "row";
      label = t(icon === "table" ? "表" : icon === "column" ? "縦並び" : "横並び");
      value = block.rows + " × " + block.columns;
    }
  }
  return { icon, label, value, color, note };
}

function applicable(item: FormatHistoryItem, state: ToolbarState) {
  if (state.blocked || state.inspection.protected) return false;
  if (item.kind === "column") return !!state.columnAlignment;
  const fenced = ["code", "mermaid", "plantuml"].includes(state.inspection.target);
  if (fenced && item.kind === "insert" && (item.block.kind !== "layout" || !state.hasSelection)) return false;
  if (fenced && item.kind === "format" && item.scope === "inline") return false;
  if (item.kind === "format") {
    if (!state.hasSelection && (item.scope === "selection" || (item.scope === "inline" && item.values.use))) return false;
    if (item.scope === "block" && item.values.ratio && !state.inspection.ratioTable) return false;
  }
  if (item.values.use && !state.inspection.presets.includes(item.values.use)) return false;
  return item.kind === "insert" || Object.keys(item.values).every(key => state.inspection.params[key]?.applicable);
}

export function KmarkHistoryPanel({ formatting, state, anchor, mobile, close, currentDocumentFilePath, onAssetInsert }: Props) {
  const language = useUiLanguage();
  const panel = useToolbarPanel(anchor, mobile);
  const [entries, setEntries] = useState<HistoryEntry[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => observeHistory((next, failed) => {
    setEntries(next);
    if (failed) setError("書式履歴を更新できませんでした。");
  }), []);
  async function apply(entry: HistoryEntry) {
    const valid = () => !!panel.current?.isConnected && formatting.currentRevision() === state.revision;
    if (busy || !valid()) return;
    setError("");
    setBusy(true);
    try {
      if (entry.item.kind === "insert") {
        const { block, values } = entry.item;
        const problem = formatting.validateInsert({ action: "insertBlock", block: localizedBlock(block), values }, state.revision);
        if (problem) { setError(problem); return; }
      }
      const prepared = await prepareHistoryItem(entry, currentDocumentFilePath, valid, onAssetInsert);
      if (!prepared || !valid()) return;
      const { item, source } = prepared;
      const ok = item.kind === "column" ? formatting.alignTable(item.alignment)
        : item.kind === "format" ? formatting.run({ action: "set", scope: item.scope, values: item.values }, state.revision, source)
        : formatting.run({ action: "insertBlock", block: item.block, values: item.values }, state.revision, source);
      if (ok) close();
      else setError(formatting.getSnapshot()?.message || "現在の対象には適用できない");
    } catch (e) { setError(e instanceof Error ? e.message : "アセットの取り込みに失敗しました。"); }
    finally { setBusy(false); }
  }
  async function remove(entry?: HistoryEntry) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setEntries(await changeHistory(entry ? { kind: "remove", entry } : { kind: "clear" }));
      setConfirm(false);
    } catch { setError("書式履歴を更新できませんでした。"); }
    finally { setBusy(false); }
  }
  function move(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const buttons = [...panel.current!.querySelectorAll<HTMLButtonElement>(".kmark-history__apply:enabled")];
    if (!buttons.length) return;
    e.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = index < 0 ? (e.key === "ArrowDown" ? 0 : buttons.length - 1)
      : (index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus();
  }
  return createPortal(
    <div ref={panel} className="kmark-format-panel kmark-history" tabIndex={-1} role="dialog" aria-label={t("履歴")} onKeyDown={move}>
      <header>
        <strong>{t("書式と挿入の履歴")}</strong>
        <button type="button" aria-label={t("書式設定を閉じる")} onClick={() => { close(); formatting.focus(); }}><FormatIcon name="close" /></button>
      </header>
      {error && <p role="alert">{t(error)}</p>}
      {!entries ? <p role="status">…</p> : !entries.length ? <p role="status">{t("適用した書式や挿入操作がここに表示されます。")}</p> :
        <ul>{entries.map(entry => {
          const { label, value, note, icon, color } = describe(entry.item, language);
          const allowed = applicable(entry.item, state);
          const summary = [label, value].filter(Boolean).join(" ");
          return <li key={JSON.stringify(entry)}>
            <button type="button" className="kmark-history__apply" disabled={!allowed || busy || confirm}
              title={allowed ? [summary, note].filter(Boolean).join("\n") : t("現在の対象には適用できない")}
              onClick={() => void apply(entry)}>
              <FormatIcon name={icon} />
              <span>{label}{note && <small>{note}</small>}</span>
              {color && <i aria-hidden="true" style={{ backgroundColor: color }} />}
              {value && <b>{value}</b>}
            </button>
            <button type="button" disabled={busy || confirm} title={t("履歴から削除")} aria-label={t("履歴から削除") + " " + summary}
              onClick={() => void remove(entry)}><FormatIcon name="close" size={15} /></button>
          </li>;
        })}</ul>}
      {!!entries?.length && <footer>
        {confirm && <button type="button" disabled={busy} onClick={() => setConfirm(false)}>{t("キャンセル")}</button>}
        <button type="button" disabled={busy} onClick={() => confirm ? void remove() : setConfirm(true)}>
          {t(confirm ? "すべての履歴を削除" : "履歴を消去")}
        </button>
      </footer>}
    </div>, document.body,
  );
}
