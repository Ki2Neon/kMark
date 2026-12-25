import "./App.css";
import { lazy, Suspense, useEffect } from "react";
import { presentationTarget } from "./adapters/browser/presenterWindow";
import { t, useUiLanguage } from "./i18n";
import { syncNativeLanguage } from "./adapters/tauri/nativeLanguage";
import { ShortcutProvider } from "./ui/shortcuts";
import { useEditorPreferences } from "./ui/hooks/useEditorPreferences";
import { useAppTheme } from "./ui/hooks/useAppTheme";
import { useAppShell } from "./ui/hooks/useAppShell";
import { useBrowserShortcutGuard } from "./ui/hooks/useBrowserShortcutGuard";
import { MarkdownEditorScreen } from "./ui/screens/MarkdownEditorScreen";
import { SubWindowScreen } from "./ui/screens/SubWindowScreen";
import { type InitialEditorDocumentMode } from "./ui/hooks/useMarkdownEditor";
import { resolveBrowserSubWindowTarget } from "./adapters/browser/browserSubWindowGateway";
import { useStateStorageIssues } from "./ui/hooks/useStateStorageIssues";

function detectInitialEditorDocumentMode(): InitialEditorDocumentMode {
  if (typeof window === "undefined") {
    return "stored";
  }

  return new URLSearchParams(window.location.search).get("kmarkInitialDocument") === "new-untitled"
    ? "new-untitled"
    : "stored";
}

function detectInitialExternalSessionId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return new URLSearchParams(window.location.search).get("kmarkSessionId");
}

function detectSubWindowTarget(): { readonly stateKey: string | null } | null {
  return resolveBrowserSubWindowTarget();
}

const PresenterScreen = lazy(() => import("./ui/screens/PresenterScreen"));

function App() {
  const language = useUiLanguage();
  const target = presentationTarget(typeof window === "undefined" ? "" : window.location.search);
  const isPresentation = target !== null;
  useEffect(() => {
    if (!isPresentation && detectSubWindowTarget() === null) void syncNativeLanguage(language).catch(console.error);
  }, [language, isPresentation]);
  const fatalStateStorageError = useStateStorageIssues();

  const {
    appThemeId,
    isReady: isThemeReady,
    previewUsesAppThemeColors,
    onAppThemeChange,
    onPreviewUsesAppThemeColorsChange,
  } = useAppTheme();
  const {
    appFontId,
    canControlWindowsStartupTrayResident,
    editFontId,
    editFontNotice,
    editFontSizePx,
    lineWrappingEnabled,
    tableLineWrappingEnabled,
    underscoreUnderline,
    doubleUnderscoreUnderline,
    memoSettings,
    completionAcceptKey,
    showMarkdownToolbar,
    onShowMarkdownToolbarChange,
    multiCursorModifier,
    showLineNumbers,
    startupEditMode,
    systemFontSizePx,
    windowsStartupTrayResidentEnabled,
    isReady: isEditorPreferencesReady,
    shortcutOverrides,
    onShortcutOverridesChange,
    onAppFontChange,
    onEditFontChange,
    onEditFontSizeChange,
    onLineWrappingEnabledChange,
    onTableLineWrappingEnabledChange,
    onMarkdownSyntaxChange,
    onCompletionAcceptKeyChange,
    onMultiCursorModifierChange,
    onShowLineNumbersChange,
    onStartupEditModeChange,
    onSystemFontSizeChange,
    onWindowsStartupTrayResidentChange,
  } = useEditorPreferences();
  useAppShell({
    appFontId,
    appThemeId,
    editFontId,
    editFontSizePx,
    systemFontSizePx,
    previewUsesAppThemeColors,
  });
  useBrowserShortcutGuard();

  if (fatalStateStorageError !== null) {
    return (
      <main className="state-storage-fatal" role="alert">
        <h1>{t("保存データ互換性エラー")}</h1>
        <p>{fatalStateStorageError}</p>
      </main>
    );
  }

  if (!isThemeReady || !isEditorPreferencesReady) {
    return null;
  }

  const subWindowTarget = detectSubWindowTarget();

  if (target) {
    return <Suspense fallback={null}><PresenterScreen {...target} /></Suspense>;
  }

  if (subWindowTarget !== null) {
    return <ShortcutProvider overrides={shortcutOverrides} subwindow>
      <SubWindowScreen stateKey={subWindowTarget.stateKey} />
    </ShortcutProvider>;
  }

  return (
    <ShortcutProvider overrides={shortcutOverrides} onChange={onShortcutOverridesChange}>
      {editFontNotice && <aside className="editor-shell__toast editor-shell__toast--desktop" role="status">
        {editFontNotice === "invalid"
          ? t("Edit ではインストール済みの等幅フォントを指定してください。")
          : t("保存した Edit フォントを使用できないため、monospace に切り替えました。")}
      </aside>}
      <MarkdownEditorScreen
        appFontId={appFontId}
        appThemeId={appThemeId}
        canControlWindowsStartupTrayResident={canControlWindowsStartupTrayResident}
        editFontId={editFontId}
        editFontSizePx={editFontSizePx}
        initialDocumentMode={detectInitialEditorDocumentMode()}
        initialExternalSessionId={detectInitialExternalSessionId()}
        lineWrappingEnabled={lineWrappingEnabled}
        tableLineWrappingEnabled={tableLineWrappingEnabled}
        underscoreUnderline={underscoreUnderline}
        doubleUnderscoreUnderline={doubleUnderscoreUnderline}
        memoSettings={memoSettings}
        completionAcceptKey={completionAcceptKey}
        showMarkdownToolbar={showMarkdownToolbar}
        onShowMarkdownToolbarChange={onShowMarkdownToolbarChange}
        multiCursorModifier={multiCursorModifier}
        showLineNumbers={showLineNumbers}
        startupEditMode={startupEditMode}
        systemFontSizePx={systemFontSizePx}
        windowsStartupTrayResidentEnabled={windowsStartupTrayResidentEnabled}
        onAppFontChange={onAppFontChange}
        onAppThemeChange={onAppThemeChange}
        onEditFontChange={onEditFontChange}
        onEditFontSizeChange={onEditFontSizeChange}
        onLineWrappingEnabledChange={onLineWrappingEnabledChange}
        onTableLineWrappingEnabledChange={onTableLineWrappingEnabledChange}
        onMarkdownSyntaxChange={onMarkdownSyntaxChange}
        onCompletionAcceptKeyChange={onCompletionAcceptKeyChange}
        onMultiCursorModifierChange={onMultiCursorModifierChange}
        onPreviewUsesAppThemeColorsChange={onPreviewUsesAppThemeColorsChange}
        onShowLineNumbersChange={onShowLineNumbersChange}
        onStartupEditModeChange={onStartupEditModeChange}
        onSystemFontSizeChange={onSystemFontSizeChange}
        onWindowsStartupTrayResidentChange={onWindowsStartupTrayResidentChange}
        previewUsesAppThemeColors={previewUsesAppThemeColors}
      />
    </ShortcutProvider>
  );
}

export default App;
