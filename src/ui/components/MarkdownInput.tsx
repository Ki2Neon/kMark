import { lazy, memo, Suspense } from "react";
import { type LayoutMode } from "../../domain/editor";
import { type EditFontId, type MultiCursorModifier } from "../../domain/editorPreferences";
import { type AppThemeId } from "../../domain/theme";
import type { EditorTransactionListener } from "../../application/editorSession/presenterSource";
import { type MarkdownEditorHandle } from "./DesktopMarkdownInput";
import type { MarkdownSyntax } from "../../domain/markdownSyntax";

const DesktopMarkdownInput = lazy(async () => {
  const module = await import("./DesktopMarkdownInput");

  return {
    default: module.DesktopMarkdownInput,
  };
});

type MarkdownInputProps = {
  readonly appThemeId: AppThemeId;
  readonly document: {
    readonly key: string;
    readonly content: string;
  };
  readonly currentDocumentFilePath?: string | null;
  readonly editFontId: EditFontId;
  readonly syntax?: MarkdownSyntax;
  readonly layoutMode: LayoutMode;
  readonly lineWrappingEnabled: boolean;
  readonly tableLineWrappingEnabled?: boolean;
  readonly completionAcceptKey?: "tab" | "enter";
  readonly showMarkdownToolbar?: boolean;
  readonly multiCursorModifier: MultiCursorModifier;
  readonly showLineNumbers: boolean;
  readonly onAssetInsert?: (file: string, valid: () => boolean) => Promise<string | null>;
  readonly onAssetDrop?: (droppedFilePaths: readonly string[]) => Promise<string | null>;
  readonly onAssetPaste?: (files: readonly PastedMarkdownAssetFile[]) => Promise<string | null>;
  readonly onEditorHandleChange?: (handle: MarkdownEditorHandle | null) => void;
  readonly onTransaction: EditorTransactionListener;
  readonly onCursorLineChange?: (lineNumber: number) => void;
  readonly onFocusChange?: (isFocused: boolean) => void;
  readonly requestedLineSelection?: {
    readonly lineNumber: number;
    readonly requestId: number;
  } | null;
  readonly showMobileInputHelperBar?: boolean;
};

export type PastedMarkdownAssetFile = {
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: readonly number[];
};

function MarkdownInputComponent({
  appThemeId,
  document,
  currentDocumentFilePath = null,
  editFontId,
  syntax,
  layoutMode,
  lineWrappingEnabled,
  tableLineWrappingEnabled = false,
  completionAcceptKey,
  showMarkdownToolbar,
  multiCursorModifier,
  showLineNumbers,
  onAssetInsert,
  onAssetDrop,
  onAssetPaste,
  onEditorHandleChange,
  onTransaction,
  onCursorLineChange,
  onFocusChange,
  requestedLineSelection,
  showMobileInputHelperBar = false,
}: MarkdownInputProps) {
  return (
    <section className="section section--edit" aria-label="Edit">
      <div className="edit-section__editor">
        <Suspense fallback={null}>
          <DesktopMarkdownInput
            appThemeId={appThemeId}
            mobile={layoutMode === "mobile"}
            blurOnEscapeWhenSelectionEmpty={layoutMode === "mobile"}
            document={document}
            currentDocumentFilePath={currentDocumentFilePath}
            editFontId={editFontId}
            syntax={syntax}
            lineWrappingEnabled={lineWrappingEnabled}
            tableLineWrappingEnabled={tableLineWrappingEnabled}
            completionAcceptKey={completionAcceptKey}
            showMarkdownToolbar={showMarkdownToolbar}
            multiCursorModifier={multiCursorModifier}
            showLineNumbers={showLineNumbers}
            onAssetInsert={onAssetInsert}
            onAssetDrop={onAssetDrop}
            onAssetPaste={onAssetPaste}
            onEditorHandleChange={onEditorHandleChange}
            onTransaction={onTransaction}
            onCursorLineChange={onCursorLineChange}
            onFocusChange={onFocusChange}
            requestedLineSelection={requestedLineSelection}
            showMobileInputHelperBar={showMobileInputHelperBar}
          />
        </Suspense>
      </div>
    </section>
  );
}

export const MarkdownInput = memo(MarkdownInputComponent);
