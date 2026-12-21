import { t } from "../../i18n";
import { startTransition, useCallback, useEffect, useEffectEvent, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import type { TemplateDocument } from "../../adapters/browser/browserTemplates";
import { createBrowserDraftStore } from "../../adapters/browser/browserDraftStore";
import { createBrowserEditorStateRules } from "../../adapters/browser/browserEditorStateRules";
import { createBrowserMarkdownAssetImporter } from "../../adapters/browser/browserMarkdownAssetImporter";
import { createBrowserMarkdownDocumentGateway } from "../../adapters/browser/browserMarkdownDocumentGateway";
import { createBrowserMarkdownDocumentPrinter } from "../../adapters/browser/browserMarkdownDocumentPrinter";
import { createBrowserMarkdownRenderer, getCodeGrammarRevision, paperDiagramError, subscribeCodePreferences } from "../../adapters/browser/browserMarkdownRenderer";
import { createBrowserRecentFileStore } from "../../adapters/browser/browserRecentFileStore";
import { createEditorDocumentGateway } from "../../adapters/editor/createEditorDocumentGateway";
import { EditorMutationQueue } from "../../adapters/editor/editorMutationQueue";
import { createTauriExternalDocumentSessionGateway } from "../../adapters/tauri/tauriExternalDocumentSessionGateway";
import type { PortableExportSource } from "../../adapters/tauri/portableExport";
import { createTauriMarkdownDocumentPrinter } from "../../adapters/tauri/tauriMarkdownDocumentPrinter";
import { getStartupMemo, isManagedMemoPath } from "../../adapters/tauri/tauriMemoGateway";
import type { EditorDocumentSessionSnapshot } from "../../application/editorSession/editorDocumentPort";
import { EditorPresenterSource, type EditorTransactionListener } from "../../application/editorSession/presenterSource";
import {
  EditorSessionController,
  toEditorSessionErrorMessage,
  type EditorSessionStore,
} from "../../application/editorSession/editorSessionController";
import {
  type ExternalDocumentSession,
  type LoadedMarkdownDocument,
  type MarkdownAssetDataFile,
  type MarkdownDocumentSaveSource,
} from "../../application/editorSession/editorSessionPorts";
import { createEditorSessionReducer } from "../../application/editorSession/editorSessionReducer";
import { type ExternalMarkdownDocument } from "../../domain/externalMarkdownDocument";
import { type StartupEditMode } from "../../domain/editorPreferences";
import type { PresenterSource } from "../../domain/presenter";
import {
  DEFAULT_PAGE_STYLE,
  DEFAULT_PREVIEW_TEXT_STYLE,
  type PreviewDisplayMode,
  type RenderedPreview,
} from "../../domain/preview";
import { type RecentFile } from "../../domain/recentFiles";
import {
  listenForExternalMarkdownFileChange,
  readWatchedMarkdownDocument,
  unwatchMarkdownDocument,
  watchMarkdownDocument,
  type ExternalMarkdownFileChange,
} from "../../adapters/tauri/tauriExternalFileWatch";
import { type MarkdownEditorHandle } from "../components/DesktopMarkdownInput";
import { prepareA4PrintPreview } from "../components/prepareA4PrintPreview";

export type InitialEditorDocumentMode = "stored" | "new-untitled";
export type EditorSearchMode = "find" | "replace";

const EMPTY_PLANTUML_HTTPS_HOSTS: readonly string[] = [];
const MEMO_AUTOSAVE_DELAY_MS = 400;

type UseMarkdownEditorOptions = {
  readonly syntax?: import("../../domain/markdownSyntax").MarkdownSyntax;
  readonly initialExternalSessionId?: string | null;
  readonly initialDocumentMode?: InitialEditorDocumentMode;
  readonly previewColorKey?: string;
  readonly previewDisplayMode?: PreviewDisplayMode;
  readonly plantumlHttpsHosts?: readonly string[];
  readonly activeSourceLine?: number | null;
};

export function useMarkdownEditor(
  startupEditMode: StartupEditMode,
  options: UseMarkdownEditorOptions = {},
) {
  const {
    initialDocumentMode = "stored",
    syntax,
    initialExternalSessionId = null,
    previewColorKey = "",
    previewDisplayMode = "standard",
    plantumlHttpsHosts = EMPTY_PLANTUML_HTTPS_HOSTS,
    activeSourceLine = null,
  } = options;
  const renderRequestIdRef = useRef(0);
  const grammarRevision = useSyncExternalStore(subscribeCodePreferences, getCodeGrammarRevision);
  const plantUmlDocumentKeyRef = useRef<string | null>(null);
  const recentFilesRequestIdRef = useRef(0);
  const shouldSkipInitialEditPersistRef = useRef(false);
  const rulesRef = useRef<ReturnType<typeof createBrowserEditorStateRules> | null>(null);
  const controllerRef = useRef<EditorSessionController | null>(null);
  const externalSessionGatewayRef = useRef(createTauriExternalDocumentSessionGateway());
  const isDesktopRuntime = externalSessionGatewayRef.current.isSupported();
  const externalSessionRef = useRef<ExternalDocumentSession | null>(null);
  const editorDocumentGatewayRef = useRef<ReturnType<typeof createEditorDocumentGateway> | null>(null);
  const mutationQueueRef = useRef<EditorMutationQueue | null>(null);
  const presenterSourceRef = useRef<EditorPresenterSource | null>(null);
  const [presenterEpoch, refreshPresenter] = useReducer((epoch: number) => epoch + 1, 0);
  const activeDocumentSessionRef = useRef<EditorDocumentSessionSnapshot | null>(null);
  const managedMemoSessionIdRef = useRef<string | null>(null);
  const saveTaskRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const editorHandleRef = useRef<MarkdownEditorHandle | null>(null);
  const pendingSearchModeRef = useRef<EditorSearchMode | null>(null);
  const documentBindingRef = useRef<{ key: string; content: string } | null>(null);
  const documentKeySequenceRef = useRef(0);
  const fatalRecoveryRef = useRef<((sessionId: string, error: unknown) => void) | null>(null);
  const fatalRecoverySessionRef = useRef<string | null>(null);
  const savedFileContentRef = useRef<{ readonly path: string; readonly content: string } | null>(null);
  const watchedDiskRef = useRef<{ readonly path: string; readonly version: string } | null>(null);
  const externalFileConflictRef = useRef<ExternalMarkdownFileChange | null>(null);
  const externalFileWatchEpochRef = useRef(0);
  const externalFileWatchLifecycleRef = useRef<Promise<void>>(Promise.resolve());
  const externalFileChangeTaskRef = useRef<Promise<void>>(Promise.resolve());
  const [externalFileConflict, setExternalFileConflict] = useState<ExternalMarkdownFileChange | null>(null);
  const [isExternalFileConflictOpen, setIsExternalFileConflictOpen] = useState(false);
  const [isExternalFileBusy, setIsExternalFileBusy] = useState(false);
  const [externalFileError, setExternalFileError] = useState<string | null>(null);

  if (plantUmlDocumentKeyRef.current === null) {
    plantUmlDocumentKeyRef.current = crypto.randomUUID();
  }
  const plantUmlDocumentKey = plantUmlDocumentKeyRef.current;

  if (rulesRef.current === null) {
    rulesRef.current = createBrowserEditorStateRules();
  }

  if (controllerRef.current === null) {
    controllerRef.current = new EditorSessionController({
      assetImporter: createBrowserMarkdownAssetImporter(),
      clock: {
        now: () => Date.now(),
      },
      draftStore: createBrowserDraftStore(),
      documentGateway: createBrowserMarkdownDocumentGateway(),
      printer: isDesktopRuntime
        ? createTauriMarkdownDocumentPrinter(prepareA4PrintPreview)
        : createBrowserMarkdownDocumentPrinter({ prepareA4Preview: prepareA4PrintPreview }),
      recentFileStore: createBrowserRecentFileStore(),
      renderer: createBrowserMarkdownRenderer(),
      rules: rulesRef.current,
    });
  }

  if (editorDocumentGatewayRef.current === null) {
    editorDocumentGatewayRef.current = createEditorDocumentGateway();
  }

  const controller = controllerRef.current;
  const initialBootstrapRef = useRef<ReturnType<EditorSessionController["createInitialState"]> | null>(null);
  if (initialBootstrapRef.current === null) {
    initialBootstrapRef.current = controller.createInitialState(startupEditMode);
  }
  const initialBootstrap = initialBootstrapRef.current;
  const reducer = useMemo(() => createEditorSessionReducer(rulesRef.current!), []);
  const [isReady, setIsReady] = useState(false);
  const [isManagedMemo, setIsManagedMemo] = useState(false);
  const [savedMemosRevision, refreshSavedMemos] = useReducer((revision: number) => revision + 1, 0);
  const [recentFiles, setRecentFiles] = useState<readonly RecentFile[]>([]);
  const [plantumlRenderEpoch, reloadPlantUml] = useReducer((epoch: number) => epoch + 1, 0);
  const [contentEpoch, markContentChanged] = useReducer((epoch: number) => epoch + 1, 0);
  const [previewEpoch, setPreviewEpoch] = useState(-1);
  const [state, dispatch] = useReducer(reducer, initialBootstrap.initialState);
  const [externalSession, setExternalSession] = useState<ExternalDocumentSession | null>(null);
  const stateRef = useRef(state);
  const store = useMemo<EditorSessionStore>(() => ({
    dispatch,
    getState: () => stateRef.current,
  }), [dispatch]);
  const currentDocumentFilePath = state.filePath;
  const currentDocumentKey = documentBindingRef.current?.key ?? null;
  const [renderedPreview, setRenderedPreview] = useState<RenderedPreview>({
    mode: "standard",
    html: "",
    defaultPageStyle: DEFAULT_PAGE_STYLE,
    defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE,
  });

  if (documentBindingRef.current === null) {
    documentBindingRef.current = {
      key: "editor-document-pending",
      content: initialBootstrap.content,
    };
  }

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const createMutationQueue = useCallback((session: EditorDocumentSessionSnapshot) => {
    if (presenterSourceRef.current?.sessionId !== session.sessionId) {
      presenterSourceRef.current = new EditorPresenterSource(session.sessionId, refreshPresenter);
    }
    const source = presenterSourceRef.current;
    const queue = new EditorMutationQueue(
      editorDocumentGatewayRef.current!,
      session.sessionId,
      session.revision,
      session.documentLengthUtf16,
      {
        onAcknowledged: (ack, batch) => {
          if (mutationQueueRef.current !== queue) {
            return;
          }
          const active = activeDocumentSessionRef.current;
          if (active !== null && active.sessionId === session.sessionId) {
            const isDirty = ack.isDirty || queue.hasPendingTransactions;
            activeDocumentSessionRef.current = {
              ...active,
              revision: ack.revision,
              documentLengthUtf16: ack.documentLengthUtf16,
              isDirty,
            };
            dispatch({ type: "editor/documentDirtyResolved", isDirty });
            source.acknowledge(ack.revision, batch.transactions);
          }
          const current = externalSessionRef.current;
          if (current !== null && current.sessionId === session.sessionId) {
            const updated = {
              ...current,
              revision: ack.revision,
              isDirty: ack.isDirty || queue.hasPendingTransactions,
            };
            externalSessionRef.current = updated;
            setExternalSession(updated);
          }
        },
        onFailed: (error) => {
          if (mutationQueueRef.current === queue) {
            source.publish({ type: "error", message: toEditorSessionErrorMessage(error) });
            fatalRecoveryRef.current?.(session.sessionId, error);
          }
        },
      },
    );
    mutationQueueRef.current = queue;
  }, []);

  const installAuthoritativeSession = useCallback((
    session: EditorDocumentSessionSnapshot,
    external: ExternalDocumentSession | null = null,
    managedMemo = managedMemoSessionIdRef.current === session.sessionId,
  ) => {
    documentKeySequenceRef.current += 1;
    documentBindingRef.current = {
      key: `${session.sessionId}:${documentKeySequenceRef.current}`,
      content: session.content,
    };
    activeDocumentSessionRef.current = session;
    managedMemoSessionIdRef.current = managedMemo ? session.sessionId : null;
    setIsManagedMemo(managedMemo);
    savedFileContentRef.current = session.filePath !== null && !session.isDirty
      ? { path: session.filePath, content: session.content }
      : null;
    createMutationQueue(session);
    const externalValue = external ?? (
      externalSessionGatewayRef.current.isSupported()
        ? toExternalDocumentSession(session)
        : null
    );
    externalSessionRef.current = externalValue;
    setExternalSession(externalValue);
    controller.loadApplicationSession(store, session);
    markContentChanged();
    reloadPlantUml();
  }, [controller, createMutationQueue, store]);

  const applyRemoteSession = useCallback((session: ExternalDocumentSession) => {
    const snapshot = toEditorDocumentSessionSnapshot(session);
    const source = presenterSourceRef.current;
    editorHandleRef.current?.applyRemoteContent(
      session.content,
      source?.active && source.sessionId === session.sessionId
        ? changes => {
          if (changes.length) source.publish({ type: "shift", revision: session.revision, changes });
        }
        : undefined,
    );
    documentBindingRef.current = {
      key: documentBindingRef.current?.key ?? session.sessionId,
      content: session.content,
    };
    activeDocumentSessionRef.current = snapshot;
    if (!snapshot.isDirty && snapshot.filePath !== null) {
      savedFileContentRef.current = { path: snapshot.filePath, content: snapshot.content };
    } else if (savedFileContentRef.current?.path !== snapshot.filePath) {
      savedFileContentRef.current = null;
    }
    createMutationQueue(snapshot);
    externalSessionRef.current = session;
    setExternalSession(session);
    controller.loadApplicationSession(store, session);
    markContentChanged();
    reloadPlantUml();
  }, [controller, createMutationQueue, store]);

  fatalRecoveryRef.current = (sessionId, error) => {
    if (
      activeDocumentSessionRef.current?.sessionId !== sessionId
      || fatalRecoverySessionRef.current === sessionId
    ) {
      return;
    }
    fatalRecoverySessionRef.current = sessionId;
    controller.raiseError(store, toEditorSessionErrorMessage(error));
    void controller.persistDraft(
      stateRef.current,
      () => getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current),
      activeDocumentSessionRef.current?.lineEnding ?? "lf",
      null,
      null,
    )
      .then(() => editorDocumentGatewayRef.current!.getSnapshot(sessionId))
      .then((authoritative) => {
        if (activeDocumentSessionRef.current?.sessionId === sessionId) {
          installAuthoritativeSession(authoritative);
        }
      })
      .catch((recoveryError) => {
        controller.raiseError(store, toEditorSessionErrorMessage(recoveryError));
      })
      .finally(() => {
        if (fatalRecoverySessionRef.current === sessionId) {
          fatalRecoverySessionRef.current = null;
        }
      });
  };

  useEffect(() => {
    const gateway = externalSessionGatewayRef.current;
    if (!isReady || !gateway.isSupported()) {
      return;
    }
    let disposed = false;
    let unlisten: (() => void) | null = null;

    void gateway.listen((event) => {
      const current = externalSessionRef.current;
      if (current === null || current.sessionId !== event.sessionId || current.revision >= event.revision) {
        return;
      }
      void (async () => {
        try {
          await mutationQueueRef.current?.flush();
          const session = await gateway.get(event.sessionId);
          if (!disposed && session.revision > (externalSessionRef.current?.revision ?? 0)) {
            applyRemoteSession(session);
          }
        } catch (error) {
          if (!disposed) {
            controller.raiseError(store, toEditorSessionErrorMessage(error));
          }
        }
      })();
    }).then((dispose) => {
      if (disposed) {
        dispose();
      } else {
        unlisten = dispose;
      }
    }).catch((error) => {
      controller.raiseError(store, toEditorSessionErrorMessage(error));
    });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [applyRemoteSession, controller, isReady, store]);

  const applyRecentFilesRequest = useCallback(async (
    operation: () => Promise<readonly RecentFile[] | null>,
  ) => {
    const requestId = recentFilesRequestIdRef.current + 1;
    recentFilesRequestIdRef.current = requestId;
    const nextRecentFiles = await operation();

    if (nextRecentFiles === null || requestId !== recentFilesRequestIdRef.current) {
      return;
    }

    setRecentFiles(nextRecentFiles);
  }, []);

  const [initialStartupEditMode] = useState(startupEditMode);
  useEffect(() => {
    let isDisposed = false;
    const bootstrapPromise = initialDocumentMode === "new-untitled"
      ? controller.bootstrapNewUntitled(initialStartupEditMode)
      : controller.bootstrap(initialStartupEditMode);
    const memoPromise = isDesktopRuntime && initialDocumentMode === "stored" && initialExternalSessionId === null
      ? getStartupMemo().then(
        (memo) => ({ memo, error: null }),
        (error: unknown) => ({ memo: null, error: toEditorSessionErrorMessage(error) }),
      )
      : Promise.resolve({ memo: null, error: null });

    void Promise.all([bootstrapPromise, memoPromise]).then(async ([bootstrap, { memo, error }]) => {
      if (isDisposed) {
        return;
      }

      shouldSkipInitialEditPersistRef.current = bootstrap.shouldSkipInitialPersist;
      const initialDocument = {
        fileName: memo?.fileName ?? bootstrap.initialState.fileName,
        filePath: memo?.filePath ?? bootstrap.initialState.filePath,
        content: memo === null ? bootstrap.content : "",
        isDirty: memo === null && bootstrap.initialState.isDirty,
      };
      const externalGateway = externalSessionGatewayRef.current;
      if (externalGateway.isSupported()) {
        const external = initialExternalSessionId === null
          ? await externalGateway.register(initialDocument)
          : await externalGateway.attach(initialExternalSessionId);
        if (isDisposed) {
          return;
        }
        installAuthoritativeSession(toEditorDocumentSessionSnapshot(external), external, memo !== null);
      } else {
        const session = initialExternalSessionId === null
          ? await editorDocumentGatewayRef.current!.bootstrap(initialDocument)
          : await editorDocumentGatewayRef.current!.attach(initialExternalSessionId);
        if (isDisposed) {
          return;
        }
        installAuthoritativeSession(session, null, memo !== null);
      }
      if (error !== null) {
        controller.raiseError(store, error);
      }
      setIsReady(true);
    }).catch((error) => {
      if (isDisposed) {
        return;
      }

      controller.raiseError(store, toEditorSessionErrorMessage(error));
      setIsReady(true);
    });

    return () => {
      isDisposed = true;
    };
  }, [controller, initialDocumentMode, initialExternalSessionId, initialStartupEditMode, installAuthoritativeSession, isDesktopRuntime, store]);

  useEffect(() => {
    let isDisposed = false;

    void applyRecentFilesRequest(() => controller.loadRecentFiles())
      .catch((error) => {
        if (isDisposed) {
          return;
        }

        controller.raiseError(store, toEditorSessionErrorMessage(error));
      });

    return () => {
      isDisposed = true;
    };
  }, [applyRecentFilesRequest, controller, store]);

  useEffect(() => {
    if (!isReady || isManagedMemo) {
      return;
    }

    if (shouldSkipInitialEditPersistRef.current) {
      shouldSkipInitialEditPersistRef.current = false;
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        await mutationQueueRef.current?.flush();
        const active = activeDocumentSessionRef.current;
        await controller.persistDraft(
          stateRef.current,
          () => getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current),
          active?.lineEnding ?? "lf",
          active?.sessionId ?? null,
          active?.revision ?? null,
        );
      })().catch((error) => {
        controller.raiseError(store, toEditorSessionErrorMessage(error));
      });
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [contentEpoch, controller, isManagedMemo, isReady, state.fileName, state.filePath, state.lastSavedAt, store]);

  const presenterSource: PresenterSource | null = presenterSourceRef.current;
  const presenting = presenterSourceRef.current?.active ? presenterSourceRef.current : null;
  // Cursor movement only affects diagram priority. It must not starve paper rendering.
  const previewPriorityLine = presenting ? null : activeSourceLine;
  const latestCursorLine = useEffectEvent(() => activeSourceLine);
  useEffect(() => {
    if (!isReady) {
      return;
    }

    const requestId = renderRequestIdRef.current + 1;
    renderRequestIdRef.current = requestId;
    let disposed = false;
    const abortController = new AbortController();
    const applyRenderedPreview = (nextRenderedPreview: RenderedPreview) => {
      if (disposed || renderRequestIdRef.current !== requestId) {
        return;
      }
      startTransition(() => {
        setRenderedPreview(nextRenderedPreview);
        setPreviewEpoch(contentEpoch);
      });
    };

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        await mutationQueueRef.current?.flush();
        if (disposed) {
          throw new DOMException("Preview request aborted", "AbortError");
        }
        const active = activeDocumentSessionRef.current;
        const content = active === null
          ? getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current)
          : null;
        const renderOptions = {
          syntax,
          revision: requestId,
          documentKey: plantUmlDocumentKey,
          documentSessionId: active?.sessionId,
          documentRevision: active?.revision,
          plantumlRenderEpoch,
          plantumlHttpsHosts,
          activeSourceLine: presenting ? latestCursorLine() : previewPriorityLine,
          signal: abortController.signal,
        };
        const editorPreview = controller.renderPreview(content, state.filePath, previewDisplayMode, {
          ...renderOptions,
          onUpdate: applyRenderedPreview,
        });
        if (presenting && active?.sessionId === presenting.sessionId) {
          // Capture the same revision as the render request, before async assets finish.
          const source = getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current);
          // Publish only the completed result. Progressive updates remain editor-only.
          const paper = previewDisplayMode === "a4" ? editorPreview
            : controller.renderPreview(null, state.filePath, "a4", renderOptions);
          const isCurrent = () => !disposed && renderRequestIdRef.current === requestId
            && presenterSourceRef.current === presenting && presenting.active
            && activeDocumentSessionRef.current?.revision === active.revision;
          void paper.then(result => {
            if (!isCurrent() || result.mode !== "a4") return;
            const message = paperDiagramError(result.pages);
            if (message !== null) {
              presenting.publish({ type: "error", message });
              return;
            }
            presenting.publish({ type: "paper", revision: active.revision, content: source, pages: result.pages });
          }).catch(error => {
            if (isCurrent() && !(error instanceof DOMException && error.name === "AbortError")) {
              presenting.publish({ type: "error", message: toEditorSessionErrorMessage(error) });
            }
          });
        }
        return editorPreview;
      })()
        .then((nextRenderedPreview) => {
          applyRenderedPreview(nextRenderedPreview);
        })
        .catch((error) => {
          if (disposed || renderRequestIdRef.current !== requestId) {
            return;
          }
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }

          controller.raiseError(store, toEditorSessionErrorMessage(error));
        });
    }, 150);

    return () => {
      disposed = true;
      window.clearTimeout(timeoutId);
      abortController.abort();
    };
  }, [contentEpoch, controller, currentDocumentFilePath, grammarRevision, isReady, plantUmlDocumentKey, plantumlHttpsHosts, plantumlRenderEpoch, presenterEpoch, presenting, previewPriorityLine, previewColorKey, previewDisplayMode, state.fileName, state.filePath, store, syntax]);

  const executeWithErrorHandling = useCallback(
    async (operation: () => Promise<void>) => {
      try {
        await operation();
      } catch (error) {
        controller.raiseError(store, toEditorSessionErrorMessage(error));
      }
    },
    [controller, store],
  );

  const handleEditorTransaction = useCallback<EditorTransactionListener>((transaction, readLineChanges) => {
    try {
      presenterSourceRef.current?.track(transaction, readLineChanges);
      mutationQueueRef.current?.enqueue(transaction);
      dispatch({ type: "editor/documentMutated" });
      markContentChanged();
    } catch (error) {
      controller.raiseError(store, toEditorSessionErrorMessage(error));
    }
  }, [controller, store]);

  const openEditorSearch = useCallback((mode: EditorSearchMode) => {
    const handle = editorHandleRef.current;
    if (handle === null) {
      pendingSearchModeRef.current = mode;
      return;
    }

    if (mode === "replace") {
      handle.openReplace();
    } else {
      handle.openSearch();
    }
  }, []);

  const handleEditorHandleChange = useCallback((handle: MarkdownEditorHandle | null) => {
    editorHandleRef.current = handle;
    if (handle !== null) {
      markContentChanged();
      const pendingMode = pendingSearchModeRef.current;
      pendingSearchModeRef.current = null;
      if (pendingMode !== null) {
        openEditorSearch(pendingMode);
      }
    }
  }, [openEditorSearch]);

  const installLoadedDocument = useCallback(async (loadedDocument: {
    readonly fileName: string;
    readonly filePath: string | null;
    readonly content: string;
  }, isDirty = false) => {
    const managedMemo = isDesktopRuntime && loadedDocument.filePath !== null
      && await isManagedMemoPath(loadedDocument.filePath);
    const session = await editorDocumentGatewayRef.current!.bootstrap({
      fileName: loadedDocument.fileName,
      filePath: loadedDocument.filePath,
      content: loadedDocument.content,
      isDirty,
    });
    installAuthoritativeSession(session, null, managedMemo);
  }, [installAuthoritativeSession, isDesktopRuntime]);

  const flushEditorMutations = useCallback(async () => {
    await mutationQueueRef.current?.flush();
  }, []);

  const flushEditorSession = useCallback(async () => {
    await flushEditorMutations();
    const active = activeDocumentSessionRef.current;
    await controller.persistDraft(
      stateRef.current,
      () => getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current),
      active?.lineEnding ?? "lf",
      active?.sessionId ?? null,
      active?.revision ?? null,
    );
  }, [controller, flushEditorMutations]);

  const applyActiveSessionSaved = useCallback((
    saved: EditorDocumentSessionSnapshot,
    preserveCachedContent = false,
  ) => {
    const isDirty = saved.isDirty || (mutationQueueRef.current?.hasPendingTransactions ?? false);
    activeDocumentSessionRef.current = { ...saved, isDirty };
    if (!preserveCachedContent) {
      documentBindingRef.current = {
        key: documentBindingRef.current?.key ?? saved.sessionId,
        content: saved.content,
      };
    }
    const currentExternal = externalSessionRef.current;
    const updatedExternal = currentExternal === null
      ? externalSessionGatewayRef.current.isSupported()
        ? toExternalDocumentSession({ ...saved, isDirty })
        : null
      : {
        ...currentExternal,
        revision: saved.revision,
        lineEnding: saved.lineEnding,
        fileName: saved.fileName,
        filePath: saved.filePath,
        content: preserveCachedContent ? currentExternal.content : saved.content,
        isDirty,
      };
    externalSessionRef.current = updatedExternal;
    setExternalSession(updatedExternal);
    dispatch({ type: "editor/documentDirtyResolved", isDirty });
  }, []);

  const markActiveSessionSaved = useCallback(async (
    source: MarkdownDocumentSaveSource,
    fileName: string,
    filePath: string | null,
  ) => {
    const active = activeDocumentSessionRef.current;
    if (active === null || active.sessionId !== source.sessionId) {
      throw new Error(t("保存対象のEditor Sessionがありません。"));
    }
    if (active.revision !== source.revision || mutationQueueRef.current?.hasPendingTransactions) {
      applyActiveSessionSaved({ ...active, fileName, filePath, isDirty: true }, true);
      return;
    }
    const saved = await editorDocumentGatewayRef.current!.markSaved(
      active.sessionId,
      fileName,
      filePath,
    );
    const current = activeDocumentSessionRef.current;
    if (current === null || current.sessionId !== source.sessionId) {
      throw new Error(t("保存対象のEditor Sessionが切り替わりました。"));
    }
    if (current.revision !== source.revision || mutationQueueRef.current?.hasPendingTransactions) {
      applyActiveSessionSaved({ ...current, fileName, filePath, isDirty: true }, true);
      return;
    }
    applyActiveSessionSaved(saved);
  }, [applyActiveSessionSaved]);

  const applyRustSessionSave = useCallback((
    source: MarkdownDocumentSaveSource,
    fileName: string,
    filePath: string | null,
    diskVersion?: string,
  ) => {
    const active = activeDocumentSessionRef.current;
    if (active === null || active.sessionId !== source.sessionId) {
      throw new Error(t("保存対象のEditor Sessionが切り替わりました。"));
    }
    const isDirty = active.revision !== source.revision
      ? active.isDirty || (mutationQueueRef.current?.hasPendingTransactions ?? false)
      : mutationQueueRef.current?.hasPendingTransactions ?? false;
    applyActiveSessionSaved(
      {
        ...active,
        fileName,
        filePath,
        isDirty,
      },
      true,
    );
    if (filePath !== null) {
      savedFileContentRef.current = { path: filePath, content: source.readCanonicalContent() };
      if (diskVersion !== undefined) {
        watchedDiskRef.current = { path: filePath, version: diskVersion };
      }
    }
  }, [applyActiveSessionSaved]);

  const applyExternalFileChange = useCallback(async (
    change: ExternalMarkdownFileChange,
    discardLocal = false,
  ) => {
    const initial = activeDocumentSessionRef.current;
    if (initial === null || initial.filePath !== change.path) {
      return;
    }

    const editorHandle = editorHandleRef.current;
    editorHandle?.setExternalReloadLocked(true);
    try {
      await mutationQueueRef.current?.flush();
      const active = activeDocumentSessionRef.current;
      if (active === null || active.sessionId !== initial.sessionId || active.filePath !== change.path) {
        return;
      }

      if (!discardLocal && (active.isDirty || mutationQueueRef.current?.hasPendingTransactions)) {
        externalFileConflictRef.current = change;
        setExternalFileConflict(change);
        setExternalFileError(null);
        setIsExternalFileConflictOpen(true);
        return;
      }

      const session = await externalSessionGatewayRef.current.sync({
        sessionId: active.sessionId,
        expectedRevision: active.revision,
        fileName: active.fileName,
        filePath: change.path,
        content: change.content,
        isDirty: false,
      });
      if (activeDocumentSessionRef.current?.sessionId !== active.sessionId
        || activeDocumentSessionRef.current.filePath !== change.path) {
        return;
      }
      if (session.revision >= activeDocumentSessionRef.current.revision) {
        applyRemoteSession(session);
      }
      watchedDiskRef.current = { path: change.path, version: change.version };
      externalFileConflictRef.current = null;
      setExternalFileConflict(null);
      setIsExternalFileConflictOpen(false);
      setExternalFileError(null);
    } finally {
      editorHandle?.setExternalReloadLocked(false);
    }
  }, [applyRemoteSession]);

  const queueExternalFileChange = useCallback((change: ExternalMarkdownFileChange) => {
    const task = externalFileChangeTaskRef.current.then(() => applyExternalFileChange(change));
    externalFileChangeTaskRef.current = task.catch((error) => {
      controller.raiseError(store, toEditorSessionErrorMessage(error));
    });
    return task;
  }, [applyExternalFileChange, controller, store]);

  useEffect(() => {
    if (!isReady || currentDocumentFilePath === null || !isDesktopRuntime) {
      return;
    }

    const path = currentDocumentFilePath;
    const epoch = externalFileWatchEpochRef.current + 1;
    externalFileWatchEpochRef.current = epoch;
    let disposed = false;
    let generation: number | null = null;
    let unlisten: (() => void) | null = null;

    externalFileWatchLifecycleRef.current = externalFileWatchLifecycleRef.current.then(async () => {
      if (disposed) {
        return;
      }
      watchedDiskRef.current = null;
      externalFileConflictRef.current = null;
      setExternalFileConflict(null);
      setIsExternalFileConflictOpen(false);
      unlisten = await listenForExternalMarkdownFileChange((change) => {
        if (!disposed && externalFileWatchEpochRef.current === epoch && change.path === path) {
          void queueExternalFileChange(change);
        }
      });
      if (disposed) {
        return;
      }
      const knownContent = savedFileContentRef.current?.path === path
        ? savedFileContentRef.current.content
        : null;
      const observed = await watchMarkdownDocument(path, knownContent);
      generation = observed.generation;
      if (disposed || externalFileWatchEpochRef.current !== epoch) {
        return;
      }
      watchedDiskRef.current = { path, version: observed.version };
      if (observed.changed) {
        await queueExternalFileChange(observed);
      }
    }).catch((error) => {
      if (!disposed) {
        controller.raiseError(store, toEditorSessionErrorMessage(error));
      }
    });

    return () => {
      disposed = true;
      externalFileWatchLifecycleRef.current = externalFileWatchLifecycleRef.current.then(async () => {
        unlisten?.();
        if (generation !== null) {
          await unwatchMarkdownDocument(path, generation);
        }
      }).catch((error) => {
        controller.raiseError(store, toEditorSessionErrorMessage(error));
      });
    };
  }, [controller, currentDocumentFilePath, currentDocumentKey, isDesktopRuntime, isReady, queueExternalFileChange, store]);

  const handleOpenCurrentDocumentFolder = useCallback(async () => {
    await executeWithErrorHandling(async () => {
      await flushEditorSession();
      await controller.openCurrentDocumentFolder(store);
    });
  }, [controller, executeWithErrorHandling, flushEditorSession, store]);

  const performCurrentDocumentSave = useCallback(async (
    overwriteExpectedVersion?: string,
    onlyDirtyMemo = false,
  ) => {
    try {
      await externalFileChangeTaskRef.current;
      await flushEditorSession();
      const active = activeDocumentSessionRef.current;
      if (active === null) {
        throw new Error(t("保存対象のEditor Sessionがありません。"));
      }
      const isMemo = managedMemoSessionIdRef.current === active.sessionId;
      if (onlyDirtyMemo && (!isMemo || !active.isDirty)) {
        return true;
      }
      let expectedDiskVersion: string | undefined;
      if (isDesktopRuntime && active.filePath !== null) {
        await externalFileWatchLifecycleRef.current;
        if (externalFileConflictRef.current?.path === active.filePath && overwriteExpectedVersion === undefined) {
          setIsExternalFileConflictOpen(true);
          return false;
        }
        let watched = watchedDiskRef.current;
        if (watched?.path !== active.filePath) {
          const latest = await readWatchedMarkdownDocument(active.filePath);
          const saved = savedFileContentRef.current;
          if (saved?.path === active.filePath
            && canonicalizeLineEndings(latest.content) !== canonicalizeLineEndings(saved.content)) {
            await queueExternalFileChange(latest);
            return false;
          }
          watched = { path: active.filePath, version: latest.version };
          watchedDiskRef.current = watched;
        }
        expectedDiskVersion = watched.version;
      }

      await flushEditorMutations();
      const snapshot = activeDocumentSessionRef.current;
      if (snapshot === null || snapshot.sessionId !== active.sessionId || snapshot.filePath !== active.filePath) {
        return false;
      }
      const content = getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current);
      const source: MarkdownDocumentSaveSource = {
        sessionId: snapshot.sessionId,
        revision: snapshot.revision,
        lineEnding: snapshot.lineEnding,
        readCanonicalContent: () => content,
        isManagedMemo: isMemo,
        expectedDiskVersion,
        overwriteExpectedVersion,
      };
      const result = await controller.overwriteSaveDocument(store, source);
      if (result !== null) {
        if (result.sessionRevision === null) {
          await markActiveSessionSaved(source, result.fileName, result.filePath);
        } else {
          applyRustSessionSave(source, result.fileName, result.filePath, result.diskVersion);
        }
        externalFileConflictRef.current = null;
        setExternalFileConflict(null);
        setIsExternalFileConflictOpen(false);
        setExternalFileError(null);
        if (isMemo) {
          refreshSavedMemos();
          if (result.filePath !== snapshot.filePath) {
            void applyRecentFilesRequest(() => controller.loadRecentFiles()).catch((error) => {
              controller.raiseError(store, toEditorSessionErrorMessage(error));
            });
          }
        }
      }
      return result !== null;
    } catch (error) {
      const path = activeDocumentSessionRef.current?.filePath;
      if (isExternalDocumentChangedError(error) && path !== null && path !== undefined) {
        try {
          const latest = await readWatchedMarkdownDocument(path);
          await queueExternalFileChange(latest);
        } catch (refreshError) {
          controller.raiseError(store, toEditorSessionErrorMessage(refreshError));
        }
      } else {
        controller.raiseError(store, toEditorSessionErrorMessage(error));
      }
      return false;
    }
  }, [applyRecentFilesRequest, applyRustSessionSave, controller, flushEditorMutations, flushEditorSession, isDesktopRuntime, markActiveSessionSaved, queueExternalFileChange, store]);

  const saveCurrentDocument = useCallback((
    overwriteExpectedVersion?: string,
    onlyDirtyMemo = false,
  ) => {
    const sessionId = activeDocumentSessionRef.current?.sessionId;
    const task = saveTaskRef.current.then(() => (
      activeDocumentSessionRef.current?.sessionId === sessionId
        ? performCurrentDocumentSave(overwriteExpectedVersion, onlyDirtyMemo)
        : onlyDirtyMemo
    ));
    saveTaskRef.current = task;
    return task;
  }, [performCurrentDocumentSave]);

  const flushBeforeDocumentChange = useCallback(async () => {
    const memoSessionId = managedMemoSessionIdRef.current;
    if (memoSessionId === null) {
      await flushEditorSession();
      return true;
    }

    do {
      if (!await saveCurrentDocument(undefined, true)) {
        return false;
      }
    } while (
      activeDocumentSessionRef.current?.sessionId === memoSessionId
      && (activeDocumentSessionRef.current.isDirty || mutationQueueRef.current?.hasPendingTransactions)
    );
    return true;
  }, [flushEditorSession, saveCurrentDocument]);

  const openDocument = useCallback(async (
    load: () => Promise<LoadedMarkdownDocument | null>,
  ) => {
    let opened = false;
    await executeWithErrorHandling(async () => {
      if (!await flushBeforeDocumentChange()) {
        return;
      }
      const loadedDocument = await load();
      if (loadedDocument === null) {
        return;
      }
      await installLoadedDocument(loadedDocument);
      opened = true;
      if (loadedDocument.filePath !== null) {
        await applyRecentFilesRequest(() => (
          controller.recordRecentFile(loadedDocument.fileName, loadedDocument.filePath)
        ));
      }
    });
    return opened;
  }, [applyRecentFilesRequest, controller, executeWithErrorHandling, flushBeforeDocumentChange, installLoadedDocument]);

  const handleOpenDocumentFromPicker = useCallback(
    () => openDocument(() => controller.openDocumentFromPicker(store)),
    [controller, openDocument, store],
  );

  const handlePickedFile = useCallback(
    (file: File | null) => file === null ? Promise.resolve() : openDocument(() => controller.openDocumentFromFile(store, file)),
    [controller, openDocument, store],
  );

  const handleOpenRecentFile = useCallback(
    (recentFile: RecentFile) => openDocument(() => controller.openDocumentFromRecentFile(store, recentFile)),
    [controller, openDocument, store],
  );

  useEffect(() => {
    if (!isReady || !isManagedMemo) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      void saveCurrentDocument(undefined, true);
    }, MEMO_AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [contentEpoch, isManagedMemo, isReady, saveCurrentDocument]);

  const handleOverwriteSaveDocument = useCallback(() => saveCurrentDocument(), [saveCurrentDocument]);

  const handleExternalFileDiscard = useCallback(async () => {
    const conflict = externalFileConflictRef.current;
    if (conflict === null) {
      return;
    }
    setIsExternalFileBusy(true);
    setExternalFileError(null);
    try {
      const task = externalFileChangeTaskRef.current.then(async () => {
        const latest = await readWatchedMarkdownDocument(conflict.path);
        await applyExternalFileChange(latest, true);
      });
      externalFileChangeTaskRef.current = task.catch(() => {});
      await task;
    } catch (error) {
      setExternalFileError(toEditorSessionErrorMessage(error));
    } finally {
      setIsExternalFileBusy(false);
    }
  }, [applyExternalFileChange]);

  const handleExternalFileOverwrite = useCallback(async () => {
    const conflict = externalFileConflictRef.current;
    if (conflict === null) {
      return;
    }
    setIsExternalFileBusy(true);
    setExternalFileError(null);
    try {
      const saved = await saveCurrentDocument(conflict.version);
      if (!saved && externalFileConflictRef.current?.version === conflict.version) {
        setExternalFileError(t("上書きできませんでした。ファイルの状態を確認してください。"));
      }
    } finally {
      setIsExternalFileBusy(false);
    }
  }, [saveCurrentDocument]);

  const handleExternalFileCancel = useCallback(() => {
    setIsExternalFileConflictOpen(false);
  }, []);

  const endManagedMemo = useCallback(() => {
    managedMemoSessionIdRef.current = null;
    setIsManagedMemo(false);
  }, []);

  const handleSaveDocumentAs = useCallback(async () => {
    let didSave = false;

    await executeWithErrorHandling(async () => {
      if (!await flushBeforeDocumentChange()) {
        return;
      }
      const active = activeDocumentSessionRef.current;
      if (active === null) {
        throw new Error(t("保存対象のEditor Sessionがありません。"));
      }
      const content = getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current);
      const source: MarkdownDocumentSaveSource = {
        sessionId: active.sessionId,
        revision: active.revision,
        lineEnding: active.lineEnding,
        readCanonicalContent: () => content,
      };
      const result = await controller.saveDocumentAs(store, source);
      didSave = result !== null;
      if (result !== null) {
        endManagedMemo();
        if (result.sessionRevision === null) {
          await markActiveSessionSaved(source, result.fileName, result.filePath);
        } else {
          applyRustSessionSave(source, result.fileName, result.filePath, result.diskVersion);
        }
      }
    });

    return didSave;
  }, [applyRustSessionSave, controller, endManagedMemo, executeWithErrorHandling, flushBeforeDocumentChange, markActiveSessionSaved, store]);

  const handleLoadExternalDocument = useCallback((document: ExternalMarkdownDocument) => {
    void executeWithErrorHandling(async () => {
      if (!await flushBeforeDocumentChange()) {
        return;
      }
      const loadedDocument = controller.loadExternalDocument(store, document);
      await installLoadedDocument(loadedDocument);
      await applyRecentFilesRequest(() => (
        controller.recordRecentFile(loadedDocument.fileName, loadedDocument.filePath)
      ));
    });
  }, [applyRecentFilesRequest, controller, executeWithErrorHandling, flushBeforeDocumentChange, installLoadedDocument, store]);

  const handleTakePendingExternalDocuments = useCallback(async () => {
    try {
      return await controller.takePendingExternalDocuments();
    } catch (error) {
      controller.raiseError(store, toEditorSessionErrorMessage(error));
      return [];
    }
  }, [controller, store]);

  const handleClearPendingExternalDocuments = useCallback(async () => {
    await executeWithErrorHandling(async () => {
      await controller.clearPendingExternalDocuments();
    });
  }, [controller, executeWithErrorHandling]);

  const subscribeToExternalDocumentRequests = useCallback((callback: () => void) => {
    return controller.subscribeToExternalDocumentRequests(callback);
  }, [controller]);

  const handlePrintDocument = useCallback(async (
    previewDisplayMode: PreviewDisplayMode,
  ) => {
    await executeWithErrorHandling(async () => {
      await flushEditorSession();
      await controller.printDocument(
        store,
        activeDocumentSessionRef.current === null
          ? getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current)
          : null,
        previewDisplayMode,
        plantumlHttpsHosts,
        plantUmlDocumentKey,
        plantumlRenderEpoch,
        activeDocumentSessionRef.current?.sessionId,
        activeDocumentSessionRef.current?.revision,
        syntax,
      );
    });
  }, [controller, executeWithErrorHandling, flushEditorSession, plantUmlDocumentKey, plantumlHttpsHosts, plantumlRenderEpoch, store, syntax]);

  // A memo save can rename the file. Read the acknowledged path inside the
  // same queue, before React has necessarily rendered the save result.
  const importAssets = useCallback((run: (filePath: string | null) => Promise<string | null>) => {
    const binding = documentBindingRef.current;
    const task = saveTaskRef.current.then(async () => {
      if (documentBindingRef.current !== binding) return null;
      try {
        const markdown = await run(activeDocumentSessionRef.current?.filePath ?? null);
        return documentBindingRef.current === binding ? markdown : null;
      } catch (error) {
        if (documentBindingRef.current === binding) {
          controller.raiseError(store, toEditorSessionErrorMessage(error));
        }
        return null;
      }
    });
    saveTaskRef.current = task.then(() => true);
    return task;
  }, [controller, store]);

  const handleInsertAsset = useCallback(async (selectedFile: string, valid: () => boolean) => {
    if (!activeDocumentSessionRef.current?.filePath && !await saveCurrentDocument()) return null;
    if (!valid()) return null;
    return importAssets(path => valid() ? controller.importSelectedAsset(path, selectedFile) : Promise.resolve(null));
  }, [controller, importAssets, saveCurrentDocument]);

  const handleImportDroppedAssets = useCallback((paths: readonly string[]) =>
    importAssets((path) => controller.importDroppedAssets(path, paths)), [controller, importAssets]);

  const handleImportPastedAssets = useCallback((files: readonly MarkdownAssetDataFile[]) =>
    importAssets((path) => controller.importPastedAssets(path, files)), [controller, importAssets]);

  const handleResetDocument = useCallback((discardMemo = false) => {
    void executeWithErrorHandling(async () => {
      if (discardMemo) {
        endManagedMemo();
        await flushEditorSession();
      } else if (!await flushBeforeDocumentChange()) {
        return;
      }
      controller.resetDocument(store);
      const reset = controller.createInitialState("start-page");
      await installLoadedDocument({ ...reset.initialState, content: reset.content });
    });
  }, [controller, endManagedMemo, executeWithErrorHandling, flushBeforeDocumentChange, flushEditorSession, installLoadedDocument, store]);

  const handleReloadPlantUml = useCallback(() => {
    reloadPlantUml();
  }, []);

  const handleCommitStagedFileOperation = useCallback(async () => {
    const session = externalSessionRef.current;
    if (session === null) {
      return;
    }
    try {
      await flushEditorSession();
      applyRemoteSession(await externalSessionGatewayRef.current.commitStagedOperation(session.sessionId));
    } catch (error) {
      controller.raiseError(store, toEditorSessionErrorMessage(error));
    }
  }, [applyRemoteSession, controller, flushEditorSession, store]);

  const handleCancelStagedFileOperation = useCallback(async () => {
    const session = externalSessionRef.current;
    if (session === null) {
      return;
    }
    try {
      await flushEditorSession();
      applyRemoteSession(await externalSessionGatewayRef.current.cancelStagedOperation(session.sessionId));
    } catch (error) {
      controller.raiseError(store, toEditorSessionErrorMessage(error));
    }
  }, [applyRemoteSession, controller, flushEditorSession, store]);

  const handleErrorRaise = useCallback((message: string) => {
    controller.raiseError(store, message);
  }, [controller, store]);

  const handleErrorClear = useCallback(() => {
    controller.clearError(store);
  }, [controller, store]);

  const getContentSnapshot = useCallback(() => (
    getCurrentEditorContent(editorHandleRef.current, documentBindingRef.current)
  ), []);

  const getPortableExportSource = useCallback(async (title: string): Promise<PortableExportSource> => {
    const sessionId = activeDocumentSessionRef.current?.sessionId;
    await flushEditorSession();
    const active = activeDocumentSessionRef.current;
    if (sessionId !== active?.sessionId) {
      throw new Error(t("編集中の文書が切り替わりました。もう一度書き出してください。"));
    }
    const source = { title, plantumlHttpsHosts, syntax };
    return active === null
      ? { ...source, filePath: stateRef.current.filePath, content: getContentSnapshot() }
      : { ...source, filePath: active.filePath, sessionId: active.sessionId, revision: active.revision };
  }, [flushEditorSession, getContentSnapshot, plantumlHttpsHosts, syntax]);


  // Bind a template action to the same session and revision as the selection.
  const prepareTemplate = useCallback(async (kind: "capture" | "insert" | "new", assets: boolean) => {
    const key = documentBindingRef.current?.key;
    if (kind === "new") {
      if (!await flushBeforeDocumentChange()) return null;
    } else {
      if (kind === "insert" && assets && isDesktopRuntime && !activeDocumentSessionRef.current?.filePath
          && !await saveCurrentDocument()) return null;
      await flushEditorMutations();
    }
    const active = activeDocumentSessionRef.current;
    if (!active || documentBindingRef.current?.key !== key) return null;
    return { sessionId: active.sessionId, revision: active.revision, content: kind === "capture" ? getContentSnapshot() : "" };
  }, [flushBeforeDocumentChange, flushEditorMutations, getContentSnapshot, isDesktopRuntime, saveCurrentDocument]);

  const applyTemplate = useCallback(async (
    source: { sessionId: string; revision: number }, insert: boolean,
    doc: TemplateDocument,
  ) => {
    const active = activeDocumentSessionRef.current;
    if (active?.sessionId !== source.sessionId || active.revision !== source.revision || mutationQueueRef.current?.hasPendingTransactions) {
      throw new Error(t("編集中の文書が切り替わりました。もう一度書き出してください。"));
    }
    if (insert) {
      // Templates are plain Markdown. A duplicated or imported design must
      // keep the same standalone paper scope even without its catalogue ID.
      const paperScope = doc.content.startsWith("<!-- kmark { page(");
      if (!editorHandleRef.current?.insertHelpExample(doc.content, paperScope)) {
        throw new Error(t("テンプレートを挿入できません。"));
      }
      return;
    }
    const { content, filePath, fileName, handle } = doc;
    await installLoadedDocument({ content, fileName, filePath }, filePath === null && !handle);
    if (handle) controller.bindCreatedFile(handle);
    if (filePath) await applyRecentFilesRequest(() => controller.recordRecentFile(fileName, filePath));
  }, [applyRecentFilesRequest, controller, installLoadedDocument]);

  const insertHelpExample = useCallback((key: string, text: string) => {
    if (key !== documentBindingRef.current?.key) return false;
    return editorHandleRef.current?.insertHelpExample(text) ?? false;
  }, []);

  // Preview line numbers belong only to the revision that produced them.
  const applyPreviewEdit = useCallback((
    edit: (source: string) => readonly { from: number; to: number; insert: string }[] | null,
  ): boolean => {
    const editor = editorHandleRef.current;
    if (editor === null || previewEpoch !== contentEpoch || mutationQueueRef.current?.hasPendingTransactions) {
      return false;
    }
    const changes = edit(editor.getSnapshot());
    if (changes === null) return false;
    if (changes.length > 0) editor.applyFormatChanges(changes);
    return true;
  }, [contentEpoch, previewEpoch]);

  const confirmDiscard = useCallback(() => {
    if (!state.isDirty || managedMemoSessionIdRef.current !== null) {
      return true;
    }

    return window.confirm(t("未保存の変更を破棄しますか？"));
  }, [state.isDirty]);

  return {
    canOpenDocumentWithNativePicker: controller.supportsNativeOpenPicker(),
    isDesktopRuntime,
    document: documentBindingRef.current,
    currentDocumentFilePath,
    errorMessage: state.errorMessage,
    externalFileConflict: isExternalFileConflictOpen ? externalFileConflict : null,
    externalFileError,
    externalSession,
    fileName: state.fileName,
    flushBeforeDocumentChange,
    flushEditorSession,
    isDirty: state.isDirty,
    isManagedMemo,
    isExternalFileBusy,
    isReady,
    recentFiles,
    savedMemosRevision,
    presenterSource,
    previewHtml: renderedPreview.mode === "standard" ? renderedPreview.html : "",
    previewSectionHtmls: renderedPreview.mode === "standard" ? renderedPreview.sectionHtmls : undefined,
    previewPages: renderedPreview.mode === "a4" ? renderedPreview.pages : [],
    renderedPreviewMode: renderedPreview.mode,
    defaultPreviewPageStyle: renderedPreview.defaultPageStyle,
    defaultPreviewTextStyle: renderedPreview.defaultTextStyle,
    confirmDiscard,
    endManagedMemo,
    handleClearPendingExternalDocuments,
    getContentSnapshot,
    applyTemplate,
    prepareTemplate,
    getPortableExportSource,
    openEditorSearch,
    applyPreviewEdit,
    insertHelpExample,
    handleEditorHandleChange,
    handleEditorTransaction,
    handleCancelStagedFileOperation,
    handleCommitStagedFileOperation,
    handleErrorClear,
    handleErrorRaise,
    handleExternalFileCancel,
    handleExternalFileDiscard,
    handleExternalFileOverwrite,
    handleInsertAsset,
    handleImportDroppedAssets,
    handleImportPastedAssets,
    handleLoadExternalDocument,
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
  };
}

function getCurrentEditorContent(
  handle: MarkdownEditorHandle | null,
  binding: { readonly content: string } | null,
): string {
  return handle?.getSnapshot() ?? binding?.content ?? "";
}

function canonicalizeLineEndings(content: string): string {
  return content.replace(/\r\n?|\n/gu, "\n");
}

function isExternalDocumentChangedError(error: unknown): boolean {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === "external_document_changed";
}

function toEditorDocumentSessionSnapshot(
  session: ExternalDocumentSession,
): EditorDocumentSessionSnapshot {
  return {
    sessionId: session.sessionId,
    revision: session.revision,
    lineEnding: session.lineEnding,
    content: session.content,
    documentLengthUtf16: session.content.length,
    fileName: session.fileName,
    filePath: session.filePath,
    isDirty: session.isDirty,
  };
}

function toExternalDocumentSession(
  session: EditorDocumentSessionSnapshot,
): ExternalDocumentSession {
  return {
    instanceId: "local-web",
    sessionId: session.sessionId,
    revision: session.revision,
    lineEnding: session.lineEnding,
    fileName: session.fileName,
    filePath: session.filePath,
    content: session.content,
    isDirty: session.isDirty,
    pendingProposalId: null,
    stagedFileOperation: null,
  };
}
