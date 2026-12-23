import { parameterLocale } from "../../features/help/parameterLocale";
import { t, useUiLanguage } from "../../i18n";
import { createPortal } from "react-dom";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { currentParam, type FormatCommand, type KmarkFormatting, type ToolbarState } from "../../adapters/editor/codeMirrorKmarkFormatting";
import { loadLocalFontFamilies } from "../../features/kmark-completion/adapter/localFontFamilies";
import type { KmarkParamGroup, KmarkParamSpec } from "../../features/kmark-completion/core/types";
import { canonicalKmarkValue, findKmarkParamSpec, isValidKmarkValue } from "../../features/kmark-completion/schema/kmarkParamSpecs";
import { kmarkFontSizePresets, KMARK_LENGTH_VALUE_PRESETS, KMARK_PAGE_LENGTH_VALUE_PRESETS, KMARK_SIZE_VALUE_PRESETS } from "../../features/kmark-completion/schema/kmarkValuePresets";
import { DetailsCategories, DetailsList, detailOptions, detailsSession, useDetailDraft, type DetailsSession, type FieldDraft, type RatioDraft } from "./KmarkFormatDetails";
import { FormatIcon, type FormatIconName } from "./KmarkFormatIcon";

export const ALIGNMENT_CHOICES = [["left", "左揃え"], ["center", "中央揃え"], ["right", "右揃え"]] as const;

const sources = {
  direct: "直接指定", scope: "範囲から継承", preset: "スタイル", default: "既定",
  markdown: "Markdown", mixed: "混在", parent: "親の値を継承",
};
const palette = [
  "#171717", "#525252", "#737373", "#a3a3a3", "#d4d4d4", "#f5f5f5", "#ffffff",
  "#b91c1c", "#c2410c", "#ca8a04", "#15803d", "#0e7490", "#1d4ed8", "#6d28d9",
  "#ef4444", "#f97316", "#facc15", "#22c55e", "#06b6d4", "#3b82f6", "#a855f7",
  "#fecaca", "#fed7aa", "#fef08a", "#bbf7d0", "#a5f3fc", "#bfdbfe", "#e9d5ff",
];

type PanelProps = {
  readonly state: ToolbarState;
  readonly formatting: KmarkFormatting;
  readonly anchor: HTMLElement;
  readonly panel: string;
  readonly mobile: boolean;
  readonly keepPanel?: (revision: number) => void;
  readonly close: () => void;
};

function groupForTarget(targets: readonly string[]): KmarkParamGroup {
  for (const group of ["model", "video", "table", "mermaid", "image", "toc", "heading"] as const) {
    if (targets.includes(group)) return group;
  }
  return "text";
}

export function choices(spec: KmarkParamSpec, state: ToolbarState) {
  if (spec.control === "style") return state.inspection.presets;
  if (spec.control === "toggle") return ["true", "false"];
  if (spec.values?.length) return spec.values.filter(value => canonicalKmarkValue(spec.name, value) === value);
  if (spec.name.endsWith("font_size")) return kmarkFontSizePresets(spec.name);
  if (spec.rule === "physicalLength") return KMARK_PAGE_LENGTH_VALUE_PRESETS;
  if (spec.rule === "size") return KMARK_SIZE_VALUE_PRESETS;
  return spec.control === "length" ? KMARK_LENGTH_VALUE_PRESETS : [];
}

export function displayValue(value: string): string {
  switch (value) {
    case "true": return t("オン");
    case "false": return t("オフ");
    case "vertical": return t("縦");
    case "horizontal": return t("横");
    case "left": return t("左");
    case "right": return t("右");
    case "center": return t("中央");
    case "top": return t("上");
    case "bottom": return t("下");
    case "stretch": return t("引き伸ばす");
    case "row": return t("横並び");
    case "column": return t("縦並び");
    case "top_left": return t("左上");
    case "top_right": return t("右上");
    case "bottom_left": return t("左下");
    case "bottom_right": return t("右下");
    default: return value;
  }
}

const choiceIcons: Record<string, FormatIconName> = {
  true: "true", false: "false", left: "left", center: "center", right: "right", top: "top", bottom: "bottom",
  stretch: "stretch", row: "row", column: "column", vertical: "vertical", horizontal: "horizontal", table: "table",
};
const positions = ["top_left", "top", "top_right", "left", "center", "right", "bottom_left", "bottom", "bottom_right"];

