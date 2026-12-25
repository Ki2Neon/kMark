import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBrowserEditorPreferencesGateway } from "../../adapters/browser/browserEditorPreferencesGateway";
import { createBrowserWindowsStartupTrayResidentGateway } from "../../adapters/browser/browserWindowsStartupTrayResidentGateway";
import { EditorPreferencesController } from "../../application/editorPreferences/editorPreferencesController";
import {
  type AppFontId,
  type EditFontId,
  type EditFontSizePx,
  type EditorPreferences,
  type MarkdownSyntaxSetting,
  type MultiCursorModifier,
  type StartupDocumentMode,
  type StartupEditMode,
  type SystemFontSizePx,
} from "../../domain/editorPreferences";
import { type ShortcutOverrides } from "../../domain/shortcuts";
import { verifiedEditFont } from "../../adapters/browser/browserEditFonts";

type UseEditorPreferencesOptions = {
  readonly syncWindowsStartupTrayResident?: boolean;
};

export type MemoSettings = {
  readonly defaultMemoDirectory: string | null;
  readonly errorMessage: string | null;
  readonly isChoosingDirectory: boolean;
  readonly memoDirectory: string | null;
  readonly startupDocumentMode: StartupDocumentMode;
  readonly onChooseMemoDirectory: () => void;
  readonly onResetMemoDirectory: () => void;
  readonly onStartupDocumentModeChange: (mode: StartupDocumentMode) => void;
};

type ChangePreferences = (current: EditorPreferences) => EditorPreferences;

