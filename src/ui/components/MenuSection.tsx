import { LANGUAGES, setUiLanguage, t, useUiLanguage, type UiLanguage } from "../../i18n";
import { useShortcuts } from "../shortcuts";
import { memo, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { type LayoutMode } from "../../domain/editor";
import {
  APP_FONT_OPTIONS,
  EDIT_FONT_OPTIONS,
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
import { type RecentFile } from "../../domain/recentFiles";
import { APP_THEME_OPTIONS, isAppThemeId, type AppThemeId } from "../../domain/theme";
import {
  MAX_SUB_WINDOW_BROWSER_FADE_MS,
  MAX_SUB_WINDOW_PAGE_TRANSITION_FADE_MS,
  MIN_SUB_WINDOW_BROWSER_FADE_MS,
  MIN_SUB_WINDOW_PAGE_TRANSITION_FADE_MS,
} from "../../application/subWindow/subWindowPorts";
import { MenuIcon } from "./MenuIcon";
import { SavedMemosPanel } from "./SavedMemosPanel";
import { CodeSettingsPanel } from "./CodeSettingsPanel";
import { LicenseDialog } from "./LicenseDialog";
import { ReleaseActions } from "./ReleaseActions";
import { type MemoSettings } from "../hooks/useEditorPreferences";
import {
  type ExternalApiPreferences,
  type ExternalApiStatus,
} from "../../application/externalApi/externalApiPorts";

type MenuSectionProps = {
  readonly requestedPanel?: MenuPanel;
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
  readonly recentFiles: readonly RecentFile[];
  readonly savedMemosRevision?: number;
  readonly isPreviewVisible: boolean;
  readonly layoutMode: LayoutMode;
  readonly lineWrappingEnabled: boolean;
  readonly underscoreUnderline: boolean;
  readonly doubleUnderscoreUnderline: boolean;
  readonly memoSettings?: MemoSettings | null;
  readonly completionAcceptKey: "tab" | "enter";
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
  readonly onMarkdownSyntaxChange: (key: MarkdownSyntaxSetting, enabled: boolean) => void;
  readonly onCompletionAcceptKeyChange: (key: "tab" | "enter") => void;
  readonly onMultiCursorModifierChange: (multiCursorModifier: MultiCursorModifier) => void;
  readonly onTemplates: () => void;
  readonly onNewDocument: () => void;
  readonly onOpenCurrentDocumentFolder: () => void;
  readonly onOpenDocument: () => void;
  readonly onOpenRecentFile: (recentFile: RecentFile) => void;
  readonly onOpenSubWindow: () => void;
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
type MenuPanel = "root" | "recent-files" | "saved-memos" | "code";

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

function MenuSectionComponent({
  requestedPanel = "root",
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
  recentFiles,
  savedMemosRevision,
  isPreviewVisible,
  layoutMode,
  lineWrappingEnabled,
  underscoreUnderline,
  doubleUnderscoreUnderline,
  memoSettings = null,
  completionAcceptKey,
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
  onMarkdownSyntaxChange,
  onCompletionAcceptKeyChange,
  onMultiCursorModifierChange,
  onTemplates,
  onNewDocument,
  onOpenCurrentDocumentFolder,
  onOpenDocument,
  onOpenRecentFile,
  onOpenSubWindow,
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
  const [menuPanel, setMenuPanel] = useState<MenuPanel>(requestedPanel);
  const [licensesOpen, setLicensesOpen] = useState(false);
  useEffect(() => { setMenuPanel(requestedPanel); }, [requestedPanel]);
  const hint = (id: string) => label(id) ? <kbd aria-hidden="true">{label(id)}</kbd> : null;
  const [menuSearchText, setMenuSearchText] = useState("");
  const [appFontDraft, setAppFontDraft] = useState(appFontId);
  const [editFontDraft, setEditFontDraft] = useState(editFontId);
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
  const normalizedMenuSearchText = normalizeMenuSearchValue(menuSearchText);
  const matchesMenuSearch = (...values: string[]) => {
    if (normalizedMenuSearchText.length === 0) {
      return true;
    }

    return values.some(value => [value, t(value)].some(key => normalizeMenuSearchValue(key).includes(normalizedMenuSearchText)));
  };

  const fileGroupVisible = matchesMenuSearch(
    "ファイル",
    "作成",
    "保存",
    "印刷",
    ...(onPortableExport ? ["ポータブルHTMLを書き出す", "portable HTML", "エクスポート"] : []),
    "開く",
    "最近開いたファイル",
    ...(savedMemosRevision === undefined ? [] : ["保存したメモ", "memo"]),
    "recent files",
    ".md",
    "フォルダー",
    "Explorer",
    "上書き保存",
    "名前を付けて保存",
    "新規作成",
    "テンプレート", "template", "zip",
  );
  const previewGroupMatched = matchesMenuSearch(
    "プレビュー",
    "表示形式",
    "表示方法",
    "用紙",
    "paper",
    "配色",
    "preview",
    "サブウィンドウ",
    "ブラウザ",
    "subwindow",
    "browser",
    "フェード",
    "fade",
    "transition",
    "PlantUML",
    "再生成",
    "HTTPS",
    "Host",
  );
  const previewVisibilityVisible = previewGroupMatched || matchesMenuSearch("表示", "非表示", "visible");
  const previewDisplayModeVisible =
    previewGroupMatched || matchesMenuSearch("表示形式", "用紙", "paper", "display format", "display mode");
  const previewColorVisible = previewGroupMatched || matchesMenuSearch("配色", "固定色", "アプリテーマ色", "color");
  const subWindowPageTransitionFadeVisible =
    previewGroupMatched || matchesMenuSearch("サブウィンドウ", "フェード", "fade", "transition", "ms");
  const subWindowBrowserFadeVisible =
    previewGroupMatched || matchesMenuSearch("サブウィンドウ", "ブラウザ", "browser", "フェード", "fade", "ms");
  const plantumlHttpsHostsVisible =
    previewGroupMatched || matchesMenuSearch("PlantUML", "HTTPS", "Host", "外部Resource");
  const previewGroupVisible =
    previewVisibilityVisible
    || previewDisplayModeVisible
    || previewColorVisible
    || subWindowPageTransitionFadeVisible
    || subWindowBrowserFadeVisible
    || plantumlHttpsHostsVisible;
  const editGroupMatched = matchesMenuSearch("Edit", "編集", "起動時", "編集表示");
  const showLineNumbersVisible = editGroupMatched || matchesMenuSearch("行番号", "line number");
  const lineWrappingVisible =
    editGroupMatched || matchesMenuSearch("長い行", "折り返し", "横スクロール", "line wrapping", "horizontal scroll");
  const editFontSizeVisible = editGroupMatched || matchesMenuSearch("エディタフォントサイズ", "font size", "editor");
  const startupEditModeVisible = editGroupMatched || matchesMenuSearch("起動時の表示", "startup");
  const startupDocumentModeVisible = memoSettings !== null &&
    (editGroupMatched || matchesMenuSearch("起動時の文書", "メモ", "untitled", "startup"));
  const memoDirectoryVisible = memoSettings !== null &&
    (editGroupMatched || matchesMenuSearch("メモ保存先", "フォルダー", "memo directory"));
  const windowsStartupTrayResidentVisible =
    canControlWindowsStartupTrayResident &&
    (editGroupMatched || matchesMenuSearch("Windows 起動時の常駐", "タスクトレイ", "autostart"));
  const completionKeyVisible = editGroupMatched || matchesMenuSearch("サジェストの確定キー", "補完", "Tab", "Enter");
  const editGroupVisible =
    completionKeyVisible ||
    showLineNumbersVisible
    || lineWrappingVisible
    || editFontSizeVisible
    || startupEditModeVisible
    || startupDocumentModeVisible
    || memoDirectoryVisible
    || windowsStartupTrayResidentVisible;
  const markdownSyntaxVisible = matchesMenuSearch(
    "Markdown記法", "アンダースコアを下線に使う", "二重アンダースコアも下線にする",
    "太字", "斜体", "下線", "underscore", "__",
  );
  const codeVisible = matchesMenuSearch(
    "コードブロック", "自動インデント", "括弧の自動補完", "コードの入力候補", "言語を検索", "対応言語",
    "色分け", "TextMate 文法を追加", "Shiki", "CodeMirror", "code", "autocomplete", "snippet",
  );
  const fontGroupMatched = matchesMenuSearch("フォント", "font", "family");
  const editFontVisible = fontGroupMatched || matchesMenuSearch("Edit フォント", "edit font");
  const appFontVisible = fontGroupMatched || matchesMenuSearch("アプリフォント", "app font");
  const systemFontSizeVisible = fontGroupMatched || matchesMenuSearch("システムフォントサイズ", "system font size");
  const fontGroupVisible = editFontVisible || appFontVisible || systemFontSizeVisible;
  const appThemeGroupVisible = matchesMenuSearch("アプリテーマ", "配色テーマ", "theme");
  const layoutModeGroupVisible = matchesMenuSearch("表示モード", "レイアウト", "PC", "Mobile", "layout");
  const multiCursorGroupVisible = matchesMenuSearch("マルチカーソル", "追加カーソル", "modifier");
  const externalApiGroupVisible = externalApiAvailable && matchesMenuSearch(
    "外部API",
    "AI",
    "MCP",
    "REST",
    "Root",
  );
  const hasVisibleMenuItems =
    fileGroupVisible ||
    previewGroupVisible ||
    editGroupVisible ||
    markdownSyntaxVisible ||
    codeVisible ||
    fontGroupVisible ||
    appThemeGroupVisible ||
    layoutModeGroupVisible ||
    multiCursorGroupVisible;
    // Keep the empty state aware of the external API group.
  const languageVisible = matchesMenuSearch("言語", "language", ...Object.values(LANGUAGES));
  const helpGroup = matchesMenuSearch("ヘルプ", "help");
  const manualVisible = helpGroup || matchesMenuSearch("説明書", "manual");
  const shortcutsVisible = helpGroup || matchesMenuSearch("ショートカット", "キーボードショートカット", "shortcuts");
  const updatesVisible = helpGroup || matchesMenuSearch("更新の確認", "バージョン", "GitHub", "updates", "release");
  const aboutVisible = helpGroup || matchesMenuSearch("kMarkについて", "バージョン", "作者", "著作権者", "GitHub", "Ki2Neon", "Ki2Neon", "about", "version");
  const licensesVisible = helpGroup || matchesMenuSearch(
    "著作権とライセンス", "第三者ライセンス", "license", "copyright", "MIT", "OSS",
    "利用規約と免責事項", "プライバシーポリシー", "個人情報", "terms of use", "disclaimer", "privacy policy",
  );
  const helpVisible = manualVisible || shortcutsVisible || updatesVisible || aboutVisible || licensesVisible;
  const hasAnyVisibleMenuItems = hasVisibleMenuItems || externalApiGroupVisible || languageVisible || helpVisible;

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

    const handleRecentFilesEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      setMenuPanel("root");
    };

    window.addEventListener("keydown", handleRecentFilesEscape, { capture: true });

    return () => {
      window.removeEventListener("keydown", handleRecentFilesEscape, { capture: true });
    };
  }, [menuPanel]);

  const handleMenuSearchInput = (event: ChangeEvent<HTMLInputElement>) => {
    setMenuSearchText(event.currentTarget.value);
  };

  const handleAppThemeSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextThemeId = event.currentTarget.value;

    if (!isAppThemeId(nextThemeId)) {
      return;
    }

    onAppThemeChange(nextThemeId);
  };

  const handleLayoutModeSwitch = (event: ChangeEvent<HTMLInputElement>) => {
    onLayoutModeChange(event.currentTarget.checked ? "mobile" : "desktop");
  };

  const handleMultiCursorModifierSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextModifier = event.currentTarget.value;

    if (!isMultiCursorModifier(nextModifier)) {
      return;
    }

    onMultiCursorModifierChange(nextModifier);
  };

  const handlePreviewVisibilitySwitch = (event: ChangeEvent<HTMLInputElement>) => {
    onPreviewVisibilityChange(event.currentTarget.checked);
  };

  const handlePreviewDisplayModeSwitch = (event: ChangeEvent<HTMLInputElement>) => {
    onPreviewDisplayModeChange(event.currentTarget.checked ? "a4" : "standard");
  };

  const handlePreviewUsesAppThemeColorsSwitch = (event: ChangeEvent<HTMLInputElement>) => {
    onPreviewUsesAppThemeColorsChange(event.currentTarget.checked);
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
    setEditFontDraft(event.currentTarget.value);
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
    if (event.key === "Enter") {
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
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

  const handleShowLineNumbersSwitch = (event: ChangeEvent<HTMLInputElement>) => {
    onShowLineNumbersChange(event.currentTarget.checked);
  };

  const handleLineWrappingSwitch = (event: ChangeEvent<HTMLInputElement>) => {
    onLineWrappingEnabledChange(event.currentTarget.checked);
  };

  const handleStartupEditModeSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextStartupEditMode = event.currentTarget.value;

    if (!isStartupEditMode(nextStartupEditMode)) {
      return;
    }

    onStartupEditModeChange(nextStartupEditMode);
  };

  const handleWindowsStartupTrayResidentSwitch = (event: ChangeEvent<HTMLInputElement>) => {
    onWindowsStartupTrayResidentChange(event.currentTarget.checked);
  };

  const handleRecentFilesOpen = () => {
    setMenuPanel("recent-files");
  };

  const handleRootPanelReturn = () => {
    setMenuPanel("root");
  };

  if (menuPanel === "code") {
    return <CodeSettingsPanel onBack={handleRootPanelReturn} />;
  }

  if (menuPanel === "saved-memos" && savedMemosRevision !== undefined) {
    return (
      <SavedMemosPanel
        directory={memoSettings?.memoDirectory ?? null}
        revision={savedMemosRevision}
        onBack={handleRootPanelReturn}
        onOpen={onOpenRecentFile}
      />
    );
  }

  if (menuPanel === "recent-files") {
    return (
      <section className="section section--menu menu-section" aria-label={t("最近開いたファイル")}>
        <div className="menu-section__stack-header">
          <button type="button" className="menu-section__back-button" onClick={handleRootPanelReturn}>
            <MenuIcon name="arrow-left" />
            <span>{t("戻る")}</span>
          </button>
          <div className="menu-section__stack-title-block">
            <h2 className="menu-section__stack-title">{t("最近開いたファイル")}</h2>
          </div>
        </div>

        {recentFiles.length === 0 ? (
          <p className="menu-section__empty">{t("履歴なし")}</p>
        ) : (
          <ul className="menu-section__recent-list" aria-label={t("最近開いたファイル一覧")}>
            {recentFiles.map((recentFile) => (
              <li key={recentFile.filePath}>
                <button
                  type="button"
                  className="menu-section__recent-item"
                  title={recentFile.filePath}
                  onClick={() => onOpenRecentFile(recentFile)}
                >
                  <MenuIcon name="document" />
                  <span className="menu-section__recent-item-text">
                    <span className="menu-section__recent-file-name">{recentFile.fileName}</span>
                    <span className="menu-section__recent-file-path">{recentFile.filePath}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <section className="section section--menu menu-section" aria-label={t("メニュー")}>
      <div className="menu-section__search" role="search">
        <input
          type="search"
          value={menuSearchText}
          onChange={handleMenuSearchInput}
          className="menu-section__search-input"
          aria-label={t("メニュー項目を検索")}
          placeholder={t("設定を検索")}
        />
      </div>

      {languageVisible && <label className="menu-language">
        <span>{t("言語")}</span>
        <select aria-label={t("表示言語")} value={language}
          onChange={event => setUiLanguage(event.currentTarget.value as UiLanguage)}>
          {Object.entries(LANGUAGES).map(([key, name]) => <option key={key} value={key} lang={key}>{name}</option>)}
        </select>
      </label>}
      {helpVisible && <div className="menu-section__actions menu-quick" role="group" aria-label={t("ヘルプ")}>
        <h2 className="menu-section__group-title">{t("ヘルプ")}</h2>
        {manualVisible && <button type="button" onClick={onHelp}><MenuIcon name="document" />
          <span>{t("説明書")}</span>{hint("help.manual")}</button>}
        {shortcutsVisible && <button type="button" onClick={onShortcuts}><MenuIcon name="source" />
          <span>{t("キーボードショートカット")}</span>{hint("help.shortcuts")}</button>}
        <ReleaseActions updates={updatesVisible} about={aboutVisible} />
        {licensesVisible && <button type="button" className="menu-licenses" aria-haspopup="dialog"
          onClick={() => setLicensesOpen(true)}>
          <MenuIcon name="copyright" /><span>{t("著作権とライセンス")}</span>
        </button>}
      </div>}
      {licensesOpen && <LicenseDialog onClose={() => setLicensesOpen(false)} />}

      {fileGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("ファイル")}</h2>
            <p className="menu-section__group-description">{t("作成・保存・印刷まわり")}</p>
          </div>
          <div className="menu-section__actions" role="group" aria-label={t("ファイル操作")}>
            <button type="button" onClick={onOpenDocument}>
              <MenuIcon name="open-file" />
              <span>{t("開く")}</span>{hint("file.open")}
            </button>
            <button type="button" onClick={onOverwriteSaveDocument}>
              <MenuIcon name="save" />
              <span>{t("上書き保存")}</span>{hint("file.save")}
            </button>
            <button type="button" onClick={onSaveDocumentAs}>
              <MenuIcon name="save-as" />
              <span>{t("名前を付けて保存")}</span>{hint("file.saveAs")}
            </button>
            <button type="button" onClick={onNewDocument}>
              <MenuIcon name="new-file" />
              <span>{t("新規作成")}</span>{hint("file.new")}
            </button>
            <button type="button" onClick={onTemplates}>
              <MenuIcon name="document" />
              <span>{t("テンプレート")}</span>
            </button>
            <button type="button" onClick={onPrintDocument}>
              <MenuIcon name="print" />
              <span>{t("印刷")}</span>{hint("file.print")}
            </button>
            {onPortableExport ? (
              <button type="button" onClick={onPortableExport} title={t("ポータブルHTMLを書き出す")}>
                <MenuIcon name="source" />
                <span>{t("ポータブルHTMLを書き出す")}</span>{hint("file.exportHtml")}
              </button>
            ) : null}
            <button type="button" className="menu-section__action-spaced" onClick={handleRecentFilesOpen}>
              <MenuIcon name="history" />
              <span>{t("最近開いたファイル")}</span>{hint("file.recent")}
            </button>
            {savedMemosRevision !== undefined ? (
              <button
                type="button"
                className="menu-section__action-spaced"
                onClick={() => setMenuPanel("saved-memos")}
              >
                <MenuIcon name="document" />
                <span>{t("保存したメモ")}</span>{hint("file.memos")}
              </button>
            ) : null}
            <button
              type="button"
              className="menu-section__action-spaced"
              onClick={onOpenCurrentDocumentFolder}
            >
              <MenuIcon name="folder" />
              <span>{t(".mdのフォルダーを開く")}</span>{hint("file.folder")}
            </button>
          </div>
        </div>
      ) : null}

      {previewGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("プレビュー")}</h2>
            <p className="menu-section__group-description">{t("表示形式と配色の設定")}</p>
          </div>
          <div className="menu-section__actions" role="group" aria-label={t("プレビュー操作")}>
            <button type="button" onClick={onOpenSubWindow}>
              <MenuIcon name="subwindow" />
              <span>{t("サブウィンドウを開く")}</span>{hint("view.subwindow")}
            </button>
            <button type="button" onClick={onReloadPlantUml}>
              <MenuIcon name="reload" />
              <span>{t("PlantUMLを再生成")}</span>{hint("preview.regenerate")}
            </button>
          </div>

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

          {previewVisibilityVisible ? (
            <label className="menu-section__mode-switch">
              <span className="menu-section__mode-switch-meta">
                <span className="menu-section__field-label">{t("表示")}</span>
              </span>
              <span className="menu-section__mode-switch-values">
                <span className={!isPreviewVisible ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>
                  {t("非表示")}</span>
                <input
                  type="checkbox"
                  className="menu-section__switch-input"
                  checked={isPreviewVisible}
                  onChange={handlePreviewVisibilitySwitch}
                  aria-label={t("プレビューの表示を切り替え")}
                />
                <span className="menu-section__switch" aria-hidden="true" />
                <span className={isPreviewVisible ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>
                  {t("表示")}</span>
              </span>
            </label>
          ) : null}

          {previewDisplayModeVisible ? (
            <label className="menu-section__mode-switch">
              <span className="menu-section__mode-switch-meta">
                <span className="menu-section__field-label">{t("表示形式")}</span>
              </span>
              <span className="menu-section__mode-switch-values">
                <span
                  className={
                    previewDisplayMode === "standard" ? "menu-section__mode-label is-active" : "menu-section__mode-label"
                  }
                >
                  {t("通常")}</span>
                <input
                  type="checkbox"
                  className="menu-section__switch-input"
                  checked={previewDisplayMode === "a4"}
                  onChange={handlePreviewDisplayModeSwitch}
                  aria-label={t("プレビュー表示形式を切り替え")}
                />
                <span className="menu-section__switch" aria-hidden="true" />
                <span
                  className={
                    previewDisplayMode === "a4" ? "menu-section__mode-label is-active" : "menu-section__mode-label"
                  }
                >
                  {t("用紙")}</span>
              </span>
            </label>
          ) : null}

          {previewColorVisible ? (
            <label className="menu-section__mode-switch">
              <span className="menu-section__mode-switch-meta">
                <span className="menu-section__field-label">{t("配色")}</span>
              </span>
              <span className="menu-section__mode-switch-values">
                <span
                  className={
                    !previewUsesAppThemeColors ? "menu-section__mode-label is-active" : "menu-section__mode-label"
                  }
                >
                  {t("固定色")}</span>
                <input
                  type="checkbox"
                  className="menu-section__switch-input"
                  checked={previewUsesAppThemeColors}
                  onChange={handlePreviewUsesAppThemeColorsSwitch}
                  aria-label={t("プレビューでアプリテーマ色を使うか切り替え")}
                />
                <span className="menu-section__switch" aria-hidden="true" />
                <span
                  className={
                    previewUsesAppThemeColors ? "menu-section__mode-label is-active" : "menu-section__mode-label"
                  }
                >
                  {t("アプリテーマ色")}</span>
              </span>
            </label>
          ) : null}
        </div>
      ) : null}

      {editGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">Edit</h2>
            <p className="menu-section__group-description">{t("起動時の内容と編集表示")}</p>
          </div>
          {showLineNumbersVisible ? (
            <label className="menu-section__mode-switch">
              <span className="menu-section__mode-switch-meta">
                <span className="menu-section__field-label">{t("行番号")}</span>
              </span>
              <span className="menu-section__mode-switch-values">
                <span className={!showLineNumbers ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>
                  {t("非表示")}</span>
                <input
                  type="checkbox"
                  className="menu-section__switch-input"
                  checked={showLineNumbers}
                  onChange={handleShowLineNumbersSwitch}
                  aria-label={t("行番号の表示を切り替え")}
                />
                <span className="menu-section__switch" aria-hidden="true" />
                <span className={showLineNumbers ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>
                  {t("表示")}</span>
              </span>
            </label>
          ) : null}

          {lineWrappingVisible ? (
            <label className="menu-section__mode-switch">
              <span className="menu-section__mode-switch-meta">
                <span className="menu-section__field-label">{t("長い行")}</span>
              </span>
              <span className="menu-section__mode-switch-values">
                <span
                  className={!lineWrappingEnabled ? "menu-section__mode-label is-active" : "menu-section__mode-label"}
                >
                  {t("横スクロール")}</span>
                <input
                  type="checkbox"
                  className="menu-section__switch-input"
                  checked={lineWrappingEnabled}
                  onChange={handleLineWrappingSwitch}
                  aria-label={t("長い行の折り返しを切り替え")}
                />
                <span className="menu-section__switch" aria-hidden="true" />
                <span
                  className={lineWrappingEnabled ? "menu-section__mode-label is-active" : "menu-section__mode-label"}
                >
                  {t("折り返し")}</span>
              </span>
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

          {completionKeyVisible && (
            <label className="menu-section__label">
              <span className="menu-section__field-label">{t("サジェストの確定キー")}</span>
              <select className="menu-section__select" aria-label={t("サジェストの確定キー")} value={completionAcceptKey}
                onChange={event => onCompletionAcceptKeyChange(event.target.value === "enter" ? "enter" : "tab")}>
                <option value="tab">Tab</option><option value="enter">Enter</option>
              </select>
            </label>
          )}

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

          {windowsStartupTrayResidentVisible ? (
            <label className="menu-section__mode-switch">
              <span className="menu-section__mode-switch-meta">
                <span className="menu-section__field-label">{t("Windows 起動時の常駐")}</span>
              </span>
              <span className="menu-section__mode-switch-values">
                <span
                  className={
                    !windowsStartupTrayResidentEnabled
                      ? "menu-section__mode-label is-active"
                      : "menu-section__mode-label"
                  }
                >
                  {t("無効")}</span>
                <input
                  type="checkbox"
                  className="menu-section__switch-input"
                  checked={windowsStartupTrayResidentEnabled}
                  onChange={handleWindowsStartupTrayResidentSwitch}
                  aria-label={t("Windows 起動時のタスクトレイ常駐を切り替え")}
                />
                <span className="menu-section__switch" aria-hidden="true" />
                <span
                  className={
                    windowsStartupTrayResidentEnabled
                      ? "menu-section__mode-label is-active"
                      : "menu-section__mode-label"
                  }
                >
                  {t("常駐")}</span>
              </span>
            </label>
          ) : null}
        </div>
      ) : null}

      {markdownSyntaxVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("Markdown記法")}</h2>
          </div>
          {([
            ["underscoreUnderline", "アンダースコアを下線に使う", "斜体", underscoreUnderline, false],
            ["doubleUnderscoreUnderline", "二重アンダースコアも下線にする", "太字", doubleUnderscoreUnderline, !underscoreUnderline],
          ] as const).map(([key, title, standard, stored, disabled]) => {
            const checked = stored && !disabled;
            return (
              <label key={key} className="menu-section__mode-switch">
                <span className="menu-section__field-label">{t(title)}</span>
                <span className="menu-section__mode-switch-values">
                  <span className={checked ? "menu-section__mode-label" : "menu-section__mode-label is-active"}>
                    {t(standard)}
                  </span>
                  <input
                    type="checkbox"
                    className="menu-section__switch-input"
                    checked={checked}
                    disabled={disabled}
                    onChange={event => onMarkdownSyntaxChange(key, event.currentTarget.checked)}
                    aria-label={t(title)}
                  />
                  <span className="menu-section__switch" aria-hidden="true" />
                  <span className={checked ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>
                    {t("下線")}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      ) : null}

      {codeVisible && <div className="menu-section__actions">
        <button type="button" onClick={() => setMenuPanel("code")}>
          <MenuIcon name="source" /><span>{t("コードブロック")}</span>
          <span aria-hidden="true">›</span>
        </button>
      </div>}

      {fontGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("フォント")}</h2>
            <p className="menu-section__group-description">{t("アプリ全体と Edit 本文")}</p>
          </div>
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

          {editFontVisible ? (
            <label className="menu-section__label">
              <span className="menu-section__field-label">Edit</span>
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
                {EDIT_FONT_OPTIONS.map((fontOption) => (
                  <option key={fontOption.value} value={fontOption.value} label={fontOption.label} />
                ))}
              </datalist>
            </label>
          ) : null}

          {appFontVisible ? (
            <label className="menu-section__label">
              <span className="menu-section__field-label">{t("アプリ")}</span>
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
        </div>
      ) : null}

      {appThemeGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("アプリテーマ")}</h2>
            <p className="menu-section__group-description">{t("ウィンドウ全体の配色")}</p>
          </div>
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
        </div>
      ) : null}

      {layoutModeGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("表示モード")}</h2>
            <p className="menu-section__group-description">{t("PC と Mobile のレイアウト切替")}</p>
          </div>
          <label className="menu-section__mode-switch">
            <span className="menu-section__mode-switch-meta">
              <span className="menu-section__field-label">{t("レイアウト")}</span>
            </span>
            <span className="menu-section__mode-switch-values">
              <span className={layoutMode === "desktop" ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>
                PC
              </span>
              <input
                type="checkbox"
                className="menu-section__switch-input"
                checked={layoutMode === "mobile"}
                onChange={handleLayoutModeSwitch}
                aria-label={t("PC モードとモバイルモードを切り替え")}
              />
              <span className="menu-section__switch" aria-hidden="true" />
              <span className={layoutMode === "mobile" ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>
                Mobile
              </span>
            </span>
          </label>
        </div>
      ) : null}

      {multiCursorGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("マルチカーソル")}</h2>
            <p className="menu-section__group-description">{t("追加カーソルのクリック修飾キー")}</p>
          </div>
          <label className="menu-section__label">
            <span className="menu-section__field-label">{t("追加カーソル")}</span>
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
        </div>
      ) : null}

      {externalApiGroupVisible ? (
        <div className="menu-section__group">
          <div className="menu-section__group-header">
            <h2 className="menu-section__group-title">{t("外部API")}</h2>
            <p className="menu-section__group-description">localhost REST / MCP Adapter</p>
          </div>
          <label className="menu-section__mode-switch">
            <span className="menu-section__mode-switch-meta">
              <span className="menu-section__field-label">Server</span>
            </span>
            <span className="menu-section__mode-switch-values">
              <span className={!externalApiPreferences?.enabled ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>{t("停止")}</span>
              <input
                type="checkbox"
                className="menu-section__switch-input"
                checked={externalApiPreferences?.enabled === true}
                disabled={externalApiPreferences === null || externalApiIsSaving}
                onChange={(event) => onExternalApiEnabledChange(event.currentTarget.checked)}
                aria-label={t("外部API Serverを切り替え")}
              />
              <span className="menu-section__switch" aria-hidden="true" />
              <span className={externalApiPreferences?.enabled ? "menu-section__mode-label is-active" : "menu-section__mode-label"}>{t("起動")}</span>
            </span>
          </label>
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

      {!hasAnyVisibleMenuItems ? <p className="menu-section__empty">{t("一致する設定なし")}</p> : null}
    </section>
  );
}

export const MenuSection = memo(MenuSectionComponent);
