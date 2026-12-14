import { DEFAULT_FILE_NAME, type EditorState } from "../../domain/editor";
import { type ExternalMarkdownDocument } from "../../domain/externalMarkdownDocument";
import { type StartupEditMode } from "../../domain/editorPreferences";
import { type PreviewDisplayMode, type RenderedPreview } from "../../domain/preview";
import { type RecentFile } from "../../domain/recentFiles";
import { type EditorSessionAction } from "./editorSessionAction";
import {
  type Clock,
  type DraftStore,
  type EditorStateRules,
  type LoadedMarkdownDocument,
  type MarkdownAssetDataFile,
  type MarkdownAssetImporter,
  type MarkdownDocumentGateway,
  type MarkdownDocumentSaveSource,
  type MarkdownDocumentPrinter,
  type MarkdownRenderer,
  type PreviewRenderOptions,
  type RecentFileStore,
  type SavedMarkdownDocument,
} from "./editorSessionPorts";

export type EditorSessionStore = {
  dispatch(action: EditorSessionAction): void;
  getState(): EditorState;
};

export type EditorSessionBootstrap = {
  readonly initialState: EditorState;
  readonly content: string;
  readonly shouldSkipInitialPersist: boolean;
};

export type ApplicationDocumentSession = {
  readonly content: string;
  readonly fileName: string;
  readonly filePath: string | null;
  readonly isDirty: boolean;
};

type EditorSessionControllerDependencies = {
  readonly assetImporter: MarkdownAssetImporter;
  readonly clock: Clock;
  readonly draftStore: DraftStore;
  readonly documentGateway: MarkdownDocumentGateway;
  readonly printer: MarkdownDocumentPrinter;
  readonly recentFileStore: RecentFileStore;
  readonly renderer: MarkdownRenderer;
  readonly rules: EditorStateRules;
};

export function toEditorSessionErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }

  return "処理に失敗しました。もう一度試してください。";
}

export class EditorSessionController {
  readonly #assetImporter: MarkdownAssetImporter;
  readonly #clock: Clock;
  readonly #draftStore: DraftStore;
  readonly #documentGateway: MarkdownDocumentGateway;
  readonly #printer: MarkdownDocumentPrinter;
  readonly #recentFileStore: RecentFileStore;
  readonly #renderer: MarkdownRenderer;
  readonly #rules: EditorStateRules;

  constructor(dependencies: EditorSessionControllerDependencies) {
    this.#assetImporter = dependencies.assetImporter;
    this.#clock = dependencies.clock;
    this.#draftStore = dependencies.draftStore;
    this.#documentGateway = dependencies.documentGateway;
    this.#printer = dependencies.printer;
    this.#recentFileStore = dependencies.recentFileStore;
    this.#renderer = dependencies.renderer;
    this.#rules = dependencies.rules;
  }

  createInitialState(startupEditMode: StartupEditMode): EditorSessionBootstrap {
    this.#documentGateway.restoreDocumentReference(null);
    const startupState = this.#rules.createStartupState(startupEditMode, null);
    return {
      initialState: withoutContent(startupState),
      content: startupState.content,
      shouldSkipInitialPersist: false,
    };
  }

  async bootstrap(startupEditMode: StartupEditMode): Promise<EditorSessionBootstrap> {
    const storedEdit = await this.#draftStore.load();
    const startupState = this.#rules.createStartupState(startupEditMode, null);
    this.#documentGateway.restoreDocumentReference(null);

    return {
      initialState: withoutContent(startupState),
      content: startupState.content,
      shouldSkipInitialPersist: storedEdit !== null,
    };
  }

  async bootstrapNewUntitled(startupEditMode: StartupEditMode): Promise<EditorSessionBootstrap> {
    const storedEdit = await this.#draftStore.load();
    const startupState = this.#rules.createStartupState(startupEditMode, null);

    this.#documentGateway.restoreDocumentReference(null);

    return {
      initialState: {
        ...withoutContent(startupState),
        fileName: DEFAULT_FILE_NAME,
        filePath: null,
        lastSavedAt: null,
      },
      content: startupState.content,
      shouldSkipInitialPersist: storedEdit !== null,
    };
  }

  reduceState(state: EditorState, action: EditorSessionAction): EditorState {
    return this.#rules.reduce(state, action);
  }

  supportsNativeOpenPicker(): boolean {
    return this.#documentGateway.supportsNativeOpenPicker();
  }