export function useEditorPreferences(options: UseEditorPreferencesOptions = {}) {
  const { syncWindowsStartupTrayResident = true } = options;
  const controllerRef = useRef<EditorPreferencesController | null>(null);
  const isLoadedRef = useRef(false);
  const saveQueueRef = useRef(Promise.resolve());
  const pendingSaveCountRef = useRef(0);
  const changeIdRef = useRef(0);
  const fontRequestRef = useRef<symbol | null>(null);
  const [editFontNotice, setEditFontNotice] = useState<"fallback" | "invalid" | null>(null);
  const isChoosingDirectoryRef = useRef(false);

  if (controllerRef.current === null) {
    controllerRef.current = new EditorPreferencesController({
      preferencesGateway: createBrowserEditorPreferencesGateway(),
      windowsStartupTrayResidentGateway: createBrowserWindowsStartupTrayResidentGateway(),
    });
  }

  const controller = controllerRef.current;
  const [editorPreferences, setEditorPreferences] = useState<EditorPreferences>(() => controller.createInitialState());
  const [isReady, setIsReady] = useState(false);
  const [defaultMemoDirectory, setDefaultMemoDirectory] = useState<string | null>(null);
  const [memoSettingsError, setMemoSettingsError] = useState<string | null>(null);
  const [isChoosingMemoDirectory, setIsChoosingMemoDirectory] = useState(false);
  const preferencesRef = useRef(editorPreferences);
  const persistedPreferencesRef = useRef(editorPreferences);
  const memoSettingsSupported = controller.supportsMemoSettings();
  const canControlWindowsStartupTrayResident =
    controller.canControlWindowsStartupTrayResident(syncWindowsStartupTrayResident);

  const applyPreferences = useCallback((preferences: EditorPreferences) => {
    preferencesRef.current = preferences;
    persistedPreferencesRef.current = preferences;
    setEditorPreferences(preferences);
  }, []);

  useEffect(() => {
    if (!editFontNotice) return;
    const timer = window.setTimeout(() => setEditFontNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [editFontNotice]);

  useEffect(() => {
    let isDisposed = false;
    let unlisten: (() => void) | null = null;

    const receive = async (next: EditorPreferences) => {
      if (isDisposed || pendingSaveCountRef.current > 0) return;
      const request = Symbol();
      fontRequestRef.current = request;
      const change = changeIdRef.current;
      const font = await verifiedEditFont(next.editFontId).catch(() => null);
      if (isDisposed || request !== fontRequestRef.current || change !== changeIdRef.current) return;
      if (!font) setEditFontNotice("fallback");
      isLoadedRef.current = true;
      applyPreferences(controller.changeEditFont(next, font ?? "monospace"));
      setIsReady(true);
    };
    void controller.load().then(receive).catch(() => {
      if (isDisposed) {
        return;
      }

      applyPreferences(controller.createInitialState());
      isLoadedRef.current = true;
      setIsReady(true);
    });

    void controller.subscribeToPreferences(receive).then((nextUnlisten) => {
      if (isDisposed) {
        nextUnlisten();
        return;
      }

      unlisten = nextUnlisten;
    }).catch(() => {});

    return () => {
      isDisposed = true;
      fontRequestRef.current = null;
      unlisten?.();
    };
  }, [applyPreferences, controller]);

  useEffect(() => {
    if (!memoSettingsSupported) {
      return;
    }

    let isDisposed = false;
    void controller.loadDefaultMemoDirectory().then((directory) => {
      if (!isDisposed) {
        setDefaultMemoDirectory(directory);
      }
    }).catch(() => {});
    return () => {
      isDisposed = true;
    };
  }, [controller, memoSettingsSupported]);

  const commitChange = useCallback(async (change: ChangePreferences) => {
    if (!isLoadedRef.current) {
      throw new Error("エディター設定を読み込めませんでした。");
    }

    const current = preferencesRef.current;
    const next = change(current);
    if (next === current) {
      return;
    }

    preferencesRef.current = next;
    // Memo searches use the folder persisted by Rust.
    setEditorPreferences((displayed) => ({
      ...next,
      memoDirectory: displayed.memoDirectory,
      startupDocumentMode: displayed.startupDocumentMode,
    }));
    pendingSaveCountRef.current += 1;
    const changeId = ++changeIdRef.current;
    const save = saveQueueRef.current.then(() => controller.persist(next));
    saveQueueRef.current = save.then(() => {}, () => {});

    try {
      const persisted = await save;
      persistedPreferencesRef.current = persisted;
      if (changeId === changeIdRef.current) {
        applyPreferences(persisted);
      }
    } catch (error) {
      if (changeId !== changeIdRef.current) {
        return;
      }
      const restored = await controller.load().catch(() => null);
      const font = restored && await verifiedEditFont(restored.editFontId).catch(() => null);
      if (changeId === changeIdRef.current) {
        applyPreferences(restored && font ? restored : persistedPreferencesRef.current);
        throw error;
      }
    } finally {
      pendingSaveCountRef.current -= 1;
    }
  }, [applyPreferences, controller]);

  const scheduleChange = useCallback((change: ChangePreferences) => {
    void commitChange(change).catch(() => {});
  }, [commitChange]);

  const handleShortcutOverridesChange = useCallback((shortcutOverrides: ShortcutOverrides) => {
    return commitChange(current => controller.changeShortcutOverrides(current, shortcutOverrides));
  }, [controller, commitChange]);

  const handleShowMarkdownToolbarChange = useCallback((visible: boolean) => {
    scheduleChange(current => controller.changeShowMarkdownToolbar(current, visible));
  }, [controller, scheduleChange]);

  const handleCompletionAcceptKeyChange = useCallback((key: EditorPreferences["completionAcceptKey"]) => {
    scheduleChange(current => controller.changeCompletionAcceptKey(current, key));
  }, [controller, scheduleChange]);

  const handleMultiCursorModifierChange = useCallback((multiCursorModifier: MultiCursorModifier) => {
    scheduleChange((current) => controller.changeMultiCursorModifier(current, multiCursorModifier));
  }, [controller, scheduleChange]);

  const handleAppFontChange = useCallback((appFontId: AppFontId) => {
    scheduleChange((current) => controller.changeAppFont(current, appFontId));
  }, [controller, scheduleChange]);

  const handleEditFontChange = useCallback((editFontId: EditFontId) => {
    const request = Symbol();
    fontRequestRef.current = request;
    void verifiedEditFont(editFontId).catch(() => null).then(font => {
      if (request !== fontRequestRef.current) return;
      if (!font) {
        setEditFontNotice("invalid");
        return;
      }
      setEditFontNotice(null);
      void commitChange(current => controller.changeEditFont(current, font)).catch(() => {
        if (request === fontRequestRef.current) setEditFontNotice("invalid");
      });
    });
  }, [controller, commitChange]);

  const handleEditFontSizeChange = useCallback((editFontSizePx: EditFontSizePx) => {
    scheduleChange((current) => controller.changeEditFontSize(current, editFontSizePx));
  }, [controller, scheduleChange]);

  const handleSystemFontSizeChange = useCallback((systemFontSizePx: SystemFontSizePx) => {
    scheduleChange((current) => controller.changeSystemFontSize(current, systemFontSizePx));
  }, [controller, scheduleChange]);

  const handleShowLineNumbersChange = useCallback((showLineNumbers: boolean) => {
    scheduleChange((current) => controller.changeShowLineNumbers(current, showLineNumbers));
  }, [controller, scheduleChange]);

  const handleLineWrappingEnabledChange = useCallback((lineWrappingEnabled: boolean) => {
    scheduleChange((current) => controller.changeLineWrappingEnabled(current, lineWrappingEnabled));
  }, [controller, scheduleChange]);

  const handleTableLineWrappingEnabledChange = useCallback((tableLineWrappingEnabled: boolean) => {
    scheduleChange((current) => controller.changeTableLineWrappingEnabled(current, tableLineWrappingEnabled));
  }, [controller, scheduleChange]);

  const handleMarkdownSyntaxChange = useCallback((key: MarkdownSyntaxSetting, enabled: boolean) => {
    scheduleChange((current) => controller.changeMarkdownSyntax(current, key, enabled));
  }, [controller, scheduleChange]);

  const handleStartupEditModeChange = useCallback((startupEditMode: StartupEditMode) => {
    scheduleChange((current) => controller.changeStartupEditMode(current, startupEditMode));
  }, [controller, scheduleChange]);

  const handleWindowsStartupTrayResidentChange = useCallback((windowsStartupTrayResidentEnabled: boolean) => {
    scheduleChange((current) => controller.changeWindowsStartupTrayResident(current, windowsStartupTrayResidentEnabled));
  }, [controller, scheduleChange]);

  const reportMemoSettingsError = useCallback((error: unknown) => {
    setMemoSettingsError(error instanceof Error ? error.message : "メモ設定を保存できませんでした。");
  }, []);

  const handleStartupDocumentModeChange = useCallback((startupDocumentMode: StartupDocumentMode) => {
    setMemoSettingsError(null);
    void commitChange((current) => controller.changeStartupDocumentMode(current, startupDocumentMode))
      .catch(reportMemoSettingsError);
  }, [commitChange, controller, reportMemoSettingsError]);

  const handleChooseMemoDirectory = useCallback(() => {
    if (isChoosingDirectoryRef.current) {
      return;
    }

    isChoosingDirectoryRef.current = true;
    setIsChoosingMemoDirectory(true);
    setMemoSettingsError(null);
    void controller.chooseMemoDirectory()
      .then((directory) => directory === null
        ? undefined
        : commitChange((current) => controller.changeMemoDirectory(current, directory)))
      .catch(reportMemoSettingsError)
      .finally(() => {
        isChoosingDirectoryRef.current = false;
        setIsChoosingMemoDirectory(false);
      });
  }, [commitChange, controller, reportMemoSettingsError]);

  const handleResetMemoDirectory = useCallback(() => {
    setMemoSettingsError(null);
    void commitChange((current) => controller.changeMemoDirectory(current, null)).catch(reportMemoSettingsError);
  }, [commitChange, controller, reportMemoSettingsError]);

  const { memoDirectory, startupDocumentMode } = editorPreferences;
  const memoSettings = useMemo<MemoSettings | null>(() => memoSettingsSupported ? {
    defaultMemoDirectory,
    errorMessage: memoSettingsError,
    isChoosingDirectory: isChoosingMemoDirectory,
    memoDirectory,
    startupDocumentMode,
    onChooseMemoDirectory: handleChooseMemoDirectory,
    onResetMemoDirectory: handleResetMemoDirectory,
    onStartupDocumentModeChange: handleStartupDocumentModeChange,
  } : null, [
    defaultMemoDirectory,
    handleChooseMemoDirectory,
    handleResetMemoDirectory,
    handleStartupDocumentModeChange,
    isChoosingMemoDirectory,
    memoDirectory,
    memoSettingsError,
    memoSettingsSupported,
    startupDocumentMode,
  ]);

  return {
    appFontId: editorPreferences.appFontId,
    canControlWindowsStartupTrayResident,
    editFontId: editorPreferences.editFontId,
    editFontNotice,
    editFontSizePx: editorPreferences.editFontSizePx,
    isReady,
    lineWrappingEnabled: editorPreferences.lineWrappingEnabled,
    tableLineWrappingEnabled: editorPreferences.tableLineWrappingEnabled,
    underscoreUnderline: editorPreferences.underscoreUnderline,
    doubleUnderscoreUnderline: editorPreferences.doubleUnderscoreUnderline,
    memoSettings,
    completionAcceptKey: editorPreferences.completionAcceptKey,
    showMarkdownToolbar: editorPreferences.showMarkdownToolbar,
    onShowMarkdownToolbarChange: handleShowMarkdownToolbarChange,
    onCompletionAcceptKeyChange: handleCompletionAcceptKeyChange,
    multiCursorModifier: editorPreferences.multiCursorModifier,
    showLineNumbers: editorPreferences.showLineNumbers,
    shortcutOverrides: editorPreferences.shortcutOverrides,
    startupEditMode: editorPreferences.startupEditMode,
    systemFontSizePx: editorPreferences.systemFontSizePx,
    windowsStartupTrayResidentEnabled: editorPreferences.windowsStartupTrayResidentEnabled,
    onAppFontChange: handleAppFontChange,
    onEditFontChange: handleEditFontChange,
    onEditFontSizeChange: handleEditFontSizeChange,
    onLineWrappingEnabledChange: handleLineWrappingEnabledChange,
    onTableLineWrappingEnabledChange: handleTableLineWrappingEnabledChange,
    onMarkdownSyntaxChange: handleMarkdownSyntaxChange,
    onSystemFontSizeChange: handleSystemFontSizeChange,
    onMultiCursorModifierChange: handleMultiCursorModifierChange,
    onShowLineNumbersChange: handleShowLineNumbersChange,
    onShortcutOverridesChange: handleShortcutOverridesChange,
    onStartupEditModeChange: handleStartupEditModeChange,
    onWindowsStartupTrayResidentChange: handleWindowsStartupTrayResidentChange,
  };
}
