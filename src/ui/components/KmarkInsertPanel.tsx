import { useId, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import type { FormatCommand, KmarkFormatting, ToolbarState } from "../../adapters/editor/codeMirrorKmarkFormatting";
import { pickMarkdownAsset } from "../../adapters/browser/browserMarkdownAssetImporter";
import { insertRatio } from "../../adapters/browser/browserRustCore";
import type { BlockInsert } from "../../domain/kmarkFormat";
import type { KmarkParamContext, KmarkParamSpec } from "../../features/kmark-completion/core/types";
import { KMARK_PARAM_SPECS, findKmarkParamSpec, isValidKmarkValue } from "../../features/kmark-completion/schema/kmarkParamSpecs";
import { parameterLocale } from "../../features/help/parameterLocale";
import { GRID_LIMIT, gridCell, moveGridCell } from "../../features/table-assist/adapter/tableInsertDialogGeometry";
import { t, useUiLanguage } from "../../i18n";
import { isTauri } from "../../runtime/runtime";
import { choices, displayValue, useToolbarPanel } from "./KmarkFormatPanel";
import { FormatIcon } from "./KmarkFormatIcon";
import "./kmarkInsertPanel.css";

export type InsertAsset = (file: string, valid: () => boolean) => Promise<string | null>;
type PanelProps = {
  readonly state: ToolbarState;
  readonly formatting: KmarkFormatting;
  readonly anchor: HTMLElement;
  readonly mobile: boolean;
  readonly close: () => void;
  readonly onAssetInsert?: InsertAsset;
};

const entries = {
  table: "表", image: "画像", video: "動画", model: "3D モデル",
  row: "横並び", column: "縦並び", sample: "ダミー",
} as const;
type Entry = keyof typeof entries;
export const toolbarInsertEntries = (["table", "image", "video", "model"] as const)
  .map(name => ({ name, label: entries[name] }));
const sampleTargets = { dummy_text: "text", dummy_image: "image", dummy_movie: "video", dummy_3d: "model" } as const;
type Sample = keyof typeof sampleTargets;
const mediaOptions = ["width", "height", "margin", "padding"];
const alignedMedia = [...mediaOptions, "align", "valign"];
const primary: Partial<Record<KmarkParamContext, readonly string[]>> = {
  table: ["width", "ratio", "table_fit", "align", "valign"],
  scope: ["ratio", "gap", "layout_align", "layout_valign", "align", "valign", "padding", "margin"],
  image: alignedMedia,
  video: [...alignedMedia, "video_autoplay", "video_muted", "video_loop", "video_poster_time"],
  model: [...mediaOptions, "3d_view", "3d_projection", "3d_auto_rotate"],
  text: ["font_size", "align"],
};

function ParameterField({ spec, value, state, equal, change }: {
  spec: KmarkParamSpec; value: string; state: ToolbarState; equal?: string; change: (next: string) => void;
}) {
  const id = useId();
  const local = parameterLocale(spec.name, useUiLanguage()) ?? spec;
  const options = choices(spec, state);
  const valid = !value || isValidKmarkValue(spec, value);
  const select = spec.control === "select" || spec.control === "toggle" || spec.control === "style";
  const field = <label title={local.description}>
    <span>{local.label}</span>
    {select ? (
      <select value={value} name={spec.name} onChange={e => change(e.currentTarget.value)}>
        <option value="">{t("指定なし")}</option>
        {options.map(v => <option key={v} value={v}>{displayValue(v)}</option>)}
      </select>
    ) : <>
      <input name={spec.name} list={options.length ? id : undefined} value={value} aria-invalid={!valid}
        placeholder={equal ?? (spec.defaultValue || (spec.rule === "size" ? "80mm" : spec.units.slice(0, 3).join(" ")))}
        onFocus={equal ? event => event.currentTarget.select() : undefined}
        onChange={e => change(e.currentTarget.value)} />
      {!!options.length && <datalist id={id}>{options.map(v => <option key={v} value={v} />)}</datalist>}
    </>}
    {!valid && <small>{local.constraints || t("指定値または単位が不正")}</small>}
  </label>;
  return equal === undefined ? field : <div>
    {field}
    <button type="button" disabled={!equal} onClick={() => change(equal)}>{t("均等分割")}</button>
  </div>;
}

function InsertForm({ entry, state, formatting, close, onAssetInsert }: PanelProps & {entry: Entry}) {
  const language = useUiLanguage();
  const [size, setSize] = useState<[number, number]>([1, 1]);
  const [rows, columns] = size;
  const [settings, setSettings] = useState(false);
  const [sample, setSample] = useState<Sample>("dummy_text");
  const [count, setCount] = useState("400");
  const [lang, setLang] = useState("");
  const [path, setPath] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  // Resize from the last explicit edit. Moving across smaller cells in the
  // grid or temporarily clearing a dimension must not discard custom widths.
  const [ratioSize, setRatioSize] = useState<[number, number]>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    form.current?.querySelector<HTMLElement>('[role="grid"], input, select')?.focus({ preventScroll: true });
  }, [settings]);
  const grid = entry === "table" || entry === "row" || entry === "column";
  const media = entry === "image" || entry === "video" || entry === "model";
  const target = entry === "sample" ? sampleTargets[sample] : media ? entry : entry === "table" ? "table" : "scope";
  const basic = primary[target] ?? [];
  const configured = Object.keys(values);
  const detailsCount = configured.filter(key => !basic.includes(key)).length;
  const extra = KMARK_PARAM_SPECS.filter(spec => {
    if (basic.includes(spec.name) || spec.name === "layout" || spec.name === "define"
      || spec.name.startsWith("dummy_") || (spec.group === "page" && spec.name !== "page_valign")) return false;
    if (!spec.contexts.includes(target) && spec.name !== "use") return false;
    const local = parameterLocale(spec.name, language) ?? spec;
    return [spec.name, local.label, local.description, ...(spec.aliases ?? [])]
      .some(key => key.toLowerCase().includes(query.trim().toLowerCase()));
  });
  function gridRatio(r: number, c: number, value?: string) {
    if (!grid || ![r, c].every(n => Number.isInteger(n) && n >= 1 && n <= GRID_LIMIT)) return value ?? "";
    if (value && (!ratioSize || (r === ratioSize[0] && c === ratioSize[1]))) return value;
    return insertRatio(entry, r, c, value, value ? ratioSize : undefined);
  }
  function field(spec: KmarkParamSpec) {
    const ratio = grid && spec.name === "ratio";
    const equal = ratio ? gridRatio(rows, columns) : undefined;
    // Layouts always have tracks. For a table, equal widths stay a placeholder
    // until the user chooses them or explicitly types a ratio.
    const value = ratio && values.ratio ? gridRatio(rows, columns, values.ratio)
      : ratio && entry !== "table" && !ratioSize ? equal : values[spec.name];
    return <ParameterField key={spec.name} spec={spec} state={state} value={value ?? ""} equal={equal}
      change={next => {
        if (ratio) setRatioSize(equal ? size : undefined);
        const updated = { ...values };
        if (next) updated[spec.name] = next;
        else delete updated[spec.name];
        setValues(updated);
        setError("");
      }} />;
  }
  function command(r: number, c: number): FormatCommand {
    let block: BlockInsert;
    if (entry === "table") block = {kind: "table", rows: r, columns: c, label: t("列")};
    else if (entry === "row" || entry === "column") {
      block = {kind: "layout", vertical: entry === "column", rows: r, columns: c, label: t("項目")};
    } else if (entry === "sample") {
      block = {kind: "sample", key: sample, value: sample === "dummy_text" ? count : "true",
        language: sample === "dummy_text" && lang ? lang : undefined};
    } else block = {kind: "media", media: entry, path, alt};
    return {action: "insertBlock", block, values: grid && values.ratio
      ? { ...values, ratio: gridRatio(r, c, values.ratio) } : values};
  }
  const valid = () => !!form.current?.isConnected && formatting.currentRevision() === state.revision;
  async function submit(r: number, c: number) {
    if (busy || !valid()) return;
    const invalid = configured.find(key => {
      const spec = findKmarkParamSpec(key);
      return spec && !isValidKmarkValue(spec, values[key]);
    });
    if (invalid) {
      setQuery("");
      if (grid) setSettings(true);
      requestAnimationFrame(() => {
        const input = form.current?.elements.namedItem(invalid);
        if (!(input instanceof HTMLElement)) return;
        const details = input.closest("details");
        if (details) details.open = true;
        input.focus();
      });
      return;
    }
    const request = command(r, c);
    if (file) {
      const warning = formatting.validateInsert(request, state.revision);
      if (warning) { setError(warning); return; }
    }
    setBusy(true);
    try {
      let block = request.block;
      if (block?.kind === "media" && file && onAssetInsert) {
        const relative = await onAssetInsert(file, valid);
        if (!relative || !valid()) return;
        block = { ...block, path: relative };
      }
      if (valid()) {
        if (formatting.run({ ...request, block }, state.revision)) close();
        else setError(formatting.getSnapshot()?.message || "現在の対象には適用できない");
      }
    } catch {
      setError("アセットの取り込みに失敗しました。");
    } finally { setBusy(false); }
  }
  async function chooseFile() {
    if (!media || busy) return;
    setBusy(true);
    try {
      const selected = await pickMarkdownAsset(entry);
      if (selected && valid()) { setPath(selected); setFile(selected); setError(""); }
    } catch { setError("ファイルを選択できませんでした。"); }
    finally { setBusy(false); }
  }
  const dimensions = t("{rows} 行 × {columns} 列").replace("{rows}", String(rows)).replace("{columns}", String(columns));
  function cell(event: MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return gridCell(event, bounds, bounds.width / GRID_LIMIT);
  }
  function selectCell(next: [number, number]) {
    setSize(next);
    setError("");
    if (!settings) void submit(...next);
  }
  return <form ref={form} className="kmark-insert" onSubmit={e => { e.preventDefault(); void submit(...size); }}>
    <fieldset disabled={busy}>
      {grid && <>
        <div className="kmark-insert__bar">
          <strong aria-live="polite">{dimensions}</strong>
          <button type="button" aria-expanded={settings} onClick={() => {
            if (settings) setSize(([r, c]) => [r, c].map(n => Math.min(GRID_LIMIT, Math.max(1, Math.round(n)))) as [number, number]);
            setSettings(!settings);
          }}>{t("挿入設定")}{configured.length ? " (" + configured.length + ")" : ""} {settings ? "▴" : "▾"}</button>
        </div>
        {!settings && <div className="kmark-insert__grid" role="grid" tabIndex={0}
          aria-label={dimensions} aria-rowcount={GRID_LIMIT} aria-colcount={GRID_LIMIT}
          onPointerMove={e => { if (e.pointerType !== "touch") setSize(cell(e)); }}
          onClick={e => selectCell(cell(e))}
          onKeyDown={e => {
            const next = moveGridCell(e.key, rows, columns);
            if (next) { e.preventDefault(); setSize(next); }
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectCell(size); }
          }}>
          <div style={{width: columns * 100 / GRID_LIMIT + "%", height: rows * 100 / GRID_LIMIT + "%"}} />
        </div>}
        {settings && <div className="kmark-insert__fields">{[t("行数"), t("列数")].map((label, i) =>
          <label key={label}>{label}<input type="number" min="1" max={GRID_LIMIT} required value={size[i] || ""}
            onChange={e => {const n = Number(e.currentTarget.value); setSize(i ? [rows, n] : [n, columns]); setError("");}} /></label>)}</div>}
      </>}
      {media && <>
        <label>{t("参照先")}
          <div className="kmark-insert__file">
            <input required value={path} placeholder={entry === "image" ? "photo.png" : entry === "video" ? "video.mp4" : "model.glb"}
              onChange={e => {setPath(e.currentTarget.value); setFile(null); setError("");}} />
            {isTauri() && onAssetInsert && <button type="button" onClick={() => void chooseFile()}>{t("ファイルを選択")}</button>}
          </div>
        </label>
        {file && <small>{t("挿入時に文書と同じフォルダーへコピー")}</small>}
        <label>{t("代替文")}<input value={alt} onChange={e => setAlt(e.currentTarget.value)} /></label>
      </>}
      {entry === "sample" && <>
        <label>{t("種類")}<select value={sample} onChange={e => {
          setSample(e.currentTarget.value as Sample); setValues({}); setQuery(""); setError("");
        }}>
          {(Object.keys(sampleTargets) as Sample[]).map(k => <option key={k} value={k}>
            {parameterLocale(k, language)?.label ?? findKmarkParamSpec(k)?.label}</option>)}
        </select></label>
        {sample === "dummy_text" && <div className="kmark-insert__fields">
          <label>{t("文字数")}<input required type="number" min="1" max={findKmarkParamSpec("dummy_text")?.max}
            value={count} onChange={e => setCount(e.currentTarget.value)} /></label>
          <label>{t("言語")}<select value={lang} onChange={e => setLang(e.currentTarget.value)}>
            <option value="">{t("表示言語に合わせる")}</option>
            <option value="ja">日本語</option><option value="en">English</option><option value="ko">한국어</option><option value="vi">Tiếng Việt</option>
            <option value="zh-Hans">简体中文</option><option value="zh-Hant">繁體中文</option>
          </select></label>
        </div>}
      </>}
      {(!grid || settings) && <>
        <div className="kmark-insert__fields">{basic.map(key => {
          const spec = findKmarkParamSpec(key);
          return spec && field(spec);
        })}</div>
        <details>
          <summary>{t("詳細設定")}{detailsCount ? " (" + detailsCount + ")" : ""}</summary>
          <input type="search" aria-label={t("パラメータを検索")} placeholder={t("名前・キーで検索")}
            value={query} onChange={e => setQuery(e.currentTarget.value)} />
          <div className="kmark-insert__fields">{extra.map(field)}</div>
        </details>
      </>}
      {error && <div role="alert">{t(error)}</div>}
      {(!grid || settings) && <button className="kmark-field__apply" type="submit">{t("挿入")}</button>}
    </fieldset>
  </form>;
}

export function KmarkInsertPanel(props: PanelProps & { initialEntry?: Entry }) {
  const { anchor, mobile, close, formatting } = props;
  const panel = useToolbarPanel(anchor, mobile);
  const [entry, setEntry] = useState<Entry | null>(props.initialEntry ?? null);
  const title = t(entry ? entries[entry] : "挿入");
  return createPortal(
    <div className="kmark-format-panel kmark-insert-panel" ref={panel} role="dialog" tabIndex={-1} aria-label={title}>
      <header>
        {entry && <button type="button" aria-label={t("戻る")} onClick={() => setEntry(null)}><FormatIcon name="back" /></button>}
        <strong>{title}</strong>
        <button type="button" aria-label={t("書式設定を閉じる")} onClick={() => {close(); formatting.focus();}}><FormatIcon name="close" /></button>
      </header>
      {entry ? <InsertForm entry={entry} {...props} /> : <div className="kmark-insert__menu">
        {(Object.keys(entries) as Entry[]).map(key => <button type="button" key={key} onClick={() => setEntry(key)}>
          <FormatIcon name={key === "sample" ? "dummy" : key} />
          {t(entries[key])}
        </button>)}
      </div>}
    </div>, document.body);
}