  async persistDraft(
    state: EditorState,
    getContent: () => string,
    lineEnding: "lf" | "crlf",
    sessionId: string | null = null,
    sessionRevision: number | null = null,
  ): Promise<void> {
    if (sessionId !== null && this.#draftStore.flushSession !== undefined) {
      if (sessionRevision === null) {
        throw new Error("Editor Session revisionがありません。");
      }
      await this.#draftStore.flushSession(sessionId, sessionRevision, state.lastSavedAt);
      return;
    }
    await this.#draftStore.persist({
      fileName: state.fileName,
      content: getContent(),
      filePath: state.filePath,
      savedAt: state.lastSavedAt,
      lineEnding,
    });
  }

  async loadRecentFiles(): Promise<readonly RecentFile[]> {
    return this.#recentFileStore.load();
  }

  async recordRecentFile(
    fileName: string,
    filePath: string | null,
  ): Promise<readonly RecentFile[] | null> {
    if (filePath === null) {
      return null;
    }

    return this.#recentFileStore.record({ fileName, filePath });
  }

  async renderPreview(
    content: string | null,
    filePath: string | null,
    displayMode: PreviewDisplayMode,
    options?: PreviewRenderOptions,
  ): Promise<RenderedPreview> {
    return this.#renderer.render(content, filePath, displayMode, options);
  }

  loadApplicationSession(
    store: EditorSessionStore,
    session: ApplicationDocumentSession,
  ): void {
    this.#documentGateway.restoreDocumentReference(session.filePath);
    store.dispatch({
      type: "editor/bootstrapLoaded",
      state: {
        fileName: session.fileName,
        filePath: session.filePath,
        isDirty: session.isDirty,
        lastSavedAt: null,
        errorMessage: null,
      },
    });
  }

  async openDocumentFromPicker(store: EditorSessionStore): Promise<LoadedMarkdownDocument | null> {
    const result = await this.#documentGateway.openDocumentFromPicker();

    if (result === null) {
      return null;
    }

    store.dispatch({
      type: "editor/documentLoaded",
      fileName: result.fileName,
      filePath: result.filePath,
      content: result.content,
      loadedAt: null,
    });

    return result;
  }

  async openDocumentFromFile(store: EditorSessionStore, file: File): Promise<LoadedMarkdownDocument | null> {
    const result = await this.#documentGateway.openDocumentFromFile(file);

    if (result === null) {
      return null;
    }

    store.dispatch({
      type: "editor/documentLoaded",
      fileName: result.fileName,
      filePath: result.filePath,
      content: result.content,
      loadedAt: null,
    });

    return result;
  }

  async openDocumentFromRecentFile(store: EditorSessionStore, recentFile: RecentFile): Promise<LoadedMarkdownDocument | null> {
    const result = await this.#documentGateway.openDocumentFromPath(recentFile.filePath);

    if (result === null) {
      return null;
    }

    store.dispatch({
      type: "editor/documentLoaded",
      fileName: result.fileName,
      filePath: result.filePath,
      content: result.content,
      loadedAt: null,
    });

    return result;
  }

  async openCurrentDocumentFolder(store: EditorSessionStore): Promise<void> {
    const filePath = store.getState().filePath;
    if (filePath === null) {
      throw new Error("保存済みMarkdownファイルのフォルダーがありません。");
    }

    await this.#documentGateway.openDocumentFolder(filePath);
  }

  async importSelectedAsset(filePath: string | null, selectedFile: string): Promise<string> {
    if (!filePath) throw new Error("アセットを取り込むには、先にMarkdownファイルを保存してください。");
    const [asset] = await this.#assetImporter.importAssetFiles({
      markdownFilePath: filePath, droppedFilePaths: [selectedFile],
    });
    if (!asset) throw new Error("アセットの取り込みに失敗しました。");
    return asset.relativePath;
  }

  async importDroppedAssets(
    filePath: string | null,
    droppedFilePaths: readonly string[],
  ): Promise<string> {
    if (filePath === null) {
      throw new Error("アセットを取り込むには、先にMarkdownファイルを保存してください。");
    }

    const importedAssets = await this.#assetImporter.importAssetFiles({
      markdownFilePath: filePath,
      droppedFilePaths,
    });

    return importedAssets
      .map((asset) => asset.markdownText)
      .join("\n\n");
  }

  async importPastedAssets(
    filePath: string | null,
    files: readonly MarkdownAssetDataFile[],
  ): Promise<string> {
    if (filePath === null) {
      throw new Error("アセットを取り込むには、先にMarkdownファイルを保存してください。");
    }

    const importedAssets = await this.#assetImporter.importAssetData({
      markdownFilePath: filePath,
      files,
    });

    return importedAssets
      .map((asset) => asset.markdownText)
      .join("\n\n");
  }

  loadExternalDocument(store: EditorSessionStore, document: ExternalMarkdownDocument): LoadedMarkdownDocument {
    const loadedDocument = this.#documentGateway.loadExternalDocument(document);

    store.dispatch({
      type: "editor/documentLoaded",
      fileName: loadedDocument.fileName,
      filePath: loadedDocument.filePath,
      content: loadedDocument.content,
      loadedAt: null,
    });

    return loadedDocument;
  }

  async overwriteSaveDocument(
    store: EditorSessionStore,
    source: MarkdownDocumentSaveSource,
  ): Promise<SavedMarkdownDocument | null> {
    const state = store.getState();
    const result = await this.#documentGateway.saveDocument(state.fileName, source);

    if (result === null) {
      return null;
    }

    store.dispatch({
      type: "editor/saveSucceeded",
      fileName: result.fileName,
      filePath: result.filePath,
      savedAt: this.#clock.now(),
    });

    return result;
  }

  async saveDocumentAs(
    store: EditorSessionStore,
    source: MarkdownDocumentSaveSource,
  ): Promise<SavedMarkdownDocument | null> {
    const state = store.getState();
    const result = await this.#documentGateway.saveDocumentAs(state.fileName, source);

    if (result === null) {
      return null;
    }

    store.dispatch({
      type: "editor/saveSucceeded",
      fileName: result.fileName,
      filePath: result.filePath,
      savedAt: this.#clock.now(),
    });

    return result;
  }

  async takePendingExternalDocuments(): Promise<readonly ExternalMarkdownDocument[]> {
    return this.#documentGateway.takePendingExternalDocuments();
  }

  async clearPendingExternalDocuments(): Promise<void> {
    await this.#documentGateway.clearPendingExternalDocuments();
  }

  subscribeToExternalDocumentRequests(callback: () => void): Promise<() => void> {
    return this.#documentGateway.listenForExternalDocumentRequests(callback);
  }

  async printDocument(
    store: EditorSessionStore,
    content: string | null,
    previewDisplayMode: PreviewDisplayMode,
    plantumlHttpsHosts: readonly string[],
    plantumlDocumentKey: string,
    plantumlRenderEpoch: number,
    documentSessionId?: string,
    documentRevision?: number,
    syntax?: PreviewRenderOptions["syntax"],
  ): Promise<void> {
    const state = store.getState();

    const printAbortController = new AbortController();
    let printTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let renderedPreview: RenderedPreview;
    try {
      const renderPromise = this.renderPreview(
        content,
        state.filePath,
        previewDisplayMode,
        {
          revision: this.#clock.now(),
          documentKey: plantumlDocumentKey,
          syntax,
          documentSessionId,
          documentRevision,
          plantumlRenderEpoch,
          plantumlHttpsHosts,
          signal: printAbortController.signal,
          strictGeneratedSvg: true,
        },
      );
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        printTimeoutId = setTimeout(() => {
          printAbortController.abort();
          reject(new Error("印刷用Diagram生成が30秒以内に完了しませんでした。"));
        }, 30_000);
      });
      renderedPreview = await Promise.race([renderPromise, timeoutPromise]);
    } finally {
      if (printTimeoutId !== null) {
        clearTimeout(printTimeoutId);
      }
    }

    if (previewDisplayMode === "a4") {
      if (renderedPreview.mode !== "a4") {
        throw new Error("用紙Previewの生成結果が不正です。");
      }
      await this.#printer.print({
        displayMode: "a4",
        sourceFileName: state.fileName,
        pages: renderedPreview.pages,
      });
      return;
    }

    if (renderedPreview.mode !== "standard") {
      throw new Error("標準Previewの生成結果が不正です。");
    }

    await this.#printer.print({
      displayMode: "standard",
      sourceFileName: state.fileName,
      html: renderedPreview.html,
      textStyle: renderedPreview.defaultTextStyle,
    });
  }

  bindCreatedFile(file: FileSystemFileHandle): void {
    this.#documentGateway.bindCreatedFile?.(file);
  }

  resetDocument(store: EditorSessionStore): void {
    this.#documentGateway.reset();
    store.dispatch({ type: "editor/documentReset" });
  }

  raiseError(store: EditorSessionStore, message: string): void {
    store.dispatch({ type: "editor/errorRaised", message });
  }

  clearError(store: EditorSessionStore): void {
    store.dispatch({ type: "editor/errorCleared" });
  }
}

function withoutContent(state: EditorState & { readonly content: string }): EditorState {
  return {
    fileName: state.fileName,
    filePath: state.filePath,
    isDirty: state.isDirty,
    lastSavedAt: state.lastSavedAt,
    errorMessage: state.errorMessage,
  };
}
