import { useContext, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { MarkdownDecoration } from "../../domain/kmarkFormat";
import { currentParam, isFormatOn, type KmarkFormatting } from "../../adapters/editor/codeMirrorKmarkFormatting";
import { t, useUiLanguage } from "../../i18n";
import { ALIGNMENT_CHOICES, KmarkFormatPanel, useToolbarPanel } from "./KmarkFormatPanel";
import { FormatIcon } from "./KmarkFormatIcon";
import { stickyPanels } from "./KmarkFormatDetails";
import { KmarkHistoryPanel } from "./KmarkHistoryPanel";
import { KmarkInsertPanel, toolbarInsertEntries, type InsertAsset } from "./KmarkInsertPanel";
import { MenuExpandedContext, useShortcutCommands, useShortcuts } from "../shortcuts";
import { ToolbarPreviewContext } from "../toolbarPreview";
import "./kmarkFormatToolbar.css";

const paths = {
  history: "M3 4v6h6M3.4 10a9 9 0 1 1 .9 6M12 7v5l3 2",
  insert: "M4 3h12l4 4v14H4ZM15 3v5h5M12 10v8M8 14h8",
  menu: "M3 5h18M3 12h18M3 19h18",
  preview: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  paper: "M5 2h9l5 5v15H5ZM14 2v6h5M9 13h6M9 17h6",
  colors: "M12 3a9 9 0 1 0 0 18c3 0 3-2 2-3.5-1-1.4 0-3 2-3H18c2 0 3-1.5 3-3.5 0-4.5-4.5-8-9-8ZM7 12h.5M10 8h.5M15 8h.5",
  undo: "M8 4 3 9l5 5M3 9h11a5.5 5.5 0 0 1 0 11H9",
  redo: "m16 4 5 5-5 5m5-5H10a5.5 5.5 0 0 0 0 11h5",
  bold: "M6 4h8a4 4 0 0 1 0 8H7m0-8v16h8a4 4 0 0 0 0-8H7",
  italic: "M10 4h10M4 20h10M15 4 9 20",
  underline: "M6 3v8a6 6 0 0 0 12 0V3M4 21h16",
  strike: "M18 6C15 2 6 3 6 7c0 2 2 3 4 4m4 2c3 1 4 2 4 4 0 4-9 5-12 1M2 12h20",
  left: "M4 5h16M4 10h10M4 15h16M4 20h12",
  center: "M4 5h16M7 10h10M4 15h16M6 20h12",
  right: "M4 5h16M10 10h10M4 15h16M8 20h12",
  color: "m5 18 6-14h2l6 14M8 13h8",
  highlight: "m13 3 8 8-8 8H5l-3-3 8-8M7 11l6 6M3 19h5",
  leading: "M11 5h10M11 12h10M11 19h10M5 4v16M2 7l3-3 3 3M2 17l3 3 3-3",
  clear: "m3 13 10-10 8 8-9 9H8l-5-5zM9 7l8 8M9 20h12",
  detail: "M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  down: "m5 9 7 7 7-7",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={name === "down" ? 12 : 18}
    height={name === "down" ? 12 : 18} fill="none" stroke="currentColor"
    strokeWidth={name === "bold" ? 3 : 1.9} strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}

const toggles = [
  ["font_weight", "bold", "太字"],
  ["font_style", "italic", "斜体"],
  ["underline", "underline", "下線"],
  ["strike", "strike", "取り消し線"],
] as const;

const panelCommands: Record<string, string> = {
  font_family: "format.fontFamily", font_size: "format.fontSize", color: "format.color",
  text_background: "format.background", line_height: "format.lineHeight", style: "format.styles",
  details: "format.details", page: "format.page",
};

type OpenPanel = { name: string; anchor: HTMLElement; revision: number };

function HeadingPanel({ anchor, mobile, apply }: {
  anchor: HTMLElement; mobile: boolean; apply: (level: MarkdownDecoration) => void;
}) {
  const panel = useToolbarPanel(anchor, mobile);
  return createPortal(
    <div ref={panel} className="kmark-format-panel kmark-heading-panel" role="dialog" aria-label={t("見出し")}
      tabIndex={-1} onKeyDown={moveFocus}>
      {([1, 2, 3, 4, 5, 6] as const).map(level =>
        <button type="button" key={level} aria-label={t("見出し") + " " + level}
          onClick={() => apply(`h${level}`)}>H{level}</button>)}
    </div>, document.body,
  );
}

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (!(event.target instanceof HTMLButtonElement) || event.altKey || event.ctrlKey || event.metaKey
      || event.nativeEvent.isComposing || event.defaultPrevented) return;
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled")]
    .filter(button => button.offsetWidth > 0);
  if (!buttons.length) return;
  const index = buttons.indexOf(event.target);
  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    // Rows depend on the editor split, font and language. Measure only on
    // vertical navigation and skip hidden controls and disabled commands.
    const origin = event.target.getBoundingClientRect();
    const sign = event.key === "ArrowDown" ? 1 : -1;
    let row = Infinity;
    let distance = Infinity;
    let closest: HTMLButtonElement | undefined;
    for (const button of buttons) {
      const rect = button.getBoundingClientRect();
      const dy = sign * (rect.top - origin.top);
      if (dy <= 0 || dy > row) continue;
      const dx = Math.abs((rect.left + rect.right) - (origin.left + origin.right));
      if (dy < row || dx < distance) {
        closest = button;
        row = dy;
        distance = dx;
      }
    }
    if (closest) {
      event.preventDefault();
      closest.focus();
    }
    return;
  }
  const next = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1
    : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : null;
  if (next !== null) {
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length].focus();
  }
}

