import { type EditorDocumentState, type StoredEdit } from "../../domain/editor";
import { type EditorState } from "../../domain/editor";
import { type ExternalMarkdownDocument } from "../../domain/externalMarkdownDocument";
import { type StartupEditMode } from "../../domain/editorPreferences";
import { type PreviewDisplayMode, type PreviewTextStyle, type RenderedPreview, type RenderedPreviewPage } from "../../domain/preview";
import { type RecentFile } from "../../domain/recentFiles";
import { type EditorSessionAction } from "./editorSessionAction";

export type LoadedMarkdownDocument = {
  readonly fileName: string;
  readonly filePath: string | null;
  readonly content: string;
};

export type SavedMarkdownDocument = {
  readonly fileName: string;
  readonly filePath: string | null;
  readonly sessionRevision: number | null;
  readonly diskVersion?: string;
};

export type MarkdownDocumentSaveSource = {
  readonly sessionId: string;
  readonly revision: number;
  readonly lineEnding: "lf" | "crlf";
  readonly readCanonicalContent: () => string;
  readonly isManagedMemo?: boolean;
  readonly expectedDiskVersion?: string;
  readonly overwriteExpectedVersion?: string;
};

export type ExternalDocumentSession = {
  readonly instanceId: string;
  readonly sessionId: string;
  readonly fileName: string;
  readonly filePath: string | null;
  readonly content: string;
  readonly revision: number;
  readonly lineEnding: "lf" | "crlf";
  readonly isDirty: boolean;
  readonly pendingProposalId: string | null;
  readonly stagedFileOperation: {
    readonly kind: string;
    readonly sourceRelativePath: string;
    readonly targetRelativePath: string | null;
  } | null;
};

export type ExternalDocumentSessionChanged = {
  readonly sessionId: string;
  readonly revision: number;
};

export type ExternalDocumentSessionGateway = {
  isSupported(): boolean;
  register(input: {
    readonly fileName: string;
    readonly filePath: string | null;
    readonly content: string;
    readonly isDirty: boolean;
  }): Promise<ExternalDocumentSession>;
  attach(sessionId: string): Promise<ExternalDocumentSession>;
  sync(input: {
    readonly sessionId: string;
    readonly expectedRevision: number;
    readonly fileName: string;
    readonly filePath: string | null;
    readonly content: string;
    readonly isDirty: boolean;
  }): Promise<ExternalDocumentSession>;
  get(sessionId: string): Promise<ExternalDocumentSession>;
  listen(
    callback: (event: ExternalDocumentSessionChanged) => void,
  ): Promise<() => void>;
  commitStagedOperation(sessionId: string): Promise<ExternalDocumentSession>;
  cancelStagedOperation(sessionId: string): Promise<ExternalDocumentSession>;
};

export type ImportedMarkdownAsset = {
  readonly originalPath: string;
  readonly copiedPath: string;
  readonly relativePath: string;
  readonly markdownText: string;
  readonly assetKind: "image" | "video" | "model";
};

export type ImportMarkdownAssetsRequest = {
  readonly markdownFilePath: string;
  readonly droppedFilePaths: readonly string[];
};

export type MarkdownAssetDataFile = {
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: readonly number[];
};

export type ImportMarkdownAssetDataRequest = {
  readonly markdownFilePath: string;
  readonly files: readonly MarkdownAssetDataFile[];
};

export type PrintMarkdownDocumentRequest =
  | {
    readonly displayMode: "standard";
    readonly sourceFileName: string;
    readonly html: string;
    readonly textStyle: PreviewTextStyle;
  }
  | {
    readonly displayMode: "a4";
    readonly sourceFileName: string;
    readonly pages: readonly RenderedPreviewPage[];
  };

export type Clock = {
  now(): number;
};

export type EditorStateRules = {
  createStartupState(startupEditMode: StartupEditMode, storedEdit: StoredEdit | null): EditorDocumentState;
  reduce(state: EditorState, action: EditorSessionAction): EditorState;
};

export type DraftStore = {
  load(): Promise<StoredEdit | null>;
  persist(edit: StoredEdit): Promise<void>;
  flushSession?(sessionId: string, revision: number, savedAt: number | null): Promise<void>;
};

export type RecentFileStore = {
  load(): Promise<readonly RecentFile[]>;
  record(recentFile: RecentFile): Promise<readonly RecentFile[]>;
};

export type MarkdownRenderer = {
  render(
    content: string | null,
    filePath: string | null,
    displayMode: PreviewDisplayMode,
    options?: PreviewRenderOptions,
  ): Promise<RenderedPreview>;
};

export type PreviewRenderOptions = {
  readonly syntax?: import("../../domain/markdownSyntax").MarkdownSyntax;
  readonly revision: number;
  readonly documentKey: string;
  readonly documentSessionId?: string;
  readonly documentRevision?: number;
  readonly plantumlRenderEpoch: number;
  readonly plantumlHttpsHosts: readonly string[];
  readonly activeSourceLine?: number | null;
  readonly signal?: AbortSignal;
  readonly strictGeneratedSvg?: boolean;
  readonly onUpdate?: (preview: RenderedPreview) => void;
};

export type MarkdownDocumentGateway = {
  supportsNativeOpenPicker(): boolean;
  restoreDocumentReference(filePath: string | null): void;
  bindCreatedFile?(file: FileSystemFileHandle): void;
  openDocumentFromPicker(): Promise<LoadedMarkdownDocument | null>;
  openDocumentFromFile(file: File): Promise<LoadedMarkdownDocument | null>;
  openDocumentFromPath(filePath: string): Promise<LoadedMarkdownDocument | null>;
  openDocumentFolder(filePath: string): Promise<void>;
  loadExternalDocument(document: ExternalMarkdownDocument): LoadedMarkdownDocument;
  saveDocument(fileName: string, source: MarkdownDocumentSaveSource): Promise<SavedMarkdownDocument | null>;
  saveDocumentAs(fileName: string, source: MarkdownDocumentSaveSource): Promise<SavedMarkdownDocument | null>;
  takePendingExternalDocuments(): Promise<readonly ExternalMarkdownDocument[]>;
  clearPendingExternalDocuments(): Promise<void>;
  listenForExternalDocumentRequests(callback: () => void): Promise<() => void>;
  reset(): void;
};

export type MarkdownAssetImporter = {
  importAssetData(request: ImportMarkdownAssetDataRequest): Promise<readonly ImportedMarkdownAsset[]>;
  importAssetFiles(request: ImportMarkdownAssetsRequest): Promise<readonly ImportedMarkdownAsset[]>;
};

export type MarkdownDocumentPrinter = {
  print(request: PrintMarkdownDocumentRequest): Promise<void>;
};
