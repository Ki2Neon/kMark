import { LANGUAGES, setUiLanguage, t, useUiLanguage, type UiLanguage } from "../../i18n";
import { useShortcuts } from "../shortcuts";
import { memo, useEffect, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { type LayoutMode } from "../../domain/editor";
import {
  APP_FONT_OPTIONS,
  MAX_EDIT_FONT_SIZE_PX,
  MAX_SYSTEM_FONT_SIZE_PX,
  MIN_EDIT_FONT_SIZE_PX,
  MIN_SYSTEM_FONT_SIZE_PX,
  MULTI_CURSOR_MODIFIER_OPTIONS,
  STARTUP_EDIT_MODE_OPTIONS,
  isMultiCursorModifier,
  isStartupEditMode,
  type AppFontId,
  type EditFontId,
  type EditFontSizePx,
  type MarkdownSyntaxSetting,
  type MultiCursorModifier,
  type StartupEditMode,
  type SystemFontSizePx,
} from "../../domain/editorPreferences";
import {
  normalizePlantUmlHttpsHostsText,
  type PreviewDisplayMode,
} from "../../domain/preview";
import type { LibraryTab } from "../../domain/library";
import { libraryTabs } from "./libraryTabs";
import { FileHistorySettings } from "./FileHistorySettings";
import { APP_THEME_OPTIONS, isAppThemeId, type AppThemeId } from "../../domain/theme";
import {
  MAX_SUB_WINDOW_BROWSER_FADE_MS,
  MAX_SUB_WINDOW_PAGE_TRANSITION_FADE_MS,
  MIN_SUB_WINDOW_BROWSER_FADE_MS,
  MIN_SUB_WINDOW_PAGE_TRANSITION_FADE_MS,
} from "../../application/subWindow/subWindowPorts";
import { MenuNavigation, type MenuTab } from "./MenuNavigation";
import { MenuIcon } from "./MenuIcon";
import { CodeSettingsPanel } from "./CodeSettingsPanel";
import { LicenseDialog } from "./LicenseDialog";
import { ReleaseActions } from "./ReleaseActions";
import { type MemoSettings } from "../hooks/useEditorPreferences";
import { editFontFamilies } from "../../adapters/browser/browserEditFonts";
import {
  type ExternalApiPreferences,
  type ExternalApiStatus,
} from "../../application/externalApi/externalApiPorts";

type MenuSectionProps = {
  readonly onClose: () => void;
  readonly onHelp?: () => void;
  readonly onShortcuts?: () => void;
  readonly externalApiAvailable: boolean;
  readonly externalApiError: string | null;
  readonly externalApiIsSaving: boolean;
  readonly externalApiPreferences: ExternalApiPreferences | null;
  readonly externalApiStatus: ExternalApiStatus | null;
  readonly appFontId: AppFontId;
  readonly appThemeId: AppThemeId;
  readonly canControlWindowsStartupTrayResident: boolean;
  readonly editFontId: EditFontId;
  readonly editFontSizePx: EditFontSizePx;
  readonly systemFontSizePx: SystemFontSizePx;
  readonly previewDisplayMode: PreviewDisplayMode;
  readonly plantumlHttpsHosts: readonly string[];
  readonly previewUsesAppThemeColors: boolean;
  readonly isPreviewVisible: boolean;
  readonly layoutMode: LayoutMode;
  readonly lineWrappingEnabled: boolean;
  readonly tableLineWrappingEnabled: boolean;
  readonly underscoreUnderline: boolean;
  readonly doubleUnderscoreUnderline: boolean;
  readonly memoSettings?: MemoSettings | null;
  readonly completionAcceptKey: "tab" | "enter";
  readonly showMarkdownToolbar: boolean;
  readonly onShowMarkdownToolbarChange: (visible: boolean) => void;
  readonly multiCursorModifier: MultiCursorModifier;
  readonly showLineNumbers: boolean;
  readonly startupEditMode: StartupEditMode;
  readonly subWindowBrowserFadeMs: number;
  readonly subWindowPageTransitionFadeMs: number;
  readonly windowsStartupTrayResidentEnabled: boolean;
  readonly onAppFontChange: (appFontId: AppFontId) => void;
  readonly onAppThemeChange: (appThemeId: AppThemeId) => void;
  readonly onEditFontChange: (editFontId: EditFontId) => void;
  readonly onExternalApiAddRoot: () => void;
  readonly onExternalApiEnabledChange: (enabled: boolean) => void;
  readonly onExternalApiRemoveRoot: (rootId: string) => void;
  readonly onEditFontSizeChange: (editFontSizePx: EditFontSizePx) => void;
  readonly onSystemFontSizeChange: (systemFontSizePx: SystemFontSizePx) => void;
  readonly onLayoutModeChange: (layoutMode: LayoutMode) => void;
  readonly onLineWrappingEnabledChange: (lineWrappingEnabled: boolean) => void;
  readonly onTableLineWrappingEnabledChange: (tableLineWrappingEnabled: boolean) => void;
  readonly onMarkdownSyntaxChange: (key: MarkdownSyntaxSetting, enabled: boolean) => void;
  readonly onCompletionAcceptKeyChange: (key: "tab" | "enter") => void;
  readonly onMultiCursorModifierChange: (multiCursorModifier: MultiCursorModifier) => void;
  readonly onLibrary: (tab?: LibraryTab) => void;
  readonly onNewDocument: () => void;
  readonly onOpenCurrentDocumentFolder: () => void;
  readonly onOpenDocument: () => void;
  readonly onOpenSubWindow: () => void;
  readonly onOpenPresenter?: () => void;
  readonly onOverwriteSaveDocument: () => void;
  readonly onPortableExport?: () => void;
  readonly onPrintDocument: () => void;
  readonly onPreviewDisplayModeChange: (previewDisplayMode: PreviewDisplayMode) => void;
  readonly onPlantUmlHttpsHostsChange: (plantumlHttpsHosts: readonly string[]) => void;
  readonly onReloadPlantUml: () => void;
  readonly onPreviewUsesAppThemeColorsChange: (previewUsesAppThemeColors: boolean) => void;
  readonly onPreviewVisibilityChange: (isPreviewVisible: boolean) => void;
  readonly onSaveDocumentAs: () => void;
  readonly onShowLineNumbersChange: (showLineNumbers: boolean) => void;
  readonly onStartupEditModeChange: (startupEditMode: StartupEditMode) => void;
  readonly onSubWindowBrowserFadeMsChange: (browserFadeMs: number) => void;
  readonly onSubWindowPageTransitionFadeMsChange: (pageTransitionFadeMs: number) => void;
  readonly onWindowsStartupTrayResidentChange: (windowsStartupTrayResidentEnabled: boolean) => void;
};

const APP_FONT_DATALIST_ID = "menu-section-app-fonts";
const EDIT_FONT_DATALIST_ID = "menu-section-edit-fonts";

type NumberDraftField =
  | "edit-font-size"
  | "subwindow-browser-fade"
  | "subwindow-page-transition-fade"
  | "system-font-size";
type MenuPanel = "root" | "code";

function normalizeMenuSearchValue(value: string): string {
  return value.trim().toLocaleLowerCase("ja-JP");
}

function parseIntegerDraft(value: string): number | null {
  const trimmedValue = value.trim();

  if (!/^\d+$/u.test(trimmedValue)) {
    return null;
  }

  return Number.parseInt(trimmedValue, 10);
}

function clampInteger(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function MenuSwitch({ title, label = title, choices, checked, disabled, onChange }: {
  title: string;
  label?: string;
  choices?: [string, string];
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return <label className="menu-section__mode-switch">
    <span className="menu-section__field-label">{t(title)}</span>
    <span className="menu-section__mode-switch-values">
      {choices && <span className="menu-section__mode-label">{t(choices[0])}</span>}
      <input type="checkbox" role={choices ? undefined : "switch"} className="menu-section__switch-input"
        aria-label={t(label)} checked={checked} disabled={disabled} onChange={event => onChange(event.currentTarget.checked)} />
      <span className="menu-section__switch" aria-hidden="true" />
      {choices && <span className="menu-section__mode-label">{t(choices[1])}</span>}
    </span>
  </label>;
}

function MenuSectionComponent({
  onClose,
  onHelp,
  onShortcuts,
  appFontId,
  appThemeId,
  canControlWindowsStartupTrayResident,
  editFontId,
  externalApiAvailable,
  externalApiError,
  externalApiIsSaving,
  externalApiPreferences,
  externalApiStatus,
  editFontSizePx,
  systemFontSizePx,
  previewDisplayMode,
  plantumlHttpsHosts,
  previewUsesAppThemeColors,
  isPreviewVisible,
  layoutMode,
  lineWrappingEnabled,
  tableLineWrappingEnabled,
  underscoreUnderline,
  doubleUnderscoreUnderline,
  memoSettings = null,
  completionAcceptKey,
  showMarkdownToolbar,
  onShowMarkdownToolbarChange,
  multiCursorModifier,
  showLineNumbers,
  startupEditMode,
  subWindowBrowserFadeMs,
  subWindowPageTransitionFadeMs,
  windowsStartupTrayResidentEnabled,
  onAppFontChange,
  onAppThemeChange,
  onEditFontChange,
  onExternalApiAddRoot,
  onExternalApiEnabledChange,
  onExternalApiRemoveRoot,
  onEditFontSizeChange,
  onSystemFontSizeChange,
  onLayoutModeChange,
  onLineWrappingEnabledChange,
  onTableLineWrappingEnabledChange,
  onMarkdownSyntaxChange,
  onCompletionAcceptKeyChange,
  onMultiCursorModifierChange,
  onLibrary,
  onNewDocument,
  onOpenCurrentDocumentFolder,
  onOpenDocument,
  onOpenSubWindow,
  onOpenPresenter,
  onOverwriteSaveDocument,
  onPortableExport,
  onPrintDocument,
  onPreviewDisplayModeChange,
  onPlantUmlHttpsHostsChange,
  onReloadPlantUml,
  onPreviewUsesAppThemeColorsChange,
  onPreviewVisibilityChange,
  onSaveDocumentAs,
  onShowLineNumbersChange,
  onStartupEditModeChange,
  onSubWindowBrowserFadeMsChange,
  onSubWindowPageTransitionFadeMsChange,
  onWindowsStartupTrayResidentChange,
}: MenuSectionProps) {
  const language = useUiLanguage();
  const { label } = useShortcuts();
  const [menuPanel, setMenuPanel] = useState<MenuPanel>("root");
  const [licensesOpen, setLicensesOpen] = useState(false);
  const hint = (id: string) => label(id) ? <kbd aria-hidden="true">{label(id)}</kbd> : null;
  const [menuSearchText, setMenuSearchText] = useState("");
  const [menuTab, setMenuTab] = useState<MenuTab>("actions");
  const [searchTab, setSearchTab] = useState<MenuTab>("all");
  const contentId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const codeButton = useRef<HTMLButtonElement>(null);
  const restoreCodeFocus = useRef(false);
  const [appFontDraft, setAppFontDraft] = useState(appFontId);
  const [editFontDraft, setEditFontDraft] = useState(editFontId);
  const [editFonts, setEditFonts] = useState<readonly string[]>(["monospace"]);
  const [editFontSizeDraft, setEditFontSizeDraft] = useState(() => String(editFontSizePx));
  const [subWindowBrowserFadeDraft, setSubWindowBrowserFadeDraft] = useState(() => String(subWindowBrowserFadeMs));
  const [subWindowPageTransitionFadeDraft, setSubWindowPageTransitionFadeDraft] = useState(() => String(subWindowPageTransitionFadeMs));
  const [systemFontSizeDraft, setSystemFontSizeDraft] = useState(() => String(systemFontSizePx));
  const [plantumlHttpsHostsDraft, setPlantUmlHttpsHostsDraft] = useState(() => plantumlHttpsHosts.join("\n"));
  const [plantumlHttpsHostsError, setPlantUmlHttpsHostsError] = useState<string | null>(null);
  const [focusedFontField, setFocusedFontField] = useState<"app" | "edit" | null>(null);
  const [focusedNumberField, setFocusedNumberField] = useState<NumberDraftField | null>(null);
  const discardNextFontBlurRef = useRef(false);
  const discardNextNumberBlurRef = useRef(false);
  const query = normalizeMenuSearchValue(menuSearchText);
  const activeTab = query ? searchTab : menuTab;
  const showActions = activeTab === "actions" || activeTab === "all";
  const showSettings = activeTab === "settings" || activeTab === "all";
  const showHelp = activeTab === "help" || activeTab === "all";
  const matches = (...values: string[]) => !query || values.some(value =>
    [value, t(value)].some(text => normalizeMenuSearchValue(text).includes(query)));

  // Search the visible, localized commands and their aliases. A section name
  // matches the whole section, while a command name only reveals that row.
  const fileActions = ([
    ["new-file", "新規作成", "file.new", onNewDocument],
    ["open-file", "開く", "file.open", onOpenDocument, ".md"],
    ["save", "上書き保存", "file.save", onOverwriteSaveDocument],
    ["save-as", "名前を付けて保存", "file.saveAs", onSaveDocumentAs],
    ["print", "印刷", "file.print", onPrintDocument],
    ["source", "ポータブルHTMLを書き出す", "file.exportHtml", onPortableExport, "portable HTML", "エクスポート"],
    ["folder", ".mdのフォルダーを開く", "file.folder", onOpenCurrentDocumentFolder, "Explorer", "フォルダー"],
  ] as const).filter(([, title, command, run, ...aliases]) =>
    run && matches("ファイル", title, label(command), ...aliases));
  const libraryItems = libraryTabs.filter(item => (memoSettings || item.id === "templates")
    && matches("ライブラリ", "library", item.label, ...(item.id === "templates" ? ["template", "zip"]
      : item.id === "memos" ? ["保存したメモ", "memo", label("file.memos")]
      : ["最近開いたファイル", "recent files", label("file.recent")])));
  const previewGroup = matches("プレビュー", "preview");
  const previewActions = previewGroup || matches("プレビュー操作");
  const subWindowVisible = previewActions || matches("サブウィンドウを開く", "subwindow", label("view.subwindow"));
  const presenterVisible = !!onOpenPresenter && (previewActions || matches("プレゼンター画面を開く", "presenter", "発表", "投影", "スライド"));
  const regenerateVisible = previewActions || matches("PlantUMLを再生成", "再生成", label("preview.regenerate"));
  const hasActions = fileActions.length > 0 || libraryItems.length > 0 || subWindowVisible || presenterVisible || regenerateVisible;

  const previewVisibilityVisible = previewGroup || matches("表示", "非表示", "visible", "プレビューの表示を切り替え");
  const previewDisplayModeVisible = previewGroup || matches("表示形式", "表示方法", "通常", "用紙", "paper", "display format", "display mode");
  const previewColorVisible = previewGroup || matches("配色", "固定色", "アプリテーマ色", "color");
  const subWindowPageTransitionFadeVisible = previewGroup ||
    matches("サブウィンドウ fade ms", "サブウィンドウのページ遷移フェード時間 ms", "subwindow", "フェード", "transition");
  const subWindowBrowserFadeVisible = previewGroup ||
    matches("ブラウザ fade ms", "サブウィンドウ内ブラウザのフェード時間 ms", "subwindow", "browser", "フェード");
  const plantumlHttpsHostsVisible = previewGroup || matches("PlantUML HTTPS Host", "PlantUML外部Resource許可Host");
  const previewGroupVisible = previewVisibilityVisible || previewDisplayModeVisible || previewColorVisible
    || subWindowPageTransitionFadeVisible || subWindowBrowserFadeVisible || plantumlHttpsHostsVisible;

  const editGroup = matches("Edit", "編集", "編集表示");
  const showLineNumbersVisible = editGroup || matches("行番号", "line number");
  const lineWrappingVisible = editGroup || matches("折り返し", "横スクロール", "line wrapping", "horizontal scroll");
  const textWrappingVisible = lineWrappingVisible || matches("本文の長い行", "本文の折り返しを切り替え", label("view.lineWrapping"));
  const tableWrappingVisible = lineWrappingVisible || matches("表の長い行", "表の折り返しを切り替え", label("view.tableLineWrapping"), "table");
  const completionKeyVisible = editGroup || matches("サジェストの確定キー", "補完", "Tab", "Enter");
  const multiCursorGroupVisible = editGroup || matches("マルチカーソル", "追加カーソル", "modifier");
  const codeVisible = editGroup || matches(
    "コードブロック", "自動インデント", "括弧の自動補完", "コードの入力候補", "言語を検索", "対応言語",
    "色分け", "TextMate 文法を追加", "Shiki", "CodeMirror", "code", "autocomplete", "snippet",
  );
  const editGroupVisible = showLineNumbersVisible || textWrappingVisible || tableWrappingVisible || completionKeyVisible || multiCursorGroupVisible || codeVisible;
  const toolbarVisible = matches("ツールバー", "Markdownの装飾を表示", "toolbar", "Markdown");
  const markdownSyntaxVisible = matches(
    "Markdown記法", "アンダースコアを下線に使う", "二重アンダースコアも下線にする",
    "太字", "斜体", "下線", "underscore", "__",
  );
  const appearanceGroup = query === normalizeMenuSearchValue(t("表示とフォント")) || query === "表示とフォント";
  const languageVisible = appearanceGroup || matches("表示言語", "言語", "language", ...Object.values(LANGUAGES));
  const appThemeGroupVisible = appearanceGroup || matches("アプリテーマ", "配色テーマ", "アプリ表示テーマ", "theme");
  const layoutModeGroupVisible = appearanceGroup || matches("表示モード", "レイアウト", "PC", "Mobile", "layout");
  const fontGroup = matches("フォント", "font", "family");
  const editFontVisible = appearanceGroup || fontGroup || matches("Edit フォント", "edit font");
  const editFontSizeVisible = appearanceGroup || fontGroup || matches("エディタフォントサイズ", "Edit のフォントサイズ", "font size", "editor");
  const appFontVisible = appearanceGroup || fontGroup || matches("アプリフォント", "app font");
  const systemFontSizeVisible = appearanceGroup || fontGroup || matches("システムフォントサイズ", "system font size");
  const appearanceVisible = languageVisible || appThemeGroupVisible || layoutModeGroupVisible
    || editFontVisible || editFontSizeVisible || appFontVisible || systemFontSizeVisible;

  const startupGroup = matches("起動時", "startup") || query === normalizeMenuSearchValue(t("起動と保存先"));
  const fileHistoryVisible = memoSettings !== null && matches("ライブラリ", "履歴", "ファイル履歴の保存件数", "history");
  const startupEditModeVisible = startupGroup || matches("起動時の表示");
  const startupDocumentModeVisible = memoSettings !== null && (startupGroup || matches("起動時の文書", "メモ", "untitled"));
  const memoDirectoryVisible = memoSettings !== null && (startupGroup ||
    matches("メモ保存先", "フォルダーを選択", "既定に戻す", "memo directory"));
  const windowsStartupTrayResidentVisible = canControlWindowsStartupTrayResident &&
    (startupGroup || matches("Windows 起動時の常駐", "タスクトレイ", "autostart"));
  const startupVisible = startupEditModeVisible || startupDocumentModeVisible || memoDirectoryVisible || windowsStartupTrayResidentVisible;
  const externalApiGroupVisible = externalApiAvailable && matches("外部API", "AI", "MCP", "REST", "公開Rootを追加", "Server");
  const hasSettings = editGroupVisible || toolbarVisible || markdownSyntaxVisible || appearanceVisible
    || previewGroupVisible || fileHistoryVisible || startupVisible || externalApiGroupVisible;

  const helpGroup = matches("ヘルプ", "help");
  const manualVisible = helpGroup || matches("説明書", "manual", label("help.manual"));
  const shortcutsVisible = helpGroup || matches("ショートカット", "キーボードショートカット", "shortcuts", label("help.shortcuts"));
  const infoGroup = helpGroup || matches("アプリ情報");
  const updatesVisible = infoGroup || matches("更新の確認", "バージョン", "GitHub", "updates", "release");
  const aboutVisible = infoGroup || matches("kMarkについて", "バージョン", "作者", "著作権者", "GitHub", "Ki2Neon", "about", "version");
  const licensesVisible = infoGroup || matches(
    "著作権とライセンス", "第三者ライセンス", "license", "copyright", "MIT", "OSS",
    "利用規約と免責事項", "プライバシーポリシー", "個人情報", "terms of use", "disclaimer", "privacy policy",
  );
  const hasHelp = manualVisible || shortcutsVisible || updatesVisible || aboutVisible || licensesVisible;
  const hasResults = (showActions && hasActions) || (showSettings && hasSettings) || (showHelp && hasHelp);

  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [activeTab, query]);

  useLayoutEffect(() => {
    if (menuPanel === "root" && restoreCodeFocus.current) {
      restoreCodeFocus.current = false;
      codeButton.current?.focus();
    }
  }, [menuPanel]);

  useEffect(() => {
    if (focusedFontField !== "app") {
      setAppFontDraft(appFontId);
    }
  }, [appFontId, focusedFontField]);

  useEffect(() => {
    if (focusedFontField !== "edit") {
      setEditFontDraft(editFontId);
    }
  }, [editFontId, focusedFontField]);

  useEffect(() => {
    if (!showSettings || !editFontVisible) return;
    let active = true;
    void editFontFamilies(editFontId).then(names => {
      if (active) setEditFonts(names);
    });
    return () => { active = false; };
  }, [editFontId, editFontVisible, showSettings]);

  useEffect(() => {
    if (focusedNumberField !== "edit-font-size") {
      setEditFontSizeDraft(String(editFontSizePx));
    }
  }, [editFontSizePx, focusedNumberField]);

  useEffect(() => {
    if (focusedNumberField !== "subwindow-browser-fade") {
      setSubWindowBrowserFadeDraft(String(subWindowBrowserFadeMs));
    }
  }, [focusedNumberField, subWindowBrowserFadeMs]);

  useEffect(() => {
    if (focusedNumberField !== "subwindow-page-transition-fade") {
      setSubWindowPageTransitionFadeDraft(String(subWindowPageTransitionFadeMs));
    }
  }, [focusedNumberField, subWindowPageTransitionFadeMs]);

  useEffect(() => {
    setPlantUmlHttpsHostsDraft(plantumlHttpsHosts.join("\n"));
    setPlantUmlHttpsHostsError(null);
  }, [plantumlHttpsHosts]);

  useEffect(() => {
    if (focusedNumberField !== "system-font-size") {
      setSystemFontSizeDraft(String(systemFontSizePx));
    }
  }, [focusedNumberField, systemFontSizePx]);

  useEffect(() => {
    if (menuPanel === "root") {
      return;
    }

    const handlePanelEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      setMenuPanel("root");
    };

    window.addEventListener("keydown", handlePanelEscape, { capture: true });

    return () => {
      window.removeEventListener("keydown", handlePanelEscape, { capture: true });
    };
  }, [menuPanel]);

  const handleAppThemeSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextThemeId = event.currentTarget.value;

    if (!isAppThemeId(nextThemeId)) {
      return;
    }

    onAppThemeChange(nextThemeId);
  };

  const handleMultiCursorModifierSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextModifier = event.currentTarget.value;

    if (!isMultiCursorModifier(nextModifier)) {
      return;
    }

    onMultiCursorModifierChange(nextModifier);
  };

  const commitPlantUmlHttpsHosts = () => {
    try {
      const hosts = normalizePlantUmlHttpsHostsText(plantumlHttpsHostsDraft);
      setPlantUmlHttpsHostsDraft(hosts.join("\n"));
      setPlantUmlHttpsHostsError(null);
      onPlantUmlHttpsHostsChange(hosts);
    } catch (error) {
      setPlantUmlHttpsHostsError(error instanceof Error ? error.message : String(error));
    }
  };

  const handlePlantUmlHttpsHostsInput = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setPlantUmlHttpsHostsDraft(event.currentTarget.value);
    setPlantUmlHttpsHostsError(null);
  };

  const handlePlantUmlHttpsHostsKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      setPlantUmlHttpsHostsDraft(plantumlHttpsHosts.join("\n"));
      setPlantUmlHttpsHostsError(null);
      event.currentTarget.blur();
    }
  };

  const handleAppFontInput = (event: ChangeEvent<HTMLInputElement>) => {
    setAppFontDraft(event.currentTarget.value);
  };

  const handleEditFontInput = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.currentTarget.value;
    setEditFontDraft(value);
    // A datalist selection may leave the input focused. Typed names commit on blur/Enter.
    if (editFonts.includes(value) && (!(event.nativeEvent instanceof InputEvent)
      || event.nativeEvent.inputType === "insertReplacementText")) {
      onEditFontChange(value);
    }
  };

  const commitAppFontDraft = () => {
    onAppFontChange(appFontDraft);
  };

  const commitEditFontDraft = () => {
    onEditFontChange(editFontDraft);
  };

  const handleAppFontFocus = () => {
    setFocusedFontField("app");
  };

  const handleEditFontFocus = () => {
    setFocusedFontField("edit");
  };

  const handleAppFontBlur = () => {
    setFocusedFontField(null);
    if (discardNextFontBlurRef.current) {
      discardNextFontBlurRef.current = false;
      return;
    }
    commitAppFontDraft();
  };

  const handleEditFontBlur = () => {
    setFocusedFontField(null);
    if (discardNextFontBlurRef.current) {
      discardNextFontBlurRef.current = false;
      return;
    }
    commitEditFontDraft();
  };

  const handleAppFontKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
      discardNextFontBlurRef.current = true;
      setAppFontDraft(appFontId);
      event.currentTarget.blur();
    }
  };

  const handleEditFontKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
      if (editFontDraft !== editFontId) event.preventDefault();
      discardNextFontBlurRef.current = true;
      setEditFontDraft(editFontId);
      event.currentTarget.blur();
    }
  };

  const handleEditFontSizeInput = (event: ChangeEvent<HTMLInputElement>) => {
    setEditFontSizeDraft(event.currentTarget.value);
  };

  const commitEditFontSizeDraft = () => {
    const parsedEditFontSizePx = parseIntegerDraft(editFontSizeDraft);

    if (parsedEditFontSizePx === null) {
      setEditFontSizeDraft(String(editFontSizePx));
      return;
    }

    const nextEditFontSizePx = clampInteger(parsedEditFontSizePx, MIN_EDIT_FONT_SIZE_PX, MAX_EDIT_FONT_SIZE_PX);
    setEditFontSizeDraft(String(nextEditFontSizePx));
    onEditFontSizeChange(nextEditFontSizePx);
  };

  const handleSystemFontSizeInput = (event: ChangeEvent<HTMLInputElement>) => {
    setSystemFontSizeDraft(event.currentTarget.value);
  };

  const handleSubWindowBrowserFadeInput = (event: ChangeEvent<HTMLInputElement>) => {
    setSubWindowBrowserFadeDraft(event.currentTarget.value);
  };

  const handleSubWindowPageTransitionFadeInput = (event: ChangeEvent<HTMLInputElement>) => {
    setSubWindowPageTransitionFadeDraft(event.currentTarget.value);
  };

  const commitSystemFontSizeDraft = () => {
    const parsedSystemFontSizePx = parseIntegerDraft(systemFontSizeDraft);

    if (parsedSystemFontSizePx === null) {
      setSystemFontSizeDraft(String(systemFontSizePx));
      return;
    }

    const nextSystemFontSizePx = clampInteger(parsedSystemFontSizePx, MIN_SYSTEM_FONT_SIZE_PX, MAX_SYSTEM_FONT_SIZE_PX);
    setSystemFontSizeDraft(String(nextSystemFontSizePx));
    onSystemFontSizeChange(nextSystemFontSizePx);
  };

  const commitSubWindowBrowserFadeDraft = () => {
    const parsedFadeMs = parseIntegerDraft(subWindowBrowserFadeDraft);

    if (parsedFadeMs === null) {
      setSubWindowBrowserFadeDraft(String(subWindowBrowserFadeMs));
      return;
    }

    const nextFadeMs = clampInteger(
      parsedFadeMs,
      MIN_SUB_WINDOW_BROWSER_FADE_MS,
      MAX_SUB_WINDOW_BROWSER_FADE_MS,
    );
    setSubWindowBrowserFadeDraft(String(nextFadeMs));
    onSubWindowBrowserFadeMsChange(nextFadeMs);
  };

  const commitSubWindowPageTransitionFadeDraft = () => {
    const parsedFadeMs = parseIntegerDraft(subWindowPageTransitionFadeDraft);

    if (parsedFadeMs === null) {
      setSubWindowPageTransitionFadeDraft(String(subWindowPageTransitionFadeMs));
      return;
    }

    const nextFadeMs = clampInteger(
      parsedFadeMs,
      MIN_SUB_WINDOW_PAGE_TRANSITION_FADE_MS,
      MAX_SUB_WINDOW_PAGE_TRANSITION_FADE_MS,
    );
    setSubWindowPageTransitionFadeDraft(String(nextFadeMs));
    onSubWindowPageTransitionFadeMsChange(nextFadeMs);
  };

  const handleEditFontSizeFocus = () => {
    setFocusedNumberField("edit-font-size");
  };

  const handleSubWindowPageTransitionFadeFocus = () => {
    setFocusedNumberField("subwindow-page-transition-fade");
  };

  const handleSubWindowBrowserFadeFocus = () => {
    setFocusedNumberField("subwindow-browser-fade");
  };

  const handleSystemFontSizeFocus = () => {
    setFocusedNumberField("system-font-size");
  };

  const handleEditFontSizeBlur = () => {
    setFocusedNumberField(null);
    if (discardNextNumberBlurRef.current) {
      discardNextNumberBlurRef.current = false;
      return;
    }
    commitEditFontSizeDraft();
  };

  const handleSubWindowPageTransitionFadeBlur = () => {
    setFocusedNumberField(null);
    if (discardNextNumberBlurRef.current) {
      discardNextNumberBlurRef.current = false;
      return;
    }
    commitSubWindowPageTransitionFadeDraft();
  };

  const handleSubWindowBrowserFadeBlur = () => {
    setFocusedNumberField(null);
    if (discardNextNumberBlurRef.current) {
      discardNextNumberBlurRef.current = false;
      return;
    }
    commitSubWindowBrowserFadeDraft();
  };

  const handleSystemFontSizeBlur = () => {
    setFocusedNumberField(null);
    if (discardNextNumberBlurRef.current) {
      discardNextNumberBlurRef.current = false;
      return;
    }
    commitSystemFontSizeDraft();
  };

  const handleEditFontSizeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
      discardNextNumberBlurRef.current = true;
      setEditFontSizeDraft(String(editFontSizePx));
      event.currentTarget.blur();
    }
  };

  const handleSubWindowPageTransitionFadeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
      discardNextNumberBlurRef.current = true;
      setSubWindowPageTransitionFadeDraft(String(subWindowPageTransitionFadeMs));
      event.currentTarget.blur();
    }
  };

  const handleSubWindowBrowserFadeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
      discardNextNumberBlurRef.current = true;
      setSubWindowBrowserFadeDraft(String(subWindowBrowserFadeMs));
      event.currentTarget.blur();
    }
  };

  const handleSystemFontSizeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
      discardNextNumberBlurRef.current = true;
      setSystemFontSizeDraft(String(systemFontSizePx));
      event.currentTarget.blur();
    }
  };

  const handleStartupEditModeSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextStartupEditMode = event.currentTarget.value;

    if (!isStartupEditMode(nextStartupEditMode)) {
      return;
    }

    onStartupEditModeChange(nextStartupEditMode);
  };

  const handleRootPanelReturn = () => {
    setMenuPanel("root");
  };

  if (menuPanel === "code") {
    return <CodeSettingsPanel onBack={handleRootPanelReturn} />;
  }

  return (
    <section className="section section--menu menu-section menu-section--root" aria-label={t("メニュー")}>
      <MenuNavigation panelId={contentId} active={activeTab} search={menuSearchText} onClose={onClose}
        choose={query ? setSearchTab : setMenuTab}
        onSearch={text => {
          setMenuSearchText(text);
          setSearchTab("all");
        }} />
      <div className="menu-section__content" id={contentId} role="tabpanel" aria-labelledby={contentId + "-" + activeTab}
        ref={contentRef} tabIndex={0}>
        {showActions && fileActions.length > 0 && (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("ファイル")}</h2>
            <div className="menu-section__actions" role="group" aria-label={t("ファイル操作")}>
              {fileActions.map(([icon, title, command, run]) =>
                <button key={command} type="button" onClick={run} title={t(title)}>
                  <MenuIcon name={icon} /><span>{t(title)}</span>{hint(command)}
                </button>)}
            </div>
          </div>
        )}

        {showActions && libraryItems.length > 0 && (
          <div className="menu-section__group menu-library">
            <h2 className="menu-section__group-title">
              <button type="button" aria-haspopup="dialog" onClick={() => onLibrary()}
                title={t("前回のタブを開く")}>{t("ライブラリ")}<span aria-hidden="true">›</span></button>
            </h2>
            <div className="menu-section__actions" role="group" aria-label={t("ライブラリ")}>
              {libraryItems.map(item =>
                <button key={item.id} type="button" aria-haspopup="dialog" onClick={() => onLibrary(item.id)}>
                  <MenuIcon name={item.icon} />
                  <span>{t(item.label)}</span>{item.id !== "templates" && hint(`file.${item.id}`)}
                </button>)}
            </div>
          </div>
        )}

        {showActions && (subWindowVisible || presenterVisible || regenerateVisible) && (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("プレビュー操作")}</h2>
            <div className="menu-section__actions" role="group" aria-label={t("プレビュー操作")}>
              {subWindowVisible && <button type="button" onClick={onOpenSubWindow}>
                <MenuIcon name="subwindow" />
                <span>{t("サブウィンドウを開く")}</span>{hint("view.subwindow")}
              </button>}
              {presenterVisible && <button type="button" data-testid="open-presenter" onClick={onOpenPresenter}>
                <MenuIcon name="presenter" />
                <span>{t("プレゼンター画面を開く")}</span>
              </button>}
              {regenerateVisible && <button type="button" onClick={onReloadPlantUml}>
                <MenuIcon name="reload" />
                <span>{t("PlantUMLを再生成")}</span>{hint("preview.regenerate")}
              </button>}
            </div>
          </div>
        )}

        {showSettings && editGroupVisible && (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("編集")}</h2>
            {showLineNumbersVisible && <MenuSwitch title="行番号" label="行番号の表示を切り替え"
              choices={["非表示", "表示"]} checked={showLineNumbers} onChange={onShowLineNumbersChange} />}
            {textWrappingVisible && <MenuSwitch title="本文の長い行" label="本文の折り返しを切り替え"
              choices={["横スクロール", "折り返し"]} checked={lineWrappingEnabled} onChange={onLineWrappingEnabledChange} />}
            {tableWrappingVisible && <MenuSwitch title="表の長い行" label="表の折り返しを切り替え"
              choices={["横スクロール", "折り返し"]} checked={tableLineWrappingEnabled} onChange={onTableLineWrappingEnabledChange} />}
            {completionKeyVisible && (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("サジェストの確定キー")}</span>
                <select className="menu-section__select" aria-label={t("サジェストの確定キー")} value={completionAcceptKey}
                  onChange={event => onCompletionAcceptKeyChange(event.target.value === "enter" ? "enter" : "tab")}>
                  <option value="enter">Enter</option><option value="tab">Tab</option>
                </select>
              </label>
            )}
            {multiCursorGroupVisible && (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("マルチカーソル")}</span>
                <select
                  value={multiCursorModifier}
                  onChange={handleMultiCursorModifierSelect}
                  aria-label={t("マルチカーソルのクリック修飾キー")}
                  className="menu-section__select"
                >
                  {MULTI_CURSOR_MODIFIER_OPTIONS.map((modifierOption) => (
                    <option key={modifierOption.id} value={modifierOption.id}>
                      {modifierOption.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {codeVisible && <div className="menu-section__actions">
              <button ref={codeButton} type="button" onClick={() => {
                restoreCodeFocus.current = true;
                setMenuPanel("code");
              }}>
                <MenuIcon name="source" /><span>{t("コードブロック")}</span>
                <span aria-hidden="true">›</span>
              </button>
            </div>}
          </div>
        )}

        {showSettings && toolbarVisible && (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("ツールバー")}</h2>
            <MenuSwitch title="Markdownの装飾を表示" checked={showMarkdownToolbar} onChange={onShowMarkdownToolbarChange} />
          </div>
        )}

        {showSettings && markdownSyntaxVisible ? (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("Markdown記法")}</h2>
            <MenuSwitch title="アンダースコアを下線に使う" choices={["斜体", "下線"]} checked={underscoreUnderline}
              onChange={enabled => onMarkdownSyntaxChange("underscoreUnderline", enabled)} />
            <MenuSwitch title="二重アンダースコアも下線にする" choices={["太字", "下線"]} disabled={!underscoreUnderline}
              checked={underscoreUnderline && doubleUnderscoreUnderline}
              onChange={enabled => onMarkdownSyntaxChange("doubleUnderscoreUnderline", enabled)} />
          </div>
        ) : null}

        {showSettings && appearanceVisible && (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("表示とフォント")}</h2>
            {languageVisible && <label className="menu-section__label menu-language">
              <span className="menu-section__field-label">{t("言語")}</span>
              <select className="menu-section__select" aria-label={t("表示言語")} value={language}
                onChange={event => setUiLanguage(event.currentTarget.value as UiLanguage)}>
                {Object.entries(LANGUAGES).map(([key, name]) => <option key={key} value={key} lang={key}>{name}</option>)}
              </select>
            </label>}
            {appThemeGroupVisible && (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("配色テーマ")}</span>
                <select
                  value={appThemeId}
                  onChange={handleAppThemeSelect}
                  aria-label={t("アプリ表示テーマ")}
                  className="menu-section__select"
                >
                  {APP_THEME_OPTIONS.map((themeOption) => (
                    <option key={themeOption.id} value={themeOption.id}>
                      {t(themeOption.label)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {layoutModeGroupVisible && <MenuSwitch title="レイアウト" label="PC モードとモバイルモードを切り替え"
              choices={["PC", "Mobile"]} checked={layoutMode === "mobile"}
              onChange={mobile => onLayoutModeChange(mobile ? "mobile" : "desktop")} />}
            {editFontVisible ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("Edit フォント")}</span>
                <input
                  type="text"
                  value={editFontDraft}
                  onChange={handleEditFontInput}
                  onBlur={handleEditFontBlur}
                  onFocus={handleEditFontFocus}
                  onKeyDown={handleEditFontKeyDown}
                  aria-label={t("Edit フォント")}
                  className="menu-section__select"
                  list={EDIT_FONT_DATALIST_ID}
                  placeholder="monospace"
                  spellCheck={false}
                />
                <datalist id={EDIT_FONT_DATALIST_ID}>
                  {editFonts.map(name => <option key={name} value={name} />)}
                </datalist>
              </label>
            ) : null}
            {editFontSizeVisible ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("エディタフォントサイズ")}</span>
                <input
                  type="text"
                  value={editFontSizeDraft}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  onChange={handleEditFontSizeInput}
                  onBlur={handleEditFontSizeBlur}
                  onFocus={handleEditFontSizeFocus}
                  onKeyDown={handleEditFontSizeKeyDown}
                  aria-label={t("Edit のフォントサイズ")}
                  className="menu-section__select"
                />
              </label>
            ) : null}
            {appFontVisible ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("アプリフォント")}</span>
                <input
                  type="text"
                  value={appFontDraft}
                  onChange={handleAppFontInput}
                  onBlur={handleAppFontBlur}
                  onFocus={handleAppFontFocus}
                  onKeyDown={handleAppFontKeyDown}
                  aria-label={t("アプリフォント")}
                  className="menu-section__select"
                  list={APP_FONT_DATALIST_ID}
                  placeholder='Aptos, "Segoe UI", sans-serif'
                  spellCheck={false}
                />
                <datalist id={APP_FONT_DATALIST_ID}>
                  {APP_FONT_OPTIONS.map((fontOption) => (
                    <option key={fontOption.value} value={fontOption.value} label={fontOption.label} />
                  ))}
                </datalist>
              </label>
            ) : null}
            {systemFontSizeVisible ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("システムフォントサイズ")}</span>
                <input
                  type="text"
                  value={systemFontSizeDraft}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  onChange={handleSystemFontSizeInput}
                  onBlur={handleSystemFontSizeBlur}
                  onFocus={handleSystemFontSizeFocus}
                  onKeyDown={handleSystemFontSizeKeyDown}
                  aria-label={t("システムフォントサイズ")}
                  className="menu-section__select"
                />
              </label>
            ) : null}
          </div>
        )}

        {showSettings && previewGroupVisible && (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("プレビュー")}</h2>
            {previewVisibilityVisible && <MenuSwitch title="表示" label="プレビューの表示を切り替え"
              choices={["非表示", "表示"]} checked={isPreviewVisible} onChange={onPreviewVisibilityChange} />}
            {previewDisplayModeVisible && <MenuSwitch title="表示形式" label="プレビュー表示形式を切り替え"
              choices={["通常", "用紙"]} checked={previewDisplayMode === "a4"}
              onChange={paper => onPreviewDisplayModeChange(paper ? "a4" : "standard")} />}
            {previewColorVisible && <MenuSwitch title="配色" label="プレビューでアプリテーマ色を使うか切り替え"
              choices={["固定色", "アプリテーマ色"]} checked={previewUsesAppThemeColors}
              onChange={onPreviewUsesAppThemeColorsChange} />}
            {subWindowPageTransitionFadeVisible ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("サブウィンドウ fade ms")}</span>
                <input
                  type="number"
                  value={subWindowPageTransitionFadeDraft}
                  min={MIN_SUB_WINDOW_PAGE_TRANSITION_FADE_MS}
                  max={MAX_SUB_WINDOW_PAGE_TRANSITION_FADE_MS}
                  step={1}
                  inputMode="numeric"
                  onChange={handleSubWindowPageTransitionFadeInput}
                  onBlur={handleSubWindowPageTransitionFadeBlur}
                  onFocus={handleSubWindowPageTransitionFadeFocus}
                  onKeyDown={handleSubWindowPageTransitionFadeKeyDown}
                  aria-label={t("サブウィンドウのページ遷移フェード時間 ms")}
                  className="menu-section__select"
                />
              </label>
            ) : null}

            {subWindowBrowserFadeVisible ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("ブラウザ fade ms")}</span>
                <input
                  type="number"
                  value={subWindowBrowserFadeDraft}
                  min={MIN_SUB_WINDOW_BROWSER_FADE_MS}
                  max={MAX_SUB_WINDOW_BROWSER_FADE_MS}
                  step={1}
                  inputMode="numeric"
                  onChange={handleSubWindowBrowserFadeInput}
                  onBlur={handleSubWindowBrowserFadeBlur}
                  onFocus={handleSubWindowBrowserFadeFocus}
                  onKeyDown={handleSubWindowBrowserFadeKeyDown}
                  aria-label={t("サブウィンドウ内ブラウザのフェード時間 ms")}
                  className="menu-section__select"
                />
              </label>
            ) : null}

            {plantumlHttpsHostsVisible ? (
              <label className="menu-section__label menu-section__label--multiline">
                <span className="menu-section__field-label">PlantUML HTTPS Host</span>
                <span className="menu-section__field-stack">
                  <textarea
                    value={plantumlHttpsHostsDraft}
                    rows={3}
                    spellCheck={false}
                    placeholder="cdn.example.com"
                    aria-label={t("PlantUML外部Resource許可Host")}
                    aria-invalid={plantumlHttpsHostsError !== null}
                    onChange={handlePlantUmlHttpsHostsInput}
                    onBlur={() => {
                      commitPlantUmlHttpsHosts();
                    }}
                    onKeyDown={handlePlantUmlHttpsHostsKeyDown}
                    className="menu-section__select menu-section__textarea"
                  />
                  {plantumlHttpsHostsError !== null ? (
                    <span className="menu-section__field-error" role="alert">{plantumlHttpsHostsError}</span>
                  ) : null}
                </span>
              </label>
            ) : null}
          </div>
        )}

        {showSettings && fileHistoryVisible && <FileHistorySettings />}

        {showSettings && startupVisible && (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("起動と保存先")}</h2>
            {startupEditModeVisible ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("起動時の表示")}</span>
                <select
                  value={startupEditMode}
                  onChange={handleStartupEditModeSelect}
                  aria-label={t("起動時に Edit へ表示する内容")}
                  className="menu-section__select"
                >
                  {STARTUP_EDIT_MODE_OPTIONS.map((startupEditModeOption) => (
                    <option key={startupEditModeOption.id} value={startupEditModeOption.id}>
                      {t(startupEditModeOption.label)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {startupDocumentModeVisible && memoSettings !== null ? (
              <label className="menu-section__label">
                <span className="menu-section__field-label">{t("起動時の文書")}</span>
                <select
                  value={memoSettings.startupDocumentMode}
                  onChange={(event) => {
                    const mode = event.currentTarget.value;
                    if (mode === "untitled" || mode === "memo") {
                      memoSettings.onStartupDocumentModeChange(mode);
                    }
                  }}
                  aria-label={t("起動時の文書")}
                  className="menu-section__select"
                >
                  <option value="untitled">untitled</option>
                  <option value="memo">{t("メモ")}</option>
                </select>
              </label>
            ) : null}

            {memoDirectoryVisible && memoSettings !== null ? (
              <div className="menu-section__label menu-section__label--multiline">
                <span className="menu-section__field-label">{t("メモ保存先")}</span>
                <div className="menu-section__field-stack">
                  <input
                    type="text"
                    value={memoSettings.memoDirectory ?? memoSettings.defaultMemoDirectory ?? t("実行ファイルと同じ階層の memo")}
                    readOnly
                    aria-label={t("メモ保存先")}
                    className="menu-section__select"
                  />
                  <div className="menu-section__actions">
                    <button
                      type="button"
                      disabled={memoSettings.isChoosingDirectory}
                      onClick={memoSettings.onChooseMemoDirectory}
                    >
                      <MenuIcon name="folder" />
                      <span>{t("フォルダーを選択")}</span>
                    </button>
                    <button
                      type="button"
                      disabled={memoSettings.memoDirectory === null || memoSettings.isChoosingDirectory}
                      onClick={memoSettings.onResetMemoDirectory}
                    >
                      <MenuIcon name="reset" />
                      <span>{t("既定に戻す")}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
            {(startupDocumentModeVisible || memoDirectoryVisible) && memoSettings?.errorMessage ? (
              <p className="menu-section__field-error" role="alert">{memoSettings.errorMessage}</p>
            ) : null}

            {windowsStartupTrayResidentVisible && <MenuSwitch title="Windows 起動時の常駐"
              label="Windows 起動時のタスクトレイ常駐を切り替え" choices={["無効", "常駐"]}
              checked={windowsStartupTrayResidentEnabled} onChange={onWindowsStartupTrayResidentChange} />}
          </div>
        )}

        {showSettings && externalApiGroupVisible ? (
          <div className="menu-section__group">
            <h2 className="menu-section__group-title">{t("外部API")}</h2>
              <p className="menu-section__group-description">localhost REST / MCP Adapter</p>
            <MenuSwitch title="Server" label="外部API Serverを切り替え" choices={["停止", "起動"]}
              checked={externalApiPreferences?.enabled === true} disabled={!externalApiPreferences || externalApiIsSaving}
              onChange={onExternalApiEnabledChange} />
            {externalApiStatus?.endpoint !== null && externalApiStatus?.endpoint !== undefined ? (
              <p className="menu-section__endpoint" title={externalApiStatus.endpoint}>{externalApiStatus.endpoint}</p>
            ) : null}
            <div className="menu-section__root-list">
              {externalApiPreferences?.roots.map((root) => (
                <div className="menu-section__root" key={root.id}>
                  <span title={root.path}>{root.label}<small>{root.path}</small></span>
                  <button
                    type="button"
                    disabled={externalApiIsSaving}
                    onClick={() => onExternalApiRemoveRoot(root.id)}
                    aria-label={t("Rootを削除") + " " + root.label}
                    title={t("Rootを削除")}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="menu-section__actions">
              <button type="button" disabled={externalApiIsSaving} onClick={onExternalApiAddRoot}>
                <MenuIcon name="folder" />
                <span>{t("公開Rootを追加")}</span>
              </button>
            </div>
            {externalApiError !== null ? <p className="menu-section__field-error" role="alert">{externalApiError}</p> : null}
          </div>
        ) : null}

        <div hidden={!showHelp || !hasHelp} className="menu-section__group">
          <div className="menu-section__actions menu-quick" role="group" aria-label={t("ヘルプ")}>
            {(manualVisible || shortcutsVisible) && <h2 className="menu-section__group-title">{t("ヘルプ")}</h2>}
            {manualVisible && <button type="button" onClick={onHelp}><MenuIcon name="document" />
              <span>{t("説明書")}</span>{hint("help.manual")}</button>}
            {shortcutsVisible && <button type="button" onClick={onShortcuts}><MenuIcon name="keyboard" />
              <span>{t("キーボードショートカット")}</span>{hint("help.shortcuts")}</button>}
            {(updatesVisible || aboutVisible || licensesVisible) &&
              <h2 className="menu-section__group-title">{t("アプリ情報")}</h2>}
            <ReleaseActions updates={updatesVisible} about={aboutVisible} />
            {licensesVisible && <button type="button" className="menu-licenses" aria-haspopup="dialog"
              onClick={() => setLicensesOpen(true)}>
              <MenuIcon name="copyright" /><span>{t("著作権とライセンス")}</span>
            </button>}
          </div>
        </div>
        {!hasResults && <p className="menu-section__empty" role="status">{t("一致する項目なし")}</p>}
      </div>
      {licensesOpen && <LicenseDialog onClose={() => setLicensesOpen(false)} />}
    </section>
  );
}

export const MenuSection = memo(MenuSectionComponent);