function ChoiceButtons({ label, name, options, value, disabled, choose }: {
  label: string; name: string; options: readonly string[]; value: string; disabled?: boolean;
  choose: (next: string) => void;
}) {
  const grid = name === "object_position";
  const source = grid ? positions.filter(option => options.includes(option)) : options;
  return <div className="kmark-field__choices" role="group" aria-label={label} data-grid={grid || undefined}>
    {source.map((option, index) => {
      const icon = option === "center" && name.endsWith("valign") ? "middle" : choiceIcons[option];
      const caption = name === "ratio" ? t(option === "table" ? "表の列幅" : option === "row" ? "横に分割" : "縦に分割") : displayValue(option);
      return <button key={option} type="button" data-value={option} disabled={disabled}
        aria-label={caption} title={caption} aria-pressed={value === option} onClick={() => choose(option)}>
        {grid ? <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
          <rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" />
          <circle cx={6.5 + (index % 3) * 5.5} cy={6.5 + Math.floor(index / 3) * 5.5} r="2.4" fill="currentColor" />
        </svg> : <>
          {icon && <FormatIcon name={icon} />}
          {caption}
        </>}
      </button>;
    })}
  </div>;
}

function ResetDraft({ reset }: {reset: () => void}) {
  return <button type="button" aria-label={t("現在値に戻す")} title={t("現在値に戻す")} onClick={reset}>
    <FormatIcon name="reset" size={15} /><span>{t("現在値に戻す")}</span>
  </button>;
}

function RatioField({ spec, state, apply, preferTable, available, session }: {
  spec: KmarkParamSpec;
  state: ToolbarState;
  apply: (command: FormatCommand) => void;
  preferTable: boolean;
  available: boolean;
  session?: DetailsSession;
}) {
  const { ratioTable, ratioLayout, details } = state.inspection;
  const table = details.tableRatio;
  const { label, description, constraints } = parameterLocale(spec.name, useUiLanguage()) ?? spec;
  const id = useId();
  const defaultAxis = table && preferTable ? "table" : ratioLayout?.direction ?? "row";
  const { draft, update: save, reset } = useDetailDraft<RatioDraft>(session?.ratios.get(state.inspection), { axis: defaultAxis }, next => {
    if (next) session?.ratios.set(state.inspection, next);
    else session?.ratios.delete(state.inspection);
  });
  const axis = draft.axis === "table" && !table ? defaultAxis : draft.axis;
  const isTable = axis === "table";
  const scope = isTable ? "block" : "scope";
  const target = isTable ? ratioTable : ratioLayout;
  const key = isTable ? "table" : "layout";
  const equal = target?.equalValue ?? "";
  const value = draft[key] ?? target?.value ?? equal;
  const update = (text: string) => save({ ...draft, axis, [key]: text });
  const count = target?.count ?? 0;
  const disabled = !available || !count;
  const matches = target?.wrap || value.split(/[:,]/u).length === count;
  const valid = !disabled && matches && isValidKmarkValue(spec, value.trim());
  const canClear = !disabled && target?.source === (isTable ? "direct" : "scope");
  const presets = spec.values?.filter(v => (target?.wrap || v.split(":").length === count) && v !== "1:1" && v !== "1:1:1");
  return (
    <form className="kmark-field" onSubmit={event => {
      event.preventDefault();
      if (!valid) return;
      const ratio = value.trim();
      update(ratio);
      apply({ action: "set", scope, values: isTable || axis === target?.direction ? { ratio } : { layout: axis, ratio } });
    }}>
      <div className="kmark-field__heading">
        <label className="kmark-field__key" htmlFor={id}>{label}<code>ratio</code></label>
        <span>{t(sources[target?.source ?? "default"])}</span>
      </div>
      <ChoiceButtons label={t("適用範囲")} name="ratio" value={axis} disabled={!available}
        options={table ? ["table", "row", "column"] : ["row", "column"]}
        choose={next => save({ ...draft, axis: next })} />
      <div className="kmark-field__value">
        <input value={value} id={id} disabled={disabled} type="text" autoComplete="off" spellCheck={false}
          placeholder={count === 1 ? "1" : count === 2 ? "1:2" : "80px:1:2"} aria-invalid={!!value && !valid}
          onFocus={event => event.target.select()} onChange={event => update(event.target.value)} />
        <span>{t("対象数 {count}").replace("{count}", String(count))}</span>
      </div>
      <div className="kmark-field__presets">
        <button type="button" disabled={disabled} onClick={() => update(equal)}>{t("均等分割")}</button>
        {presets?.map(v => <button type="button" key={v} disabled={disabled} aria-pressed={v === value} onClick={() => update(v)}>{v}</button>)}
      </div>
      <div className="kmark-field__hint">{description}<div>{constraints}</div><div>{spec.units.join(" / ")}</div></div>
      {(disabled || state.message || (value && !valid)) && <div className="kmark-field__error" role="status">
        {t(state.message || (disabled ? "現在の対象には適用できない" : matches ? "値を確認" : "対象数と比率の数を一致させる"))}
      </div>}
      <div className="kmark-field__buttons">
        {session && <ResetDraft reset={reset} />}
        <button type="button" disabled={!canClear} onClick={() => apply({ action: "clear", keys: ["ratio"], scope })}>{t("指定を削除")}</button>
        <button type="submit" className="kmark-field__apply" disabled={!valid}>{t("適用")}</button>
      </div>
    </form>
  );
}

