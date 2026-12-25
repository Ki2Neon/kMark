import { planModelViewpointSave } from "../../adapters/browser/browserModelViewpointEdit";
import { t, useUiLanguage } from "../../i18n";
import {
  lazy,
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { selectStartupLayoutMode, type LayoutMode } from "../../domain/editor";
import {
  type AppFontId,
  type EditFontId,
  type EditFontSizePx,
  type MarkdownSyntaxSetting,
  type MultiCursorModifier,
  type StartupEditMode,
  type SystemFontSizePx,
} from "../../domain/editorPreferences";
import { type AppThemeId } from "../../domain/theme";
import { MenuSection } from "../components/MenuSection";
import { MarkdownInput } from "../components/MarkdownInput";
import { DirtyIndicator } from "../components/DirtyIndicator";
import { MarkdownPreview } from "../components/MarkdownPreview";
import { PreviewContextMenu } from "../components/PreviewContextMenu";
import { PortableExportDialog } from "../components/PortableExportDialog";
import { UnsavedExitDialog } from "../components/UnsavedExitDialog";
import { ExternalProposalReviewDialog } from "../components/ExternalProposalReviewDialog";
import { ExternalFileConflictDialog } from "../components/ExternalFileConflictDialog";
import { useConfirmSaveOnExit } from "../hooks/useConfirmSaveOnExit";
import { useDesktopMenuVisibility } from "../hooks/useDesktopMenuVisibility";
import { useDesktopWorkspaceSplit } from "../hooks/useDesktopWorkspaceSplit";
import { type MemoSettings } from "../hooks/useEditorPreferences";
import { useExternalMarkdownRequests } from "../hooks/useExternalMarkdownRequests";
import { type EditorSearchMode, type InitialEditorDocumentMode, useMarkdownEditor } from "../hooks/useMarkdownEditor";
import { MenuExpandedContext, useShortcutCommands, useShortcuts } from "../shortcuts";
import { ToolbarPreviewContext } from "../toolbarPreview";
import { useHelpWindow } from "../hooks/useHelpWindow";
import { usePresenterPublisher } from "../hooks/usePresenterPublisher";
import { usePortableExport } from "../hooks/usePortableExport";
import { type MobileSectionId, useMobileSectionNavigation } from "../hooks/useMobileSectionNavigation";
import { MAX_PREVIEW_ZOOM_SCALE, MIN_PREVIEW_ZOOM_SCALE, usePreviewInteraction } from "../hooks/usePreviewInteraction";
import { usePreviewPreferences } from "../hooks/usePreviewPreferences";
import { useWindowTitle } from "../hooks/useWindowTitle";
import { useExternalApiPreferences } from "../hooks/useExternalApiPreferences";
import { openExternalLink } from "../../adapters/browser/browserExternalLinkOpener";
import { getKmarkModelViewerViewpoint } from "../../adapters/browser/browserModelRenderer";
import { resolveDocumentFileStem } from "../../adapters/browser/browserRustCore";
import { createBrowserSubWindowGateway } from "../../adapters/browser/browserSubWindowGateway";
import { SubWindowController } from "../../application/subWindow/subWindowController";
import {
  DEFAULT_SUB_WINDOW_BROWSER_FADE_MS,
  DEFAULT_SUB_WINDOW_PAGE_TRANSITION_FADE_MS,
} from "../../application/subWindow/subWindowPorts";
import { resolveLibraryTab, type LibraryTab } from "../../domain/library";
import { readLibraryTab } from "../../adapters/browser/browserLibrary";

const LibraryDialog = lazy(() => import("../components/TemplateDialog"));

const ACCEPTED_MARKDOWN_FILES = ".md,.markdown,.mdown,.mkd,.txt,text/markdown,text/plain";
const DESKTOP_MENU_TRANSITION_MS = 60;
const ERROR_TOAST_DURATION_MS = 2400;
const PREVIEW_CURSOR_FOLLOW_THROTTLE_MS = 80;

function createSubWindowController(): SubWindowController {
  return new SubWindowController({
    clock: {
      now: () => Date.now(),
    },
    gateway: createBrowserSubWindowGateway(),
  });
}

type MarkdownEditorScreenProps = {
  readonly appFontId: AppFontId;
  readonly appThemeId: AppThemeId;
  readonly canControlWindowsStartupTrayResident: boolean;
  readonly editFontId: EditFontId;
  readonly editFontSizePx: EditFontSizePx;
  readonly initialDocumentMode: InitialEditorDocumentMode;
  readonly initialExternalSessionId: string | null;
  readonly lineWrappingEnabled: boolean;
  readonly tableLineWrappingEnabled: boolean;
  readonly underscoreUnderline: boolean;
  readonly doubleUnderscoreUnderline: boolean;
  readonly memoSettings?: MemoSettings | null;
  readonly systemFontSizePx: SystemFontSizePx;
  readonly completionAcceptKey: "tab" | "enter";
  readonly showMarkdownToolbar: boolean;
  readonly onShowMarkdownToolbarChange: (visible: boolean) => void;
  readonly multiCursorModifier: MultiCursorModifier;
  readonly showLineNumbers: boolean;
  readonly startupEditMode: StartupEditMode;
  readonly windowsStartupTrayResidentEnabled: boolean;
  readonly onAppFontChange: (appFontId: AppFontId) => void;
  readonly onAppThemeChange: (appThemeId: AppThemeId) => void;
  readonly onEditFontChange: (editFontId: EditFontId) => void;
  readonly onEditFontSizeChange: (editFontSizePx: EditFontSizePx) => void;
  readonly onLineWrappingEnabledChange: (lineWrappingEnabled: boolean) => void;
  readonly onTableLineWrappingEnabledChange: (tableLineWrappingEnabled: boolean) => void;
  readonly onMarkdownSyntaxChange: (key: MarkdownSyntaxSetting, enabled: boolean) => void;
  readonly onSystemFontSizeChange: (systemFontSizePx: SystemFontSizePx) => void;
  readonly onCompletionAcceptKeyChange: (key: "tab" | "enter") => void;
  readonly onMultiCursorModifierChange: (multiCursorModifier: MultiCursorModifier) => void;
  readonly onPreviewUsesAppThemeColorsChange: (previewUsesAppThemeColors: boolean) => void;
  readonly onShowLineNumbersChange: (showLineNumbers: boolean) => void;
  readonly onStartupEditModeChange: (startupEditMode: StartupEditMode) => void;
  readonly onWindowsStartupTrayResidentChange: (windowsStartupTrayResidentEnabled: boolean) => void;
  readonly previewUsesAppThemeColors: boolean;
};

function getMobileSectionLabel(section: MobileSectionId): string {
  return section;
}

function detectLayoutMode(): LayoutMode {
  if (typeof window === "undefined") {
    return "desktop";
  }

  const navigatorWithUAData = navigator as Navigator & {
    readonly userAgentData?: {
      readonly mobile?: boolean;
    };
  };

  return selectStartupLayoutMode({
    isMobileDevice:
      navigatorWithUAData.userAgentData?.mobile === true ||
      /android|iphone|ipad|ipod/iu.test(navigator.userAgent),
  });
}

export function MarkdownEditorScreen({
  appFontId,
  appThemeId,
  canControlWindowsStartupTrayResident,
  editFontId,
  editFontSizePx,
  initialDocumentMode,
  initialExternalSessionId,
  lineWrappingEnabled,
  tableLineWrappingEnabled,
  underscoreUnderline,
  doubleUnderscoreUnderline,
  memoSettings,
  systemFontSizePx,
  completionAcceptKey,
  showMarkdownToolbar,
  onShowMarkdownToolbarChange,
  multiCursorModifier,
  showLineNumbers,
  startupEditMode,
  windowsStartupTrayResidentEnabled,
  onAppFontChange,
  onAppThemeChange,
  onEditFontChange,
  onEditFontSizeChange,
  onLineWrappingEnabledChange,
  onTableLineWrappingEnabledChange,
  onMarkdownSyntaxChange,
  onSystemFontSizeChange,
  onCompletionAcceptKeyChange,
  onMultiCursorModifierChange,
  onPreviewUsesAppThemeColorsChange,
  onShowLineNumbersChange,
  onStartupEditModeChange,
  onWindowsStartupTrayResidentChange,
  previewUsesAppThemeColors,
}: MarkdownEditorScreenProps) {
  const dummyLanguage = useUiLanguage();
  const [activeEditCursorLine, setActiveEditCursorLine] = useState<number | null>(1);
  const externalApi = useExternalApiPreferences();
  const {
    isPreviewVisible,
    previewDisplayMode,
    plantumlHttpsHosts,
    onPlantUmlHttpsHostsChange,
    onPreviewDisplayModeChange,
    onPreviewVisibilityChange: onStoredPreviewVisibilityChange,
  } = usePreviewPreferences({ manageVisibilityByAppInstance: true });
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  const toolbarPreview = useMemo(() => ({
    host: toolbarHost, isPreviewVisible, previewDisplayMode, previewUsesAppThemeColors,
  }), [toolbarHost, isPreviewVisible, previewDisplayMode, previewUsesAppThemeColors]);
  const syntax = useMemo(() => ({
    underscoreUnderline, doubleUnderscoreUnderline, dummyLanguage,
  }), [underscoreUnderline, doubleUnderscoreUnderline, dummyLanguage]);
  const {
    canOpenDocumentWithNativePicker,
    document: editorDocument,
    presenterSource,
    currentDocumentFilePath,
    errorMessage,
    externalFileConflict,
    externalFileError,
    externalSession,
    fileName,
    flushBeforeDocumentChange,
    flushEditorSession,
    isDesktopRuntime,
    isDirty,
    isExternalFileBusy,
    isManagedMemo,
    isReady: isEditorReady,
    previewHtml,
    previewSectionHtmls,
    savedMemosRevision,
    handleClearPendingExternalDocuments,
    previewPages,
    renderedPreviewMode,
    defaultPreviewPageStyle,
    defaultPreviewTextStyle,
    confirmDiscard,
    endManagedMemo,
    getPortableExportSource,
    prepareTemplate,
    applyTemplate,
    openEditorSearch,
    applyPreviewEdit,
    insertHelpExample,
    handleEditorHandleChange,
    handleEditorTransaction,
    handleCancelStagedFileOperation,
    handleCommitStagedFileOperation,
    handleLoadExternalDocument,
    handleExternalFileCancel,
    handleExternalFileDiscard,
    handleExternalFileOverwrite,
    handleOpenCurrentDocumentFolder,
    handleOpenDocumentFromPicker,
    handleOpenRecentFile,
    handlePickedFile,
    handleReloadPlantUml,
    handleResetDocument,
    handleOverwriteSaveDocument,
    handlePrintDocument,
    handleSaveDocumentAs,
    handleTakePendingExternalDocuments,
    subscribeToExternalDocumentRequests,
    handleErrorClear,
    handleErrorRaise,
    handleInsertAsset,
    handleImportDroppedAssets,
    handleImportPastedAssets,
  } = useMarkdownEditor(startupEditMode, {
    syntax,
    initialDocumentMode,
    initialExternalSessionId,
    previewColorKey: previewUsesAppThemeColors ? `app:${appThemeId}` : "fixed",
    previewDisplayMode,
    plantumlHttpsHosts,
    activeSourceLine: activeEditCursorLine,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { openSettings } = useShortcuts();
  const editSelectionRequestIdRef = useRef(0);
  const lastPreviewCursorFollowAtRef = useRef(0);
  const pendingPreviewCursorLineRef = useRef<number | null>(null);
  const previewCursorFollowTimeoutRef = useRef<number | null>(null);
  const subWindowControllerRef = useRef<SubWindowController | null>(null);

  if (subWindowControllerRef.current === null) {
    subWindowControllerRef.current = createSubWindowController();
  }

  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => detectLayoutMode());
  const [isEditFocused, setIsEditFocused] = useState(false);
  const [editSelectionRequest, setEditSelectionRequest] = useState<{ readonly lineNumber: number; readonly requestId: number } | null>(null);
  const [subWindowBrowserFadeMs, setSubWindowBrowserFadeMs] = useState(DEFAULT_SUB_WINDOW_BROWSER_FADE_MS);
  const [subWindowPageTransitionFadeMs, setSubWindowPageTransitionFadeMs] = useState(DEFAULT_SUB_WINDOW_PAGE_TRANSITION_FADE_MS);
  const [subWindowSourceId, setSubWindowSourceId] = useState<string | null>(null);
  const previewHighlightSourceLine = isEditFocused ? activeEditCursorLine : null;
  const blurActiveElement = useCallback(() => {
    const activeElement = document.activeElement;

    if (activeElement instanceof HTMLElement) {
      activeElement.blur();
    }
  }, []);
  const {
    closeDesktopMenu,
    closeDesktopMenuImmediately,
    isDesktopMenuMounted,
    isDesktopMenuVisible,
    toggleDesktopMenu,
  } = useDesktopMenuVisibility({ transitionMs: DESKTOP_MENU_TRANSITION_MS });
  const {
    desktopLayoutStyle,
    desktopSplitRatio,
    desktopWorkspaceRef,
    handleDividerDoubleClick,
    handleDividerKeyDown,
    handleDividerPointerDown,
    handleDividerPointerEnd,
    handleDividerPointerMove,
    isDesktopResizing,
    maximumDesktopSplitRatio,
    minimumDesktopSplitRatio,
  } = useDesktopWorkspaceSplit({ layoutMode, isPreviewVisible: isEditorReady && isPreviewVisible });
  const {
    dismissMobileMenu,
    handleMobileTrackPointerDown,
    handleMobileTrackPointerEnd,
    handleMobileTrackPointerMove,
    isMobileDragging,
    mobileNavStyle,
    mobileSection,
    mobileSectionOrder,
    mobileTrackInnerStyle,
    mobileTrackRef,
    prepareForLayoutModeChange,
    requestMobileSection,
    resetMobileDrag,
  } = useMobileSectionNavigation({
    blurActiveElement,
    isEditFocused,
    isPreviewVisible,
    layoutMode,
  });
  const isPreviewInteractionAvailable = isPreviewVisible && (layoutMode === "desktop" || mobileSection === "preview");
  const handlePreviewModelViewpointSave = useCallback((modelViewer: HTMLElement) => {
    setIsEditFocused(false);

    const sourceLineStart = Number.parseInt(modelViewer.dataset.sourceLineStart ?? "", 10);
    const viewpoint = getKmarkModelViewerViewpoint(modelViewer);

    if (!Number.isFinite(sourceLineStart) || viewpoint === null) {
      handleErrorRaise(t("3Dモデルの画角を保存できませんでした。"));
      return;
    }

    if (!modelViewer.isConnected || !applyPreviewEdit(
      (source) => planModelViewpointSave(source, sourceLineStart, viewpoint),
    )) {
      handleErrorRaise(t("3Dモデルの対象を特定できません。プレビュー更新後、1行に1モデルを指定して再試行してください。"));
    }
  }, [applyPreviewEdit, handleErrorRaise]);
  const {
    contextMenuRef: previewContextMenuRef,
    contextMenuState: previewContextMenuState,
    contextMenuStyle: previewContextMenuStyle,
    handleAllModelCamerasReset: handlePreviewAllModelCamerasReset,
    handleModelCameraReset: handlePreviewModelCameraReset,
    handleModelViewpointSave: handlePreviewModelViewpointSaveRequest,
    handlePreviewContextMenu: handlePreviewInteractionContextMenu,
    handleZoomFullFit: handlePreviewZoomFullFit,
    handleZoomFit: handlePreviewZoomFit,
    handleZoomScaleChange: handlePreviewZoomScaleChange,
    hasModelCameraTarget: previewContextMenuHasModelCameraTarget,
    hasModelCameraTargets: previewContextMenuHasModelCameraTargets,
    fitMode: previewFitMode,
    zoomScale: previewZoomScale,
  } = usePreviewInteraction({
    contextMenuExtraItemCount: previewDisplayMode === "a4" ? 1 : 0,
    displayMode: previewDisplayMode,
    isAvailable: isPreviewInteractionAvailable,
    onModelViewpointSave: handlePreviewModelViewpointSave,
  });
  const handlePreviewContextMenu = useCallback((
    clientX: number,
    clientY: number,
    modelViewer: HTMLElement | null,
    modelViewerRoot: HTMLElement,
  ) => {
    setIsEditFocused(false);
    handlePreviewInteractionContextMenu(clientX, clientY, modelViewer, modelViewerRoot);
  }, [handlePreviewInteractionContextMenu]);

  useEffect(() => {
    if (layoutMode !== "mobile") {
      setIsEditFocused(false);
    }
  }, [layoutMode]);

  useEffect(() => {
    if (errorMessage === null) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      handleErrorClear();
    }, ERROR_TOAST_DURATION_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [errorMessage, handleErrorClear]);

  const normalizedFileName = fileName.trim().length > 0 ? fileName.trim() : "untitled.md";
  const presenter = usePresenterPublisher({
    source: presenterSource,
    title: normalizedFileName,
    fade: subWindowPageTransitionFadeMs,
    browserFade: subWindowBrowserFadeMs,
    report: handleErrorRaise,
  });
  const documentFileStem = resolveDocumentFileStem(normalizedFileName);
  const subWindowStateRequest = useMemo(() => ({
    activeSourceLine: previewHighlightSourceLine,
    browserFadeMs: subWindowBrowserFadeMs,
    pageTransitionFadeMs: subWindowPageTransitionFadeMs,
    preview: renderedPreviewMode === "standard"
      ? {
          mode: "standard" as const,
          html: previewHtml,
          defaultPageStyle: defaultPreviewPageStyle,
          defaultTextStyle: defaultPreviewTextStyle,
        }
      : {
          mode: "a4" as const,
          pages: previewPages,
          defaultPageStyle: defaultPreviewPageStyle,
          defaultTextStyle: defaultPreviewTextStyle,
        },
    title: normalizedFileName,
  }), [
    defaultPreviewPageStyle,
    defaultPreviewTextStyle,
    normalizedFileName,
    previewHighlightSourceLine,
    previewHtml,
    previewPages,
    renderedPreviewMode,
    subWindowBrowserFadeMs,
    subWindowPageTransitionFadeMs,
  ]);
  const subWindowStateRequestRef = useRef(subWindowStateRequest);

  useEffect(() => {
    subWindowStateRequestRef.current = subWindowStateRequest;
  }, [subWindowStateRequest]);

  useWindowTitle(documentFileStem);
  const confirmSaveOnExit = useConfirmSaveOnExit({
    enabled: isEditorReady,
    isDirty,
    onAutoSaveBeforeExit: isManagedMemo ? flushBeforeDocumentChange : undefined,
    onBeforeExit: flushEditorSession,
    onDiscardConfirmed: (request) => {
      endManagedMemo();
      if (request === "window-close") {
        handleResetDocument(true);
      }
    },
    onErrorRaise: handleErrorRaise,
    onSaveDocument: handleOverwriteSaveDocument,
  });

  const handleRequestOpen = useCallback(async () => {
    if (!confirmDiscard()) {
      return;
    }

    closeDesktopMenu();

    if (canOpenDocumentWithNativePicker) {
      await handleOpenDocumentFromPicker();
      return;
    }

    fileInputRef.current?.click();
  }, [canOpenDocumentWithNativePicker, closeDesktopMenu, confirmDiscard, handleOpenDocumentFromPicker]);

  const handleRequestOpenCurrentDocumentFolder = useCallback(() => {
    closeDesktopMenu();
    void handleOpenCurrentDocumentFolder();
  }, [closeDesktopMenu, handleOpenCurrentDocumentFolder]);

  const handleRequestOverwriteSave = useCallback(() => {
    closeDesktopMenu();
    void handleOverwriteSaveDocument();
  }, [closeDesktopMenu, handleOverwriteSaveDocument]);

  const handleRequestSaveAs = useCallback(() => {
    closeDesktopMenu();
    void handleSaveDocumentAs();
  }, [closeDesktopMenu, handleSaveDocumentAs]);

  const handleRequestPrint = useCallback(() => {
    closeDesktopMenu();
    void handlePrintDocument(previewDisplayMode);
  }, [closeDesktopMenu, handlePrintDocument, previewDisplayMode]);

  const {
    dialog: exportDialog,
    start: startExport,
    save: saveExport,
    cancel: cancelExport,
    saved: exportSaved,
  } = usePortableExport();
  const handleRequestPortableExport = useCallback(() => {
    closeDesktopMenu();
    void startExport(() => getPortableExportSource(documentFileStem));
  }, [closeDesktopMenu, documentFileStem, getPortableExportSource, startExport]);

  useEffect(() => {
    if (!isEditorReady) {
      return;
    }

    let isDisposed = false;
    let registeredSourceId: string | null = null;

    void subWindowControllerRef.current?.registerSource(subWindowStateRequestRef.current)
      .then((sourceId) => {
        if (isDisposed) {
          void subWindowControllerRef.current?.unregisterSource(sourceId).catch(() => {});
          return;
        }

        registeredSourceId = sourceId;
        setSubWindowSourceId(sourceId);
        void subWindowControllerRef.current?.activateSource(sourceId).catch(() => {});
      })
      .catch(() => {});

    return () => {
      isDisposed = true;
      setSubWindowSourceId(null);

      if (registeredSourceId !== null) {
        void subWindowControllerRef.current?.unregisterSource(registeredSourceId).catch(() => {});
      }
    };
  }, [isEditorReady]);

  useEffect(() => {
    if (!isEditorReady || subWindowSourceId === null) {
      return;
    }

    void subWindowControllerRef.current?.publishSourceState(subWindowSourceId, subWindowStateRequest).catch(() => {});
  }, [isEditorReady, subWindowSourceId, subWindowStateRequest]);

  useEffect(() => {
    if (!isEditorReady || subWindowSourceId === null) {
      return;
    }

    const unregisterSource = () => {
      void subWindowControllerRef.current?.unregisterSource(subWindowSourceId).catch(() => {});
    };

    window.addEventListener("beforeunload", unregisterSource);

    return () => {
      window.removeEventListener("beforeunload", unregisterSource);
    };
  }, [isEditorReady, subWindowSourceId]);

  useEffect(() => {
    if (!isEditorReady || subWindowSourceId === null) {
      return;
    }

    const activateSource = () => {
      void subWindowControllerRef.current?.publishSourceState(
        subWindowSourceId,
        subWindowStateRequestRef.current,
      ).then(() => (
        subWindowControllerRef.current?.activateSource(subWindowSourceId)
      )).catch(() => {});
    };

    if (document.hasFocus()) {
      activateSource();
    }

    window.addEventListener("focus", activateSource);

    return () => {
      window.removeEventListener("focus", activateSource);
    };
  }, [isEditorReady, subWindowSourceId]);

  const handleRequestOpenSubWindow = useCallback(() => {
    closeDesktopMenu();

    if (subWindowSourceId !== null) {
      void subWindowControllerRef.current?.publishSourceState(
        subWindowSourceId,
        subWindowStateRequestRef.current,
      ).then(() => (
        subWindowControllerRef.current?.activateSource(subWindowSourceId)
      )).catch(() => {});
    }

    void subWindowControllerRef.current?.open().catch((error) => {
      handleErrorRaise(error instanceof Error ? error.message : t("サブウィンドウを開けませんでした。"));
    });
  }, [
    closeDesktopMenu,
    handleErrorRaise,
    subWindowSourceId,
  ]);

  const handleRequestNew = useCallback(() => {
    if (!confirmDiscard()) {
      return;
    }

    closeDesktopMenu();
    handleResetDocument();
  }, [closeDesktopMenu, confirmDiscard, handleResetDocument]);

  const handleFileSelection = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0] ?? null;

      void handlePickedFile(file);
      event.currentTarget.value = "";
    },
    [handlePickedFile],
  );

  const handlePreviewVisibilityChange = useCallback((nextIsPreviewVisible: boolean) => {
    onStoredPreviewVisibilityChange(nextIsPreviewVisible);

    if (!nextIsPreviewVisible) {
      resetMobileDrag();
    }
  }, [onStoredPreviewVisibilityChange, resetMobileDrag]);

  const handleLayoutModeChange = useCallback((nextLayoutMode: LayoutMode) => {
    closeDesktopMenuImmediately();
    blurActiveElement();
    setIsEditFocused(false);
    prepareForLayoutModeChange(nextLayoutMode);
    setLayoutMode(nextLayoutMode);
  }, [blurActiveElement, closeDesktopMenuImmediately, prepareForLayoutModeChange]);

  const handleEditFocusChange = useCallback((nextIsFocused: boolean) => {
    setIsEditFocused(nextIsFocused);
  }, []);

  const clearPendingPreviewCursorFollow = useCallback(() => {
    if (previewCursorFollowTimeoutRef.current !== null) {
      window.clearTimeout(previewCursorFollowTimeoutRef.current);
      previewCursorFollowTimeoutRef.current = null;
    }

    pendingPreviewCursorLineRef.current = null;
  }, []);

  const commitPreviewCursorLine = useCallback((nextCursorLine: number) => {
    lastPreviewCursorFollowAtRef.current = window.performance.now();
    pendingPreviewCursorLineRef.current = null;

    startTransition(() => {
      setActiveEditCursorLine((currentCursorLine) => (
        currentCursorLine === nextCursorLine ? currentCursorLine : nextCursorLine
      ));
    });
  }, []);

  const flushPendingPreviewCursorLine = useCallback(() => {
    previewCursorFollowTimeoutRef.current = null;

    if (pendingPreviewCursorLineRef.current === null) {
      return;
    }

    commitPreviewCursorLine(pendingPreviewCursorLineRef.current);
  }, [commitPreviewCursorLine]);

  const handleEditCursorLineChange = useCallback((nextCursorLine: number) => {
    const elapsedMs = window.performance.now() - lastPreviewCursorFollowAtRef.current;

    if (elapsedMs >= PREVIEW_CURSOR_FOLLOW_THROTTLE_MS && previewCursorFollowTimeoutRef.current === null) {
      commitPreviewCursorLine(nextCursorLine);
      return;
    }

    pendingPreviewCursorLineRef.current = nextCursorLine;

    if (previewCursorFollowTimeoutRef.current !== null) {
      return;
    }

    previewCursorFollowTimeoutRef.current = window.setTimeout(
      flushPendingPreviewCursorLine,
      Math.max(0, PREVIEW_CURSOR_FOLLOW_THROTTLE_MS - elapsedMs),
    );
  }, [commitPreviewCursorLine, flushPendingPreviewCursorLine]);

  const handlePreviewSourceLineDoubleClick = useCallback((lineNumber: number) => {
    const nextRequestId = editSelectionRequestIdRef.current + 1;
    editSelectionRequestIdRef.current = nextRequestId;

    clearPendingPreviewCursorFollow();
    setActiveEditCursorLine(lineNumber);
    setEditSelectionRequest({ lineNumber, requestId: nextRequestId });

    if (layoutMode === "mobile") {
      requestMobileSection("edit");
    }
  }, [clearPendingPreviewCursorFollow, layoutMode, requestMobileSection]);

  useEffect(() => {
    if (!isEditorReady || subWindowSourceId === null) {
      return;
    }

    let isDisposed = false;
    let unlisten: (() => void) | null = null;

    void subWindowControllerRef.current?.subscribeSourceLineSelection((request) => {
      if (isDisposed || request.sourceId !== subWindowSourceId) {
        return;
      }

      handlePreviewSourceLineDoubleClick(request.lineNumber);
    }).then((nextUnlisten) => {
      if (isDisposed) {
        nextUnlisten();
        return;
      }

      unlisten = nextUnlisten;
    }).catch(() => {});

    return () => {
      isDisposed = true;
      unlisten?.();
    };
  }, [handlePreviewSourceLineDoubleClick, isEditorReady, subWindowSourceId]);

  useEffect(() => (
    () => {
      clearPendingPreviewCursorFollow();
    }
  ), [clearPendingPreviewCursorFollow]);

  const handlePreviewExternalLinkOpen = useCallback((url: string) => {
    void openExternalLink(url).catch((error) => {
      handleErrorRaise(error instanceof Error ? error.message : t("外部リンクを開けませんでした。"));
    });
  }, [handleErrorRaise]);

  const focusExternalDocument = useCallback(() => {
    if (layoutMode === "desktop") {
      closeDesktopMenu();
      return;
    }

    requestMobileSection("edit");
  }, [closeDesktopMenu, layoutMode, requestMobileSection]);

  useExternalMarkdownRequests({
    clearPendingExternalDocuments: handleClearPendingExternalDocuments,
    confirmDiscard,
    enabled: isEditorReady,
    onBeforeLoadExternalDocument: focusExternalDocument,
    onLoadExternalDocument: handleLoadExternalDocument,
    subscribeToExternalDocumentRequests,
    takePendingExternalDocuments: handleTakePendingExternalDocuments,
  });

  const handleShortcutMenuToggle = useCallback(() => {
    if (layoutMode === "desktop") {
      toggleDesktopMenu();
      return;
    }

    requestMobileSection("menu");
  }, [layoutMode, requestMobileSection, toggleDesktopMenu]);

  const focusSidebar = useCallback((node: HTMLDivElement | null) => {
    node?.focus({ preventScroll: true });
  }, []);

  const handleShortcutDismissMenu = useCallback(() => {
    if (layoutMode === "desktop") {
      if (!isDesktopMenuVisible) return;
      closeDesktopMenu();
      requestAnimationFrame(() => {
        desktopWorkspaceRef.current?.querySelector<HTMLElement>(".cm-content")?.focus({ preventScroll: true });
      });
      return;
    }

    dismissMobileMenu();
  }, [closeDesktopMenu, desktopWorkspaceRef, dismissMobileMenu, isDesktopMenuVisible, layoutMode]);

  const handleShortcutSearch = useCallback((mode: EditorSearchMode) => {
    if (layoutMode === "desktop") {
      closeDesktopMenu();
    } else {
      requestMobileSection("edit");
    }
    openEditorSearch(mode);
  }, [closeDesktopMenu, layoutMode, openEditorSearch, requestMobileSection]);

  const [libraryTab, setLibraryTab] = useState<LibraryTab | null>(null);
  const showLibrary = useCallback((requested?: LibraryTab) => {
    closeDesktopMenuImmediately();
    if (layoutMode === "mobile") requestMobileSection("edit");
    setLibraryTab(resolveLibraryTab(requested ?? readLibraryTab(), memoSettings != null));
  }, [closeDesktopMenuImmediately, layoutMode, memoSettings, requestMobileSection]);

  const help = useHelpWindow(editorDocument.key, insertHelpExample, handleErrorRaise);
  const showHelp = () => {
    closeDesktopMenu();
    help("start");
  };
  useShortcutCommands({
    "view.dismiss": handleShortcutDismissMenu,
    "view.menu": isDesktopMenuVisible ? handleShortcutDismissMenu : handleShortcutMenuToggle,
    "edit.find": () => handleShortcutSearch("find"),
    "edit.replace": () => handleShortcutSearch("replace"),
    "file.new": handleRequestNew,
    "file.open": handleRequestOpen,
    "file.print": handleRequestPrint,
    "file.save": handleRequestOverwriteSave,
    "file.saveAs": handleRequestSaveAs,
    "file.folder": handleRequestOpenCurrentDocumentFolder,
    "file.exportHtml": handleRequestPortableExport,
    "file.recent": () => showLibrary("recent"),
    "file.memos": () => showLibrary("memos"),
    "view.preview": () => handlePreviewVisibilityChange(!isPreviewVisible),
    "view.paper": () => onPreviewDisplayModeChange(previewDisplayMode === "a4" ? "standard" : "a4"),
    "view.lineNumbers": () => onShowLineNumbersChange(!showLineNumbers),
    "view.lineWrapping": () => onLineWrappingEnabledChange(!lineWrappingEnabled),
    "view.tableLineWrapping": () => onTableLineWrappingEnabledChange(!tableLineWrappingEnabled),
    "view.colors": () => onPreviewUsesAppThemeColorsChange(!previewUsesAppThemeColors),
    "view.layout": () => handleLayoutModeChange(layoutMode === "desktop" ? "mobile" : "desktop"),
    "view.subwindow": handleRequestOpenSubWindow,
    "preview.fit": handlePreviewZoomFit,
    "preview.fitAll": handlePreviewZoomFullFit,
    "preview.regenerate": handleReloadPlantUml,
    "help.manual": showHelp,
  }, isEditorReady && !confirmSaveOnExit.isOpen && exportDialog === null, id => {
    if (id === "file.memos" || id === "file.recent") return memoSettings != null;
    if (id === "file.exportHtml" || id === "file.folder") return isDesktopRuntime;
    if (id === "preview.fitAll") return isPreviewVisible && previewDisplayMode === "a4";
    return id !== "preview.fit" || isPreviewVisible;
  });

  if (!isEditorReady) {
    return null;
  }

  const menuSectionProps = {
    onClose: handleShortcutDismissMenu,
    onHelp: showHelp,
    onShortcuts: () => {
      closeDesktopMenuImmediately();
      openSettings();
    },
    appFontId,
    appThemeId,
    canControlWindowsStartupTrayResident,
    editFontId,
    editFontSizePx,
    externalApiAvailable: externalApi.available,
    externalApiError: externalApi.error,
    externalApiIsSaving: externalApi.isSaving,
    externalApiPreferences: externalApi.preferences,
    externalApiStatus: externalApi.status,
    systemFontSizePx,
    isPreviewVisible,
    layoutMode,
    lineWrappingEnabled,
    tableLineWrappingEnabled,
    underscoreUnderline,
    doubleUnderscoreUnderline,
    memoSettings,
    completionAcceptKey,
    showMarkdownToolbar,
    onShowMarkdownToolbarChange,
    multiCursorModifier,
    onAppFontChange,
    onAppThemeChange,
    onEditFontChange,
    onEditFontSizeChange,
    onExternalApiAddRoot: () => void externalApi.addRoot(),
    onExternalApiEnabledChange: externalApi.setEnabled,
    onExternalApiRemoveRoot: externalApi.removeRoot,
    onLineWrappingEnabledChange,
    onTableLineWrappingEnabledChange,
    onMarkdownSyntaxChange,
    onSystemFontSizeChange,
    onLayoutModeChange: handleLayoutModeChange,
    onCompletionAcceptKeyChange,
    onMultiCursorModifierChange,
    onNewDocument: handleRequestNew,
    onLibrary: showLibrary,
    onOpenCurrentDocumentFolder: handleRequestOpenCurrentDocumentFolder,
    onOpenDocument: handleRequestOpen,
    onOpenSubWindow: handleRequestOpenSubWindow,
    onOpenPresenter: () => {
      closeDesktopMenu();
      presenter.open();
    },
    onOverwriteSaveDocument: handleRequestOverwriteSave,
    onPortableExport: isDesktopRuntime ? handleRequestPortableExport : undefined,
    onPlantUmlHttpsHostsChange,
    onReloadPlantUml: handleReloadPlantUml,
    onPreviewDisplayModeChange,
    onPreviewUsesAppThemeColorsChange,
    onPreviewVisibilityChange: handlePreviewVisibilityChange,
    onPrintDocument: handleRequestPrint,
    onSaveDocumentAs: handleRequestSaveAs,
    onShowLineNumbersChange,
    onStartupEditModeChange,
    onSubWindowBrowserFadeMsChange: setSubWindowBrowserFadeMs,
    onSubWindowPageTransitionFadeMsChange: setSubWindowPageTransitionFadeMs,
    onWindowsStartupTrayResidentChange,
    previewDisplayMode,
    plantumlHttpsHosts,
    previewUsesAppThemeColors,
    showLineNumbers,
    startupEditMode,
    subWindowBrowserFadeMs,
    subWindowPageTransitionFadeMs,
    windowsStartupTrayResidentEnabled,
  };

  return (
    <MenuExpandedContext.Provider value={layoutMode === "desktop" ? isDesktopMenuVisible : mobileSection === "menu"}>
      {presenter.measurement}
      <main
        className={`editor-shell editor-shell--${layoutMode}`}
        data-resizing={isDesktopResizing ? "true" : "false"}
        style={layoutMode === "desktop" && isPreviewVisible ? desktopLayoutStyle : undefined}
      >
        <DirtyIndicator isDirty={isDirty} />
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_MARKDOWN_FILES}
          className="visually-hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={handleFileSelection}
        />

        {errorMessage !== null ? (
          <aside
            className={`editor-shell__toast editor-shell__toast--${layoutMode}`}
            role="alert"
            onClick={handleErrorClear}
          >
            {t(errorMessage)}
          </aside>
        ) : null}

        {layoutMode === "desktop" ? (
          <ToolbarPreviewContext.Provider value={toolbarPreview}>
            <div className="editor-shell__toolbar" ref={setToolbarHost} inert={isDesktopMenuVisible} />
            <section
              ref={desktopWorkspaceRef}
              inert={isDesktopMenuVisible}
              className={isPreviewVisible ? "workspace-grid" : "workspace-grid workspace-grid--preview-hidden"}
              aria-label={t("メインワークスペース")}
            >
              <div className="workspace-grid__panel workspace-grid__panel--edit">
                <MarkdownInput
                  appThemeId={appThemeId}
                  document={editorDocument}
                  currentDocumentFilePath={currentDocumentFilePath}
                  editFontId={editFontId}
                  syntax={syntax}
                  layoutMode={layoutMode}
                  lineWrappingEnabled={lineWrappingEnabled}
                  tableLineWrappingEnabled={tableLineWrappingEnabled}
                  completionAcceptKey={completionAcceptKey}
                  showMarkdownToolbar={showMarkdownToolbar}
                  multiCursorModifier={multiCursorModifier}
                  showLineNumbers={showLineNumbers}
                  onAssetInsert={handleInsertAsset}
                  onAssetDrop={handleImportDroppedAssets}
                  onAssetPaste={handleImportPastedAssets}
                  onEditorHandleChange={handleEditorHandleChange}
                  onTransaction={handleEditorTransaction}
                  onCursorLineChange={handleEditCursorLineChange}
                  onFocusChange={handleEditFocusChange}
                  requestedLineSelection={editSelectionRequest}
                />
              </div>

              {isPreviewVisible ? (
                <>
                  <div
                    className="workspace-grid__divider"
                    role="separator"
                    aria-label={t("Edit と Preview の幅を調整")}
                    aria-orientation="vertical"
                    aria-valuemin={minimumDesktopSplitRatio}
                    aria-valuemax={maximumDesktopSplitRatio}
                    aria-valuenow={Math.round(desktopSplitRatio)}
                    tabIndex={0}
                    onKeyDown={handleDividerKeyDown}
                    onPointerDown={handleDividerPointerDown}
                    onPointerMove={handleDividerPointerMove}
                    onPointerUp={handleDividerPointerEnd}
                    onPointerCancel={handleDividerPointerEnd}
                    onLostPointerCapture={handleDividerPointerEnd}
                    onDoubleClick={handleDividerDoubleClick}
                  />

                  <div className="workspace-grid__panel workspace-grid__panel--preview">
                    <MarkdownPreview
                      key={editorDocument?.key}
                      activeSourceLine={previewHighlightSourceLine}
                      displayMode={renderedPreviewMode}
                      enableInteractiveViewportNavigation
                      html={previewHtml}
                      maximumZoomScale={MAX_PREVIEW_ZOOM_SCALE}
                      minimumZoomScale={MIN_PREVIEW_ZOOM_SCALE}
                      onOpenExternalLink={handlePreviewExternalLinkOpen}
                      onPreviewContextMenu={handlePreviewContextMenu}
                      onSourceLineDoubleClick={handlePreviewSourceLineDoubleClick}
                      onZoomScaleChange={handlePreviewZoomScaleChange}
                      defaultPageStyle={defaultPreviewPageStyle}
                      defaultTextStyle={defaultPreviewTextStyle}
                      pages={previewPages}
                      sectionHtmls={previewSectionHtmls}
                      previewFitMode={previewFitMode}
                      suppressTextSelectionOnDoubleClick
                      zoomScale={previewZoomScale}
                    />
                  </div>
                </>
              ) : null}
            </section>
            {isDesktopMenuMounted ? (
              <div
                className="editor-shell__overlay"
                data-visible={isDesktopMenuVisible ? "true" : "false"}
                onClick={event => { if (event.target === event.currentTarget) handleShortcutDismissMenu(); }}
              >
                <div className="editor-shell__sidebar" ref={focusSidebar} tabIndex={-1}
                  role="dialog" aria-modal={isDesktopMenuVisible} aria-label={t("メニュー")}>
                  <MenuSection {...menuSectionProps} />
                </div>
              </div>
            ) : null}
          </ToolbarPreviewContext.Provider>
        ) : (
          <>
            <section
              ref={mobileTrackRef}
              className="editor-shell__mobile-track"
              data-dragging={isMobileDragging ? "true" : "false"}
              aria-label={t("モバイルワークスペース")}
              onPointerDown={handleMobileTrackPointerDown}
              onPointerMove={handleMobileTrackPointerMove}
              onPointerUp={handleMobileTrackPointerEnd}
              onPointerCancel={handleMobileTrackPointerEnd}
            >
              <div className="editor-shell__mobile-track-inner" style={mobileTrackInnerStyle}>
                {mobileSectionOrder.map((section) => (
                  <div key={section} className="editor-shell__mobile-slide">
                    {section === "menu" ? (
                      <MenuSection {...menuSectionProps} />
                    ) : section === "edit" ? (
                      <MarkdownInput
                        appThemeId={appThemeId}
                        document={editorDocument}
                        currentDocumentFilePath={currentDocumentFilePath}
                        editFontId={editFontId}
                        syntax={syntax}
                        layoutMode={layoutMode}
                        lineWrappingEnabled={lineWrappingEnabled}
                        tableLineWrappingEnabled={tableLineWrappingEnabled}
                        completionAcceptKey={completionAcceptKey}
                        showMarkdownToolbar={showMarkdownToolbar}
                        multiCursorModifier={multiCursorModifier}
                        showLineNumbers={showLineNumbers}
                        onAssetInsert={handleInsertAsset}
                        onAssetDrop={handleImportDroppedAssets}
                        onAssetPaste={handleImportPastedAssets}
                        onEditorHandleChange={handleEditorHandleChange}
                        onTransaction={handleEditorTransaction}
                        onCursorLineChange={handleEditCursorLineChange}
                        onFocusChange={handleEditFocusChange}
                        requestedLineSelection={editSelectionRequest}
                        showMobileInputHelperBar={mobileSection === "edit"}
                      />
                    ) : (
                      <MarkdownPreview
                        key={editorDocument?.key}
                        activeSourceLine={previewHighlightSourceLine}
                        displayMode={renderedPreviewMode}
                        enableInteractiveViewportNavigation
                        html={previewHtml}
                        maximumZoomScale={MAX_PREVIEW_ZOOM_SCALE}
                        minimumZoomScale={MIN_PREVIEW_ZOOM_SCALE}
                        onOpenExternalLink={handlePreviewExternalLinkOpen}
                        onPreviewContextMenu={handlePreviewContextMenu}
                        onSourceLineDoubleClick={handlePreviewSourceLineDoubleClick}
                        onZoomScaleChange={handlePreviewZoomScaleChange}
                        defaultPageStyle={defaultPreviewPageStyle}
                        defaultTextStyle={defaultPreviewTextStyle}
                        pages={previewPages}
                        sectionHtmls={previewSectionHtmls}
                        previewFitMode={previewFitMode}
                        suppressTextSelectionOnDoubleClick
                        zoomScale={previewZoomScale}
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            <nav className="editor-shell__mobile-nav" style={mobileNavStyle} aria-label={t("セクション移動")}>
              {mobileSectionOrder.map((section) => (
                <button
                  key={section}
                  type="button"
                  className={mobileSection === section ? "is-active" : undefined}
                  onClick={() => requestMobileSection(section)}
                >
                  {getMobileSectionLabel(section)}
                </button>
              ))}
            </nav>
          </>
        )}

        {previewContextMenuState !== null ? (
          <PreviewContextMenu
            ariaLabel={t("本体プレビューのコンテキストメニュー")}
            hasModelCameraTarget={previewContextMenuHasModelCameraTarget}
            hasModelCameraTargets={previewContextMenuHasModelCameraTargets}
            menuRef={previewContextMenuRef}
            onAllModelCamerasReset={handlePreviewAllModelCamerasReset}
            onFit={handlePreviewZoomFit}
            onFullFit={previewDisplayMode === "a4" ? handlePreviewZoomFullFit : undefined}
            onModelCameraReset={handlePreviewModelCameraReset}
            onModelViewpointSave={handlePreviewModelViewpointSaveRequest}
            style={previewContextMenuStyle}
          />
        ) : null}

        {libraryTab && <Suspense fallback={null}>
          <LibraryDialog initialName={documentFileStem} onClose={() => setLibraryTab(null)}
            initialPreviewMode={previewDisplayMode}
            tab={libraryTab} onTabChange={setLibraryTab} onOpen={handleOpenRecentFile} openError={errorMessage}
            memoDirectory={memoSettings?.memoDirectory ?? null}
            savedMemosRevision={memoSettings == null ? undefined : savedMemosRevision}
            confirmDiscard={confirmDiscard} prepare={prepareTemplate} apply={applyTemplate} />
        </Suspense>}
        {exportDialog !== null && !confirmSaveOnExit.isOpen && (
          <PortableExportDialog state={exportDialog} onCancel={cancelExport} onSave={saveExport} />
        )}
        {exportSaved && errorMessage === null && (
          <aside className="editor-shell__toast editor-shell__toast--export" role="status">
            {t("ポータブルHTMLを保存しました。")}</aside>
        )}

        {confirmSaveOnExit.isOpen ? (
          <UnsavedExitDialog
            fileName={normalizedFileName}
            isSaving={confirmSaveOnExit.isSaving}
            onCancel={confirmSaveOnExit.onCancel}
            onDiscard={confirmSaveOnExit.onDiscard}
            onSave={confirmSaveOnExit.onSave}
          />
        ) : null}

        {externalFileConflict !== null ? (
          <ExternalFileConflictDialog
            fileName={normalizedFileName}
            errorMessage={externalFileError}
            isBusy={isExternalFileBusy}
            onCancel={handleExternalFileCancel}
            onDiscard={handleExternalFileDiscard}
            onOverwrite={handleExternalFileOverwrite}
          />
        ) : null}

        <ExternalProposalReviewDialog />

        {externalSession?.stagedFileOperation != null ? (
          <div className="external-operation__overlay">
            <section className="external-operation" role="alertdialog" aria-modal="true" aria-label={t("File操作の確定")}>
              <div>
                <h2>{t("File操作を確定")}</h2>
                <p>
                  {externalSession?.stagedFileOperation.kind === "delete"
                    ? `${externalSession.stagedFileOperation.sourceRelativePath} · ${t("ごみ箱へ移動")}`
                    : `${externalSession?.stagedFileOperation.sourceRelativePath} → ${externalSession?.stagedFileOperation.targetRelativePath ?? ""}`}
                </p>
              </div>
              <div className="external-operation__actions">
                <button type="button" onClick={() => void handleCancelStagedFileOperation()}>{t("取消")}</button>
                <button type="button" onClick={() => void handleCommitStagedFileOperation()}>{t("確定")}</button>
              </div>
            </section>
          </div>
        ) : null}
      </main>
    </MenuExpandedContext.Provider>
  );
}