export function KmarkFormatToolbar({ formatting, currentDocumentFilePath = null, mobile = false, onAssetInsert, showMarkdownToolbar = true }: {
  readonly showMarkdownToolbar?: boolean;
  readonly currentDocumentFilePath?: string | null;
  readonly onAssetInsert?: InsertAsset;
  readonly formatting: KmarkFormatting;
  readonly mobile?: boolean;
}) {
  useUiLanguage();
  const state = useSyncExternalStore(formatting.subscribe, formatting.getSnapshot);
  const [panel, setPanel] = useState<OpenPanel | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const shortcuts = useShortcuts();
  const expanded = useContext(MenuExpandedContext);
  const preview = useContext(ToolbarPreviewContext);
  function togglePanel(name: string, button?: HTMLElement) {
    const bar = toolbarRef.current;
    const field = button ?? bar?.querySelector<HTMLElement>(`[data-panel="${name}"]`);
    const anchor = field?.offsetWidth ? field : bar?.querySelector<HTMLElement>(".kmark-tools__details");
    if (!anchor || field?.matches(":disabled")) return;
    // Keyboard commands can target a button scrolled out of a short toolbar.
    if (!mobile && !button && bar && bar.scrollHeight > bar.clientHeight) {
      anchor.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    const revision = formatting.currentRevision();
    if (name === "text_align" || name === "column-align") {
      name = formatting.getSnapshot()?.columnAlignment ? "column-align" : "text_align";
    }
    setPanel(name === panel?.name ? null : { name, anchor, revision });
  }
  function alignBlock(value: "left" | "center" | "right") {
    if (formatting.alignTable(value)) return;
    formatting.run({ action: "set", values: { text_align: value }, scope: "block" });
  }
  useShortcutCommands({
    "edit.undo": () => formatting.history("undo"),
    "edit.redo": () => formatting.history("redo"),
    "format.clear": () => { formatting.run({ action: "clear" }); },
    "format.migrate": () => { formatting.run({ action: "migrate" }); },
    "format.migrateItalic": () => togglePanel("migrateItalic"),
    "format.alignLeft": () => alignBlock("left"),
    "format.alignCenter": () => alignBlock("center"),
    "format.alignRight": () => alignBlock("right"),
    ...Object.fromEntries(toggles.map(([key, icon]) => [
      "format." + icon, () => { formatting.run({ action: "toggle", keys: [key] }); },
    ])),
    ...Object.fromEntries(Object.entries(panelCommands).map(([name, id]) => [id, () => togglePanel(name)])),
  }, !!state && !state.blocked);
  useEffect(() => {
    if (panel === null) return;
    if (state?.revision !== panel.revision || state.blocked) {
      setPanel(null);
      return;
    }
    function dismiss(event: Event) {
      const target = event.target;
      if (target instanceof Element && (toolbarRef.current?.contains(target) || target.closest(".kmark-format-panel"))) return;
      setPanel(null);
    }
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      setPanel(null);
      formatting.focus();
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape, true);
    };
  }, [formatting, panel, state?.revision, state?.blocked]);

  if (!state) return null;
  const blocked = state.blocked;
  const { inspection } = state;

  function decorate(decoration: MarkdownDecoration, revision?: number) {
    setPanel(null);
    formatting.run({ action: "markdown", decoration }, revision);
  }

  function button(label: string, content: ReactNode, options: {
    command?: string;
    decoration?: MarkdownDecoration;
    name?: string;
    panelName?: string;
    pressed?: boolean | "mixed";
    checked?: boolean;
    disabled?: boolean;
    title?: string;
    className?: string;
  }) {
    const { panelName, pressed, checked, name } = options;
    const param = name && state ? currentParam(state, name) : undefined;
    const unavailable = param?.applicable === false && !(
      (name === "font_family" || name === "font_size") && state?.inspection.params["page_" + name]?.applicable
    );
    const id = options.command ?? (panelName && panelCommands[panelName]);
    const description = unavailable ? t("現在の対象には適用できない") :
      [options.title && t(options.title), id && shortcuts.label(id)].filter(Boolean).join("  ");
    const title = description ? t(label) + "  " + description : t(label);
    return (
      <button key={label} type="button" aria-label={t(label)} title={title} className={options.className}
        role={checked === undefined ? undefined : "switch"}
        aria-checked={checked}
        aria-description={checked !== undefined ? description : undefined}
        aria-pressed={pressed}
        aria-haspopup={panelName || id === "view.menu" ? "dialog" : undefined}
        data-panel={panelName}
        aria-expanded={id === "view.menu" ? expanded : panelName ? panelName === panel?.name : undefined}
        data-pending={name && state?.pending[name] !== undefined || undefined}
        disabled={(blocked && !id?.startsWith("view.")) || options.disabled || unavailable}
        onMouseDown={event => event.preventDefault()}
        onClick={event => {
          if (options.decoration) {
            decorate(options.decoration);
          } else if (panelName && state) {
            togglePanel(panelName, event.currentTarget);
          } else {
            setPanel(null);
            if (id) shortcuts.run(id);
          }
        }}>
        {content}
      </button>
    );
  }

  function field(name: string, label: string) {
    const param = state && currentParam(state, name);
    return button(label, <><span>{param?.mixed ? t("混在") : param?.value || t(label)}</span><Icon name="down" /></>, {
      panelName: name, name, className: "kmark-tools__field kmark-tools__" + name,
    });
  }

  function viewSwitch(icon: "preview" | "paper" | "colors", label: string, checked: boolean, off: string, on: string) {
    const current = checked ? on : off;
    return button(label, <>
      <Icon name={icon} />
      <span className="kmark-tools__switch-value" data-alternate={t(checked ? off : on)}>{t(current)}</span>
      <span aria-hidden="true" className="kmark-tools__switch-track" />
    </>, { command: "view." + icon, title: current, checked });
  }

  const align = state.columnAlignment ?? currentParam(state, "text_align");
  const initialEntry = toolbarInsertEntries.find(entry => entry.name === panel?.name)?.name;
  const insert = panel?.name === "insert" || initialEntry !== undefined;
  const controls = (
    <>
      <div className={mobile ? "kmark-tools kmark-tools--mobile" : "kmark-tools"}
        role="toolbar" aria-label={t("書式設定")} ref={toolbarRef} onKeyDown={moveFocus}>
        {button("メニュー", <Icon name="menu" />, { command: "view.menu", className: "kmark-tools__menu" })}
        <div className="kmark-tools__history">
          {button("元に戻す", <Icon name="undo" />, { disabled: !state.canUndo, command: "edit.undo" })}
          {button("やり直す", <Icon name="redo" />, { disabled: !state.canRedo, command: "edit.redo" })}
        </div>
        {button("挿入", <Icon name="insert" />,
          { panelName: "insert", className: "kmark-tools__insert" })}
        <div className="kmark-tools__fonts">
          {field("font_family", "フォント")}
          {field("font_size", "サイズ")}
        </div>
        <div className="kmark-tools__emphasis">
          {toggles.map(([name, icon, label]) => {
            const param = currentParam(state, name);
            return button(label, <Icon name={icon} />, {
              name, pressed: param?.mixed ? "mixed" : isFormatOn(name, param),
              command: "format." + icon,
            });
          })}
        </div>
        <div className="kmark-tools__colors">
          {(["color", "text_background"] as const).map(name => {
            const param = currentParam(state, name);
            return button(name === "color" ? "文字色" : "文字の背景色", <>
              <Icon name={name === "color" ? "color" : "highlight"} />
              <span className="kmark-tools__swatch" data-mixed={param?.mixed}
                style={{ backgroundColor: param?.value ?? (name === "color" ? "currentColor" : "#ffe779") }} />
            </>, { name, panelName: name });
          })}
        </div>
        <div className="kmark-tools__alignment">
          {ALIGNMENT_CHOICES.map(([value, label]) =>
            button(label, <Icon name={value} />, {
              name: "text_align", pressed: align?.mixed ? "mixed" : align?.value === value,
              title: state.columnAlignment ? "列の配置" : undefined,
              command: "format.align" + value[0].toUpperCase() + value.slice(1),
            }))}
          {button("行間", <Icon name="leading" />, { panelName: "line_height", name: "line_height" })}
        </div>
        {mobile && button(state.columnAlignment ? "列の配置" : "段落の配置",
          <Icon name={align?.value === "center" || align?.value === "right" ? align.value : "left"} />, {
          panelName: state.columnAlignment ? "column-align" : "text_align", name: "text_align", className: "kmark-tools__paragraph",
        })}
        {showMarkdownToolbar && <>
          <div className="kmark-tools__markdown">
            {button("見出し", <><FormatIcon name="heading" /><Icon name="down" /></>, { panelName: "heading" })}
            {button("箇条書き", <FormatIcon name="bullet" />, { decoration: "bullet" })}
            {button("番号付きリスト", <FormatIcon name="ordered" />, { decoration: "ordered" })}
            {button("タスクリスト", <FormatIcon name="task" />, { decoration: "task" })}
            {button("引用", <FormatIcon name="quote" />, { decoration: "quote" })}
          </div>
          <div className="kmark-tools__markdown">
            {button("インラインコード", <FormatIcon name="inlineCode" />, { decoration: "inlineCode" })}
            {button("コードブロック", <FormatIcon name="fence" />, { decoration: "fence" })}
            {button("リンク", <FormatIcon name="link" />, { decoration: "link" })}
            {button("水平線", <FormatIcon name="rule" />, { decoration: "rule" })}
            {toolbarInsertEntries.map(({ name, label }) =>
              button(label, <FormatIcon name={name} />, { panelName: name }))}
          </div>
        </>}
        <div className="kmark-tools__extras">
          {button("直接書式をクリア", <Icon name="clear" />, {
            disabled: inspection.protected, title: "継承された書式に戻す", command: "format.clear",
          })}
          {button("詳細設定", <><Icon name="detail" /><span>{t("詳細")}</span><Icon name="down" /></>, {
            panelName: "details", className: "kmark-tools__details",
          })}
        </div>
        {button("履歴", <Icon name="history" />, { panelName: "history", title: "書式と挿入の履歴", className: "kmark-tools__repeat" })}
        {!mobile && preview && <div className="kmark-tools__preview" role="group" aria-label={t("プレビュー")}>
          {viewSwitch("preview", "プレビューの表示を切り替え", preview.isPreviewVisible, "非表示", "表示")}
          {viewSwitch("paper", "プレビュー表示形式を切り替え", preview.previewDisplayMode === "a4", "通常", "用紙")}
          {viewSwitch("colors", "プレビューでアプリテーマ色を使うか切り替え", preview.previewUsesAppThemeColors, "固定色", "アプリテーマ色")}
        </div>}
        {mobile && !panel && state.message && <output className="kmark-tools__notice">{t(state.message)}</output>}
      </div>
      {!mobile && !panel && state.message && (
        <div className="kmark-tools__feedback">
          <output className="kmark-tools__notice">{t(state.message)}</output>
        </div>
      )}
      {panel?.name === "heading" && panel.revision === state.revision && (
        <HeadingPanel anchor={panel.anchor} mobile={mobile} apply={level => decorate(level, panel.revision)} />
      )}
      {panel && insert && panel.revision === state.revision && (
        <KmarkInsertPanel key={panel.name} anchor={panel.anchor} state={state} formatting={formatting}
          initialEntry={initialEntry}
          onAssetInsert={onAssetInsert} mobile={mobile} close={() => setPanel(null)} />
      )}
      {panel?.name === "history" && panel.revision === state.revision && (
        <KmarkHistoryPanel anchor={panel.anchor} state={state} formatting={formatting} mobile={mobile}
          currentDocumentFilePath={currentDocumentFilePath} onAssetInsert={onAssetInsert} close={() => setPanel(null)} />
      )}
      {panel && !insert && panel.name !== "heading" && panel.name !== "history" && panel.revision === state.revision && (
        <KmarkFormatPanel key={panel.name} anchor={panel.anchor} panel={panel.name}
          keepPanel={stickyPanels.has(panel.name) ? revision => setPanel({ ...panel, revision }) : undefined}
          state={state} formatting={formatting} mobile={mobile} close={() => setPanel(null)} />
      )}
    </>
  );
  // Keep CodeMirror selection and shortcut ownership with the editor while
  // placing desktop controls outside the resizable document panes.
  return preview && !mobile ? (preview.host && createPortal(controls, preview.host)) : controls;
}