// Resolve toolbar choices to the same parameter as the paper settings panel.
// This keeps help, validation, current value, undo and history on the same key.
function fieldSpec(base: KmarkParamSpec, target: FieldDraft["scope"]) {
  if (base.name !== "font_family" && base.name !== "font_size") return base;
  if (target === "document") return findKmarkParamSpec("page_" + base.name)!;
  if (target === "header") return findKmarkParamSpec("page_header_" + base.name)!;
  if (target === "heading" && base.name === "font_family") return findKmarkParamSpec("page_heading_font_family")!;
  return base;
}

function FormatField({ base, spec, state, apply, available, draft, update, details }: {
  base: KmarkParamSpec;
  spec: KmarkParamSpec;
  state: ToolbarState;
  apply: (command: FormatCommand) => void;
  available?: boolean;
  draft: FieldDraft;
  update: (next?: FieldDraft) => void;
  details: boolean;
}) {
  const font = base.name === "font_family" || base.name === "font_size";
  const target = draft.scope;
  const scope = target === "header" || target === "heading" ? "document" : target;
  const documentFont = spec !== base;
  const { name, control, rule } = spec;
  const { contexts } = base;
  const { label, description, constraints } = parameterLocale(name, useUiLanguage()) ?? spec;
  const param = currentParam(state, name);
  const value = draft.value ?? (param?.mixed ? "" : param?.value ?? spec.defaultValue ?? "");
  const setValue = (next: string) => update({ value: next, scope: target });
  const setScope = (next: FieldDraft["scope"]) => update({ ...draft, scope: next });
  const [fonts, setFonts] = useState<readonly string[]>([]);
  const id = useId();
  const options = control === "font" ? fonts : choices(spec, state);
  const select = control === "select" || control === "toggle" || control === "style";
  const buttons = control === "toggle" || (control === "select" && (
    name === "object_position" || options.length <= 4 && options.every(option => option in choiceIcons)
  ));
  const optional = rule === "optionalText";
  const isPage = base.group === "page";
  const editable = Boolean(param?.applicable);
  const disabled = documentFont ? !editable : !(available ?? editable);
  const text = optional || control === "font" || rule === "text" ? value : value.trim();
  const needsSelection = (scope === "selection" || scope === "inline") && !state.hasSelection;
  const missingStyle = control === "style" && !options.includes(value);
  const valid = !disabled && !needsSelection && !missingStyle
    && (text.length > 0 || optional) && isValidKmarkValue(spec, text || '""');
  const reason = !editable ? (state.inspection.protected ? "コードやコメントの内部には適用できない" : "現在の対象には適用できない")
    : disabled ? "先にスタイルを定義" : needsSelection ? "対象範囲を選択してください" : null;
  const source = name in state.pending ? "次の入力" : param?.mixed ? "混在" : sources[param?.source ?? "default"];
  const inline = contexts.includes("inline") && base.group === "text";
  const rangeLabel = inline && (state.hasSelection || state.inspection.canType) ? (state.hasSelection ? "選択した文字" : "次に入力する文字")
    : spec.group === "style" && name === "define" ? "現在の書式を定義"
    : spec.group === "layout" ? "現在のレイアウトまたは選択ブロック" : (state.hasSelection ? "選択ブロック" : "現在のブロック");
  const commit = (next: string) => {
    setValue(next);
    apply({ action: "set", values: { [name]: next }, scope });
  };
  const isDirect = param?.source === "direct" || param?.source === "mixed";
  const editsScope = documentFont || isPage || spec.group === "layout" || scope === "scope";
  const canClear = editable && !needsSelection && (isDirect || (editsScope && param?.source === "scope") || name in state.pending);

  return (
    <form className="kmark-field" onSubmit={event => {
      event.preventDefault();
      if (valid) commit(text);
    }}>
      <div className="kmark-field__heading">
        <label className="kmark-field__key" htmlFor={buttons ? undefined : id}>{label}<code>{name}</code></label>
        <span>{t(source)}</span>
      </div>
      <div className="kmark-field__value">
        {control === "color" && (
          <input type="color" aria-label={t("色を選択")} disabled={disabled}
            value={/^#[\da-f]{6}$/iu.test(value) ? value : "#000000"}
            onChange={event => setValue(event.target.value)} />
        )}
        {buttons ? (
          <ChoiceButtons label={label} name={name} value={value} options={options} choose={setValue} disabled={disabled} />
        ) : select ? (
          <select value={value} id={id} disabled={disabled} onChange={event => setValue(event.target.value)}>
            {!options.includes(value) && <option value={value}>{value || t(param?.mixed ? "混在" : "選択")}</option>}
            {options.map(option => <option key={option} value={option}>{displayValue(option)}</option>)}
          </select>
        ) : (
          <>
            <input value={value} id={id} disabled={disabled} type="text" autoComplete="off" spellCheck={false}
              list={id + "-options"} aria-invalid={text !== "" && !disabled && !valid}
              inputMode={control === "number" ? "decimal" : "text"}
              placeholder={param?.mixed ? t("混在") : spec.defaultValue || t(spec.units.length ? "値と単位" : "値を入力")}
              onFocus={event => {
                event.target.select();
                if (control === "font" && !fonts.length) void loadLocalFontFamilies().then(setFonts);
              }}
              onChange={event => setValue(event.target.value)}
            />
            <datalist id={id + "-options"}>
              {options.map(option => <option value={option} key={option} />)}
            </datalist>
          </>
        )}
      </div>
      {control === "color" && !disabled && (
        <div className="kmark-field__palette">
          {palette.map(color => <button type="button" aria-label={color} title={color} key={color}
            aria-pressed={value === color} style={{ backgroundColor: color }} onClick={() => setValue(color)} />)}
        </div>
      )}
      {!select && control !== "color" && control !== "font" && options.length > 0 && options.length <= 12 && (
        <div className="kmark-field__presets">
          {options.map(option => <button type="button" key={option} disabled={disabled}
            aria-pressed={option === value} onClick={() => setValue(option)}>{displayValue(option)}</button>)}
        </div>
      )}
      <div className="kmark-field__scope">
        <span>{t("適用範囲")}</span>
        {isPage || (contexts.includes("scope") && spec.group !== "layout") ? (
          <select aria-label={t("適用範囲")} value={target} disabled={disabled && !(font && state.inspection.params["page_" + base.name]?.applicable)}
            onChange={event => setScope(event.target.value as FieldDraft["scope"])}>
            {isPage ? <>
              <option value="auto">{t(state.inspection.hasPageScope ? "現在の用紙設定範囲" : "文書全体（既定）")}</option>
              {(state.inspection.hasPageScope || scope === "document") && <option value="document">{t("文書全体")}</option>}
              <option value="section">{t("明示改ページ区間")}</option>
              <option value="selection" disabled={!state.hasSelection}>{t("選択ブロック")}</option>
            </> : <>
              <option value="auto">{t(rangeLabel)}</option>
              {inline && contexts.includes("single") && <option value="block">{t("段落全体")}</option>}
              {name === "use" && (state.hasSelection || scope === "inline") &&
                <option value="inline" disabled={!state.hasSelection}>{t("選択した文字")}</option>}
              <option value="scope">{t("ブロックを範囲指定")}</option>
              {font && <>
                <option value="document">{t("文書全体")}</option>
                <option value="header">{t("ヘッダー")}</option>
                {base.name === "font_family" && <option value="heading">{t("見出し")}</option>}
              </>}
            </>}
          </select>
        ) : <span>{t(rangeLabel)}</span>}
      </div>
      <div className="kmark-field__hint">
        {documentFont ? t("文書全体の用紙表示と印刷に反映") : description}
        {constraints && <div>{constraints}</div>}
        {spec.units.length > 0 && <div>{spec.units.join(" / ")}</div>}
      </div>
      {(reason || state.message || (text && !valid)) && <div className="kmark-field__error" role="status">
        {t(reason || state.message || "値を確認")}
      </div>}
      <div className="kmark-field__buttons">
        {details && <ResetDraft reset={() => update()} />}
        <button type="button" disabled={!canClear} onClick={() => apply({ action: "clear", keys: [name], scope })}>
          {t("指定を削除")}
        </button>
        <button type="submit" className="kmark-field__apply" disabled={!valid}>{t("適用")}</button>
      </div>
    </form>
  );
}

export function useToolbarPanel(anchor: HTMLElement, mobile: boolean) {
  const panelRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = panelRef.current;
    if (!element) return;
    const viewport = window.visualViewport;
    const toolbar = anchor.closest(".kmark-tools");
    const position = () => {
      const target = anchor.getBoundingClientRect();
      const width = viewport?.width ?? window.innerWidth;
      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      const left = viewport?.offsetLeft ?? 0;
      element.style.maxWidth = Math.max(0, width - 12) + "px";
      const editor = anchor.closest(".kmark-editor-column")?.getBoundingClientRect();
      const end = editor && editor.width > element.offsetWidth + 12 ? editor.right - 6 : left + width - 6;
      const x = mobile ? left + (width - element.offsetWidth) / 2 : Math.min(target.left, end - element.offsetWidth);
      element.style.left = Math.max(left + 6, Math.min(x, left + width - element.offsetWidth - 6)) + "px";
      const below = top + height - target.bottom;
      const above = target.top - top;
      const opensAbove = above > below;
      const space = Math.max(above, below);
      element.style.maxHeight = Math.min(height - 12, Math.max(140, space - 12)) + "px";
      element.style.top = Math.max(top + 6, opensAbove ? target.top - element.offsetHeight - 6 : target.bottom + 6) + "px";
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(element);
    observer.observe(anchor);
    if (toolbar) {
      // Changing the split can move an unchanged button to another row.
      observer.observe(toolbar);
      toolbar.addEventListener("scroll", position);
    }
    window.addEventListener("resize", position);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    element.focus({ preventScroll: true });
    return () => {
      observer.disconnect();
      toolbar?.removeEventListener("scroll", position);
      window.removeEventListener("resize", position);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, [anchor, mobile]);

  return panelRef;
}

export function KmarkFormatPanel({ state, formatting, anchor, mobile, panel, close, keepPanel }: PanelProps) {
  const language = useUiLanguage();
  const local = (spec: KmarkParamSpec) => parameterLocale(spec.name, language) ?? spec;
  const details = panel === "details" || panel === "style" || panel === "page";
  const session = details ? detailsSession(anchor, formatting) : undefined;
  const previous = panel === "details" ? session?.selection : undefined;
  const [fields, setFields] = useState(() => new Map(session?.fields));
  const initial = panel === "style" || panel === "page" ? panel : groupForTarget(state.inspection.targets);
  const [group, setGroup] = useState<KmarkParamGroup | undefined>(previous ? previous.group : initial);
  const [name, setName] = useState(previous?.name ?? (panel === "page" ? "page_size" :
    panel === "style" && state.inspection.presets.length ? "use" : panel));
  const [search, setSearch] = useState(previous?.search ?? "");
  const listId = useId();
  const [migrationCount, setMigrationCount] = useState(() =>
    panel === "migrateItalic" ? formatting.legacyItalicCount() : null);
  const panelRef = useToolbarPanel(anchor, mobile);
  useLayoutEffect(() => {
    const root = panelRef.current;
    if (!session || !root) return;
    if (panel === "details") root.scrollTop = session.panelScroll;
    return () => { session.panelScroll = root.scrollTop; };
  }, [panel, panelRef, session]);
  const query = search.toLowerCase().trim();
  const options = useMemo(() => details ? detailOptions(state.inspection.details, group, query ? spec => {
    const { label, description } = parameterLocale(spec.name, language) ?? spec;
    return [spec.name, label, description, ...(spec.aliases ?? [])].some(text => text.toLowerCase().includes(query));
  } : undefined) : [], [details, state.inspection.details, group, query, language]);
  const option = options.find(item => item.spec.name === name) ?? options[0];
  const selected = details ? option?.spec : findKmarkParamSpec(name);
  const draft: FieldDraft = fields.get(selected?.name ?? "") ?? { scope: selected?.group === "layout" ? "scope" : "auto" };
  const field = selected && fieldSpec(selected, draft.scope);
  const updateField = (next?: FieldDraft) => {
    if (!selected) return;
    const updated = new Map(fields);
    if (next) updated.set(selected.name, next);
    else updated.delete(selected.name);
    if (session) session.fields = updated;
    setFields(updated);
  };
  const selectedLabel = selected && local(selected).label;
  const title = migrationCount !== null ? t("旧斜体記法を変換")
    : details ? t("書式の詳細設定") : panel === "column-align" ? t("列の配置") : selectedLabel;
  const dismiss = () => {
    close();
    formatting.focus();
  };
  const apply = (command: FormatCommand) => {
    if (keepPanel && command.action === "set" && selected) {
      formatting.run(command, state.revision, undefined, revision => {
        // Pin an implicit first result even if the edit changes availability.
        setName(selected.name);
        keepPanel(revision);
      });
    } else if (formatting.run(command, state.revision)) close();
  };

  return createPortal(
    <div className="kmark-format-panel" data-details={details && migrationCount === null || undefined}
      data-compact={mobile || undefined} ref={panelRef} role="dialog" tabIndex={-1}
      aria-label={title}>
      <header>
        <strong>{title}</strong>
        {migrationCount === null && field && <button type="button" aria-label={t("{label} のヘルプ").replace("{label}", local(field).label)} title={t("この項目のヘルプ")}
          onClick={() => {
            close();
            window.dispatchEvent(new CustomEvent("kmark-context-help", { detail: "param." + field.name }));
          }}><FormatIcon name="help" /></button>}
        <button type="button" onClick={dismiss} aria-label={t("書式設定を閉じる")}><FormatIcon name="close" /></button>
      </header>
      {migrationCount !== null ? <div className="kmark-field">
        <p role="status">{migrationCount === 0 ? t("変換対象なし")
          : t("文書全体で _文字_ を *文字* に置き換えます。新しく付けた下線も斜体に変わります。")}</p>
        <div className="kmark-field__buttons">
          <button type="button" autoFocus onClick={dismiss}>{t("キャンセル")}</button>
          {migrationCount > 0 && <button type="button" onClick={() => apply({ action: "migrateItalic" })}>
            {t("{count}件を変換").replace("{count}", String(migrationCount))}
          </button>}
        </div>
      </div> : <>
      {details && <div className="kmark-details__search">
        <FormatIcon name="search" size={16} />
        <input type="search" aria-label={t("パラメータを検索")} aria-controls={listId}
          placeholder={t("すべての分類から検索")} value={search}
          onChange={event => {
            const next = event.target.value;
            if (!next.trim()) setGroup(group ?? selected?.group ?? initial);
            else if (!query) setGroup(undefined);
            setSearch(next);
            setName("");
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !["ArrowDown", "Enter"].includes(event.key)) return;
            event.preventDefault();
            panelRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]')?.focus();
          }} />
      </div>}
      {details && <DetailsCategories availableGroups={state.inspection.details.availableGroups}
        group={group} resultGroup={group ? undefined : selected?.group} choose={next => {
          setGroup(query && group === next ? undefined : next);
          setName(query && selected ? selected.name : "");
        }} />}
      <div className={details ? "kmark-details__body" : undefined}>
      {session && <DetailsList id={listId} session={session} selected={selected} options={options} group={group}
        search={search} choose={setName} />}
      {panel === "column-align" && <div className="kmark-field__buttons">
        {ALIGNMENT_CHOICES.map(([value, label]) =>
          <button key={value} type="button"
            aria-pressed={state.columnAlignment?.mixed ? "mixed" : state.columnAlignment?.value === value}
            onClick={() => {
              if (formatting.currentRevision() === state.revision && formatting.alignTable(value)) close();
            }}><FormatIcon name={value} />{t(label)}</button>)}
      </div>}
      {selected?.name === "ratio"
        ? <RatioField session={session} key={group} preferTable={!group || group === "table"}
            available={option?.available ?? false} state={state} spec={selected} apply={apply} />
        : selected && field && <FormatField details={details} key={selected.name} available={option?.available}
            state={state} base={selected} spec={field} draft={draft} update={updateField} apply={apply} />}
      </div>
      {details && <div className="kmark-format-panel__footer">
        <button type="button" onClick={() => apply({ action: "clear" })} disabled={state.inspection.protected}>
          {t("直接書式をクリア")}
        </button>
        <button type="button" title={t("文書内の判別可能な旧記法を正規名に変更。元に戻す操作が可能")}
          onClick={() => apply({ action: "migrate" })}>{t("文書の旧記法を変換")}</button>
        <button type="button" onClick={() => setMigrationCount(formatting.legacyItalicCount())}>
          {t("旧斜体記法を変換")}
        </button>
      </div>}
      </>}
    </div>, document.body,
  );
}
