import { closeBrackets, closeBracketsKeymap, completeFromList, completionStatus, hasNextSnippetField, hasPrevSnippetField, snippetCompletion, type Completion } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, isolateHistory } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { Annotation, EditorSelection, EditorState, Prec, StateEffect, StateField, Transaction, type Extension } from "@codemirror/state";
import { Decoration, EditorView, drawSelection, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers, placeholder, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { memo, useCallback, useEffect, useEffectEvent, useMemo, useRef } from "react";
import type { EditorTransactionListener, LineChanges } from "../../application/editorSession/presenterSource";
import { resolveEditFontFamily } from "../../adapters/browser/browserRustCore";
import { createCodeMirrorEditorTheme, resolveCodeMirrorSyntaxHighlighting } from "../../adapters/editor/codeMirrorAppearance";
import { CODE_MIRROR_SEARCH_EXTENSION, editorPhrases, openCodeMirrorReplace, openCodeMirrorSearch, preserveSearchPanel } from "../../adapters/editor/codeMirrorSearch";
import { t, useUiLanguage } from "../../i18n";
import { KmarkFormatting } from "../../adapters/editor/codeMirrorKmarkFormatting";
import { tableMeasurements } from "../../adapters/editor/codeMirrorTableDisplay";
import type { MarkdownSyntax } from "../../domain/markdownSyntax";
import { insertKmarkInput, kmarkInputExtension, toggleKmarkComment } from "../../adapters/editor/codeMirrorKmarkInput";
import { MARKDOWN_SNIPPET_DEFINITIONS, getMarkdownEnterAction, getMarkdownSelectionWrapAction, getMarkdownTabAction } from "../../domain/markdownEditing";
import { type EditFontId, type MultiCursorModifier } from "../../domain/editorPreferences";
import { resolveAppThemeMode, type AppThemeId } from "../../domain/theme";
import { createCodeMirrorFixedGutterScrollbarMaskExtension } from "../../features/editor-scroll/adapter/codeMirrorFixedGutterScrollbarMaskExtension";
import { createCodeMirrorShiftWheelHorizontalScrollExtension } from "../../features/editor-scroll/adapter/codeMirrorShiftWheelHorizontalScrollExtension";
import { createCodeMirrorKmarkCompletionExtension, requestKmarkCompletion } from "../../features/kmark-completion/adapter/codeMirrorKmarkCompletionExtension";
import { createCodeMirrorKmarkValidationExtension } from "../../features/kmark-completion/adapter/codeMirrorKmarkValidationExtension";
import { createCodeMirrorKmarkScopeDisplayExtension } from "../../features/kmark-scope-display/adapter/codeMirrorKmarkScopeDisplayExtension";
import { codeHighlightExtension } from "../../features/code/editorHighlight";
import { codeComment, codeEnter, codeInputExtension, codeTab, insertCodeInput, touchesCode } from "../../features/code/input";
import { createCodeMirrorMarkdownTableEditExtension, markdownTableCommands, isMarkdownTableActive } from "../../features/table-assist/adapter/codeMirrorMarkdownTableEditExtension";
import { EditorShortcutBoundary, useShortcutCommands, useShortcuts } from "../shortcuts";
import { listMarkdownPathSuggestions } from "../../infra/markdownPathSuggestions";
import { isTauri, listenRuntimeDragDropEvent, type RuntimeDragDropEvent } from "../../runtime/runtime";
import { MobileInputHelperBar, type MobileEditorInsertAdapter } from "./MobileInputHelperBar";
import { recordHistory } from "../../adapters/browser/browserFormatHistory";
import { KmarkFormatToolbar } from "./KmarkFormatToolbar";

const setPreviewRequestedLineHighlightEffect = StateEffect.define<number>();
const setAssetDropLineHighlightEffect = StateEffect.define<number | null>();
const remoteEditorMutation = Annotation.define<boolean>();

const previewRequestedLineHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(highlights, transaction) {
    const hasHighlightEffect = transaction.effects.some((effect) => (
      effect.is(setPreviewRequestedLineHighlightEffect)
    ));
    let nextHighlights = hasHighlightEffect || !(transaction.docChanged || transaction.selection !== undefined)
      ? highlights.map(transaction.changes)
      : Decoration.none;

    for (const effect of transaction.effects) {
      if (!effect.is(setPreviewRequestedLineHighlightEffect)) {
        continue;
      }

      const nextLineNumber = Math.min(
        transaction.state.doc.lines,
        Math.max(1, effect.value),
      );
      const nextLine = transaction.state.doc.line(nextLineNumber);
      nextHighlights = Decoration.set([
        Decoration.line({ class: "cm-previewRequestedLine" }).range(nextLine.from),
      ]);
    }

    return nextHighlights;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const assetDropLineHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(highlights, transaction) {
    let nextHighlights = transaction.docChanged
      ? highlights.map(transaction.changes)
      : highlights;

    for (const effect of transaction.effects) {
      if (!effect.is(setAssetDropLineHighlightEffect)) {
        continue;
      }

      if (effect.value === null) {
        nextHighlights = Decoration.none;
        continue;
      }

      const nextLineNumber = Math.min(
        transaction.state.doc.lines,
        Math.max(1, effect.value),
      );
      const nextLine = transaction.state.doc.line(nextLineNumber);
      nextHighlights = Decoration.set([
        Decoration.line({ class: "cm-assetDropLine" }).range(nextLine.from),
      ]);
    }

    return nextHighlights;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const MARKDOWN_SNIPPET_COMPLETIONS: readonly Completion[] = MARKDOWN_SNIPPET_DEFINITIONS.map((snippetDefinition, index) => (
  snippetCompletion(snippetDefinition.insertText, {
    detail: snippetDefinition.detail,
    info: snippetDefinition.documentation,
    label: snippetDefinition.label,
    sortText: `${String(index).padStart(2, "0")}-${snippetDefinition.label}`,
    type: "keyword",
  })
));

const KMARK_VALIDATION_EXTENSION = createCodeMirrorKmarkValidationExtension();
const KMARK_SCOPE_DISPLAY_EXTENSION = createCodeMirrorKmarkScopeDisplayExtension();
const MARKDOWN_TABLE_EDIT_EXTENSION = createCodeMirrorMarkdownTableEditExtension();
const FIXED_GUTTER_SCROLLBAR_MASK_EXTENSION = createCodeMirrorFixedGutterScrollbarMaskExtension();
const SHIFT_WHEEL_HORIZONTAL_SCROLL_EXTENSION = createCodeMirrorShiftWheelHorizontalScrollExtension();
const SUPPORTED_CLIPBOARD_ASSET_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "bmp",
  "mp4",
  "webm",
  "ogg",
  "mov",
  "m4v",
  "glb",
  "gltf",
  "obj",
  "stl",
  "fbx",
]);
const CLIPBOARD_ASSET_EXTENSION_BY_MIME_TYPE: Readonly<Record<string, string>> = {
  "application/vnd.ms-pki.stl": "stl",
  "image/bmp": "bmp",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/svg+xml": "svg",
  "image/webp": "webp",
  "model/fbx": "fbx",
  "model/gltf+json": "gltf",
  "model/gltf-binary": "glb",
  "model/obj": "obj",
  "model/stl": "stl",
  "video/mp4": "mp4",
  "video/ogg": "ogg",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/x-m4v": "m4v",
};
const CLIPBOARD_FALLBACK_FILE_STEM = "clipboard-asset";

type PastedMarkdownAssetFile = {
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: readonly number[];
};

function usesMetaKeyForCtrlCmd(): boolean {
  return /Mac|iPhone|iPad/u.test(window.navigator.platform);
}

function getFileNameExtension(fileName: string): string | null {
  const extensionMatch = fileName.match(/\.([^./\\]+)$/u);

  return extensionMatch?.[1]?.toLowerCase() ?? null;
}

function inferClipboardAssetExtension(mimeType: string): string | null {
  const normalizedMimeType = mimeType.trim().toLowerCase();

  return CLIPBOARD_ASSET_EXTENSION_BY_MIME_TYPE[normalizedMimeType] ?? null;
}

function isSupportedClipboardAssetFile(file: File): boolean {
  const extension = getFileNameExtension(file.name);

  return (extension !== null && SUPPORTED_CLIPBOARD_ASSET_EXTENSIONS.has(extension))
    || inferClipboardAssetExtension(file.type) !== null;
}

function collectClipboardAssetFiles(clipboardData: DataTransfer): readonly File[] {
  const directFiles = Array.from(clipboardData.files).filter(isSupportedClipboardAssetFile);

  if (directFiles.length > 0) {
    return directFiles;
  }

  return Array.from(clipboardData.items)
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null && isSupportedClipboardAssetFile(file));
}

function createClipboardAssetFileName(file: File, index: number): string {
  const rawName = file.name.trim();
  const baseName = rawName.length > 0
    ? rawName.split(/[/\\]/u).filter((part) => part.length > 0).pop() ?? rawName
    : `${CLIPBOARD_FALLBACK_FILE_STEM}-${index + 1}`;
  const extension = getFileNameExtension(baseName);

  if (extension !== null && SUPPORTED_CLIPBOARD_ASSET_EXTENSIONS.has(extension)) {
    return baseName;
  }

  const inferredExtension = inferClipboardAssetExtension(file.type);

  if (inferredExtension === null) {
    return baseName;
  }

  return `${baseName}.${inferredExtension}`;
}

async function createPastedMarkdownAssetFiles(files: readonly File[]): Promise<readonly PastedMarkdownAssetFile[]> {
  return Promise.all(files.map(async (file, index) => {
    const bytes = new Uint8Array(await file.arrayBuffer());

    return {
      fileName: createClipboardAssetFileName(file, index),
      mimeType: file.type,
      bytes: Array.from(bytes),
    };
  }));
}

function getCursorLineNumber(view: EditorView): number {
  return view.state.doc.lineAt(view.state.selection.main.head).number;
}

function clampEditorPosition(position: number, maximumPosition: number): number {
  return Math.min(maximumPosition, Math.max(0, position));
}

function createBoundedEditorSelection(view: EditorView, selection: EditorSelection): EditorSelection {
  const maximumPosition = view.state.doc.length;
  const ranges = selection.ranges.map((range) => (
    EditorSelection.range(
      clampEditorPosition(range.anchor, maximumPosition),
      clampEditorPosition(range.head, maximumPosition),
    )
  ));

  if (ranges.length === 0) {
    return EditorSelection.create([EditorSelection.cursor(0)]);
  }

  return EditorSelection.create(
    ranges,
    Math.min(selection.mainIndex, Math.max(0, ranges.length - 1)),
  );
}

function isCompletionOrSnippetActive(view: EditorView): boolean {
  return completionStatus(view.state) === "active"
    || hasNextSnippetField(view.state)
    || hasPrevSnippetField(view.state);
}

function runMarkdownSelectionWrap(view: EditorView, inputText: string): boolean {
  if (view.state.selection.ranges.length === 0 || isCompletionOrSnippetActive(view) || touchesCode(view.state)) {
    return false;
  }

  const wrapAction = getMarkdownSelectionWrapAction(
    view.state.doc.toString(),
    view.state.selection.ranges.map((range) => ({
      anchor: range.anchor,
      head: range.head,
    })),
    inputText,
  );

  if (wrapAction === null) {
    return false;
  }

  const nextSelectionRanges = wrapAction.nextSelections.map((selection) => (
    EditorSelection.range(selection.anchor, selection.head)
  ));

  view.dispatch({
    changes: wrapAction.changes.map((change) => ({
      from: change.rangeStart,
      insert: change.text,
      to: change.rangeEnd,
    })),
    selection: EditorSelection.create(
      nextSelectionRanges,
      Math.min(view.state.selection.mainIndex, nextSelectionRanges.length - 1),
    ),
  });

  return true;
}

const MARKDOWN_SELECTION_WRAP_EXTENSION = EditorView.domEventHandlers({
  beforeinput: (event, view) => {
    if (
      view.composing
      || event.isComposing
      || event.inputType !== "insertText"
      || event.data === null
    ) {
      return false;
    }

    if (!runMarkdownSelectionWrap(view, event.data)) {
      return false;
    }

    event.preventDefault();
    return true;
  },
});

type KmarkShortcutInsertion = {
  readonly cursorOffset: number;
  readonly shouldStartCompletion: boolean;
  readonly text: string;
};

const KMARK_SCOPE_CLOSE_TEXT = "<!--k}-->";
const KMARK_SCOPE_OPEN_TEXT = "<!--k{ -->";
const KMARK_SCOPE_OPEN_CURSOR_OFFSET = "<!--k{ ".length;

const KMARK_SHORTCUT_INSERTIONS: Record<"close" | "open" | "parameter", KmarkShortcutInsertion> = {
  close: {
    cursorOffset: KMARK_SCOPE_CLOSE_TEXT.length,
    shouldStartCompletion: false,
    text: KMARK_SCOPE_CLOSE_TEXT,
  },
  open: {
    cursorOffset: KMARK_SCOPE_OPEN_CURSOR_OFFSET,
    shouldStartCompletion: true,
    text: KMARK_SCOPE_OPEN_TEXT,
  },
  parameter: {
    cursorOffset: "<!--k ".length,
    shouldStartCompletion: true,
    text: "<!--k -->",
  },
};

function runKmarkShortcutInsertion(view: EditorView, insertion: KmarkShortcutInsertion, formatting: KmarkFormatting): void {
  if (view.composing || touchesCode(view.state)) return;
  if (view.state.selection.ranges.some(range => !range.empty)) {
    if (formatting.run({ action: "wrap" })) requestKmarkCompletion(view);
    return;
  }
  const transaction = view.state.changeByRange((range) => ({
    changes: {
      from: range.from,
      insert: insertion.text,
      to: range.to,
    },
    range: EditorSelection.cursor(range.from + insertion.cursorOffset),
  }));

  view.dispatch({
    ...transaction,
    annotations: isolateHistory.of("full"),
    scrollIntoView: true,
  });

  if (insertion.shouldStartCompletion) {
    requestKmarkCompletion(view);
  }
}

function runMarkdownEnter(view: EditorView): boolean {
  if (touchesCode(view.state)) return codeEnter(view);
  if (view.state.selection.ranges.length !== 1 || !view.state.selection.main.empty || isCompletionOrSnippetActive(view)) {
    return false;
  }

  const cursorOffset = view.state.selection.main.head;
  const enterAction = getMarkdownEnterAction(view.state.doc.toString(), cursorOffset);

  if (enterAction === null) {
    return false;
  }

  const nextSelection = EditorSelection.cursor(enterAction.rangeStart + enterAction.text.length);

  view.dispatch({
    annotations: isolateHistory.of("full"),
    changes: {
      from: enterAction.rangeStart,
      insert: enterAction.text,
      to: enterAction.rangeEnd,
    },
    effects: EditorView.scrollIntoView(nextSelection, { y: "center" }),
    selection: nextSelection,
  });

  return true;
}

function runMarkdownTab(view: EditorView, isOutdent: boolean): boolean {
  if (touchesCode(view.state)) return codeTab(view, isOutdent);
  if (view.state.selection.ranges.length !== 1 || isCompletionOrSnippetActive(view)) {
    return false;
  }

  const selection = view.state.selection.main;
  const tabAction = getMarkdownTabAction(
    view.state.doc.toString(),
    selection.from,
    selection.to,
    isOutdent,
  );

  if (tabAction === null) {
    if (isOutdent) {
      return false;
    }

    const nextSelection = EditorSelection.cursor(selection.from + 2);

    view.dispatch({
      changes: {
        from: selection.from,
        insert: "  ",
        to: selection.to,
      },
      effects: EditorView.scrollIntoView(nextSelection, { y: "center" }),
      selection: nextSelection,
    });

    return true;
  }

  const nextSelection = EditorSelection.range(tabAction.nextSelectionStart, tabAction.nextSelectionEnd);

  view.dispatch({
    annotations: isolateHistory.of("full"),
    changes: {
      from: tabAction.rangeStart,
      insert: tabAction.text,
      to: tabAction.rangeEnd,
    },
    effects: EditorView.scrollIntoView(nextSelection, { y: "center" }),
    selection: nextSelection,
  });

  return true;
}

type TauriDragDropEvent = RuntimeDragDropEvent;

type ClientPoint = {
  readonly x: number;
  readonly y: number;
};

function toClientPoint(position: { readonly x: number; readonly y: number }): ClientPoint {
  const scale = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;

  return {
    x: position.x / scale,
    y: position.y / scale,
  };
}

function containsPoint(rect: DOMRect, point: ClientPoint): boolean {
  return point.x >= rect.left
    && point.x <= rect.right
    && point.y >= rect.top
    && point.y <= rect.bottom;
}

function resolveAssetDropLineNumber(
  view: EditorView,
  position: { readonly x: number; readonly y: number },
): number | null {
  const point = toClientPoint(position);

  if (!containsPoint(view.dom.getBoundingClientRect(), point)) {
    return null;
  }

  const offset = view.posAtCoords(point);

  if (offset === null) {
    return null;
  }

  return view.state.doc.lineAt(offset).number;
}

function setAssetDropLineHighlight(view: EditorView, lineNumber: number | null): void {
  view.dispatch({
    effects: setAssetDropLineHighlightEffect.of(lineNumber),
  });
}

function insertDroppedAssetMarkdown(view: EditorView, lineNumber: number, markdownText: string): void {
  const nextLineNumber = Math.min(view.state.doc.lines, Math.max(1, lineNumber));
  const nextLine = view.state.doc.line(nextLineNumber);
  const insertText = nextLine.length === 0
    ? `${markdownText}\n`
    : `${markdownText}\n\n`;
  const nextSelection = EditorSelection.cursor(nextLine.from + insertText.length);

  view.focus();
  view.dispatch({
    changes: {
      from: nextLine.from,
      insert: insertText,
    },
    effects: [
      setAssetDropLineHighlightEffect.of(null),
      EditorView.scrollIntoView(nextSelection, { y: "center" }),
    ],
    selection: nextSelection,
  });
}

function insertPastedAssetMarkdown(view: EditorView, selection: EditorSelection, markdownText: string): void {
  view.focus();
  view.dispatch({
    selection: createBoundedEditorSelection(view, selection),
  });
  view.dispatch({
    ...view.state.replaceSelection(markdownText),
    scrollIntoView: true,
  });
}

type DesktopMarkdownInputProps = {
  readonly appThemeId: AppThemeId;
  readonly mobile?: boolean;
  readonly blurOnEscapeWhenSelectionEmpty?: boolean;
  readonly document: {
    readonly key: string;
    readonly content: string;
  };
  readonly currentDocumentFilePath?: string | null;
  readonly editFontId: EditFontId;
  readonly syntax?: MarkdownSyntax;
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

export type MarkdownEditorHandle = {
  applyFormatChanges(changes: readonly { from: number; to: number; insert: string }[]): void;
  applyRemoteContent(content: string, onChange?: (changes: LineChanges) => void): void;
  getSnapshot(): string;
  insertHelpExample(text: string, standalone?: boolean): boolean;
  openSearch(): void;
  openReplace(): void;
  replaceContent(content: string): void;
  setExternalReloadLocked(locked: boolean): void;
};

function DesktopMarkdownInputComponent({
  appThemeId,
  mobile = false,
  blurOnEscapeWhenSelectionEmpty = false,
  document,
  currentDocumentFilePath = null,
  editFontId,
  syntax,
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
}: DesktopMarkdownInputProps) {
  const language = useUiLanguage();
  const phrases = useMemo(() => editorPhrases(language), [language]);
  const previousPhrases = useRef(phrases);
  const { standaloneEditor } = useShortcuts();
  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<EditorView | null>(null);
  const externalReloadLockedRef = useRef(false);
  const formatting = useMemo(() => new KmarkFormatting(), []);
  useEffect(() => formatting.subscribeHistory((item, source) =>
    recordHistory(source ?? { item, origin: currentDocumentFilePath })),
    [formatting, currentDocumentFilePath]);
  useEffect(() => { formatting.configureSyntax(syntax); }, [formatting, syntax]);
  const appliedDocumentKeyRef = useRef<string | null>(null);
  const onEditorHandleChangeRef = useRef(onEditorHandleChange);
  const onTransactionRef = useRef(onTransaction);
  const lastSelectionRef = useRef<EditorSelection | null>(null);
  const lastHandledLineSelectionRequestIdRef = useRef<number | null>(null);
  const lastEmittedCursorLineRef = useRef<number | null>(null);
  onEditorHandleChangeRef.current = onEditorHandleChange;
  onTransactionRef.current = onTransaction;

  const emitCursorLine = useCallback((view: EditorView) => {
    const nextCursorLine = getCursorLineNumber(view);

    if (lastEmittedCursorLineRef.current === nextCursorLine) {
      return;
    }

    lastEmittedCursorLineRef.current = nextCursorLine;
    onCursorLineChange?.(nextCursorLine);
  }, [onCursorLineChange]);

  const saveEditorSelection = useCallback(() => {
    const editor = editorRef.current;

    if (editor === null) {
      return;
    }

    lastSelectionRef.current = editor.state.selection;
  }, []);

  const restoreEditorSelection = useCallback(() => {
    const editor = editorRef.current;

    if (editor === null || lastSelectionRef.current === null) {
      return;
    }

    editor.dispatch({
      selection: createBoundedEditorSelection(editor, lastSelectionRef.current),
    });
    lastSelectionRef.current = editor.state.selection;
  }, []);

  const focusEditor = useCallback(() => {
    editorRef.current?.focus();
  }, []);

  const insertEditorText = useCallback((text: string) => {
    const editor = editorRef.current;

    if (editor === null) {
      return;
    }

    if (lastSelectionRef.current !== null) {
      editor.dispatch({
        selection: createBoundedEditorSelection(editor, lastSelectionRef.current),
      });
    }

    if (!insertCodeInput(editor, text) && !insertKmarkInput(editor, text)) {
      editor.dispatch({
        ...editor.state.replaceSelection(text),
        scrollIntoView: true,
      });
    }
    editor.focus();
    lastSelectionRef.current = editor.state.selection;
    emitCursorLine(editor);
  }, [emitCursorLine]);

  const mobileInsertAdapter = useMemo<MobileEditorInsertAdapter>(() => ({
    completeKmark: () => {
      const view = editorRef.current;
      if (view && !view.composing) requestKmarkCompletion(view);
    },
    focusEditor,
    insertKmark: () => {
      const view = editorRef.current;
      if (view) runKmarkShortcutInsertion(view, KMARK_SHORTCUT_INSERTIONS.parameter, formatting);
    },
    insertText: insertEditorText,
    restoreSelection: restoreEditorSelection,
    saveSelection: saveEditorSelection,
  }), [focusEditor, formatting, insertEditorText, restoreEditorSelection, saveEditorSelection]);

  const editorCommands = useMemo(() => {
    const command = (run: (view: EditorView) => unknown) => () => {
      const view = editorRef.current;
      if (!view || view.compositionStarted || externalReloadLockedRef.current) return false;
      return run(view);
    };
    return {
      ...(standaloneEditor ? {
        "edit.find": command(openCodeMirrorSearch),
        "edit.replace": command(openCodeMirrorReplace),
      } : {}),
      "kmark.comment": command(view => touchesCode(view.state) ? codeComment(view) : toggleKmarkComment(view)),
      "kmark.complete": command(view => {
        view.focus();
        return requestKmarkCompletion(view);
      }),
      ...Object.fromEntries(Object.entries(KMARK_SHORTCUT_INSERTIONS).map(([name, insertion]) => [
        "kmark." + (name === "parameter" ? "insert" : name),
        command(view => runKmarkShortcutInsertion(view, insertion, formatting)),
      ])),
      ...Object.fromEntries(Object.entries(markdownTableCommands).map(([id, run]) => [id, command(run)])),
    };
  }, [formatting, standaloneEditor]);
  useShortcutCommands(editorCommands, !mobile || showMobileInputHelperBar, id => {
    const view = editorRef.current;
    if (!view || view.compositionStarted || externalReloadLockedRef.current) return false;
    if ((id === "table.insert" || ["kmark.insert", "kmark.open", "kmark.close"].includes(id))
        && touchesCode(view.state)) return false;
    if (!id.startsWith("table.")) return true;
    // Let snippet navigation and the completion list consume Tab/Enter first.
    if (isCompletionOrSnippetActive(view)) return false;
    return id === "table.insert" ? !isMarkdownTableActive(view) : isMarkdownTableActive(view);
  });

  const editorCompletion = useMemo(
    () => createCodeMirrorKmarkCompletionExtension({
      managedShortcuts: true,
      completionAcceptKey,
      onOtherKey: (view, key) => !isCompletionOrSnippetActive(view) && isMarkdownTableActive(view)
        && markdownTableCommands[key === "Tab" ? "table.next" : "table.down"](view),
      markdownFilePath: currentDocumentFilePath,
      pathCompletionProvider: listMarkdownPathSuggestions,
      markdownFallback: completeFromList([
        ...MARKDOWN_SNIPPET_COMPLETIONS,
        snippetCompletion(syntax?.underscoreUnderline === false ? "<u>${1:text}</u>" : "_${1:text}_", {
          label: "underline",
          detail: syntax?.underscoreUnderline === false ? "<u>text</u>" : "_text_",
          info: t("下線", language),
          type: "keyword",
        }),
      ]),
    }),
    [completionAcceptKey, currentDocumentFilePath, language, syntax?.underscoreUnderline],
  );

  const applyRequestedLineSelection = useCallback((view: EditorView, request: NonNullable<DesktopMarkdownInputProps["requestedLineSelection"]>) => {
    const maximumLineNumber = view.state.doc.lines;
    const nextLineNumber = Math.min(maximumLineNumber, Math.max(1, request.lineNumber));
    const nextCursorOffset = view.state.doc.line(nextLineNumber).from;

    lastHandledLineSelectionRequestIdRef.current = request.requestId;
    lastEmittedCursorLineRef.current = nextLineNumber;
    view.focus();
    view.dispatch({
      effects: [
        EditorView.scrollIntoView(nextCursorOffset, { y: "center" }),
        setPreviewRequestedLineHighlightEffect.of(nextLineNumber),
      ],
      selection: EditorSelection.cursor(nextCursorOffset),
    });
    onCursorLineChange?.(nextLineNumber);
  }, [onCursorLineChange]);

  useEffect(() => {
    if (requestedLineSelection === null || requestedLineSelection === undefined) {
      return;
    }

    if (lastHandledLineSelectionRequestIdRef.current === requestedLineSelection.requestId) {
      return;
    }

    const editor = editorRef.current;

    if (editor === null) {
      return;
    }

    applyRequestedLineSelection(editor, requestedLineSelection);
  }, [applyRequestedLineSelection, requestedLineSelection]);

  const handleEditorUpdate = useCallback((viewUpdate: ViewUpdate) => {
    for (const transaction of viewUpdate.transactions) {
      if (!transaction.docChanged || transaction.annotation(remoteEditorMutation) === true) {
        continue;
      }
      const changes: { fromUtf16: number; toUtf16: number; insert: string }[] = [];
      transaction.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
        changes.push({
          fromUtf16: fromA,
          toUtf16: toA,
          insert: inserted.toString(),
        });
      });
      onTransactionRef.current({
        beforeLengthUtf16: transaction.startState.doc.length,
        changes,
      }, () => presenterLineChanges(transaction));
    }

    if (viewUpdate.focusChanged) {
      onFocusChange?.(viewUpdate.view.hasFocus);
    }

    if (viewUpdate.docChanged || viewUpdate.selectionSet || viewUpdate.focusChanged) {
      lastSelectionRef.current = viewUpdate.view.state.selection;
      emitCursorLine(viewUpdate.view);
    }
  }, [emitCursorLine, onFocusChange]);

  const handleTauriDragDropEvent = useCallback(async (event: TauriDragDropEvent) => {
    const editor = editorRef.current;

    if (editor === null) {
      return;
    }

    if (event.payload.type === "leave") {
      setAssetDropLineHighlight(editor, null);
      return;
    }

    const lineNumber = resolveAssetDropLineNumber(editor, event.payload.position);

    if (event.payload.type === "enter" || event.payload.type === "over") {
      setAssetDropLineHighlight(editor, lineNumber);
      return;
    }

    if (event.payload.type !== "drop") {
      setAssetDropLineHighlight(editor, null);
      return;
    }

    setAssetDropLineHighlight(editor, lineNumber);

    if (lineNumber === null || event.payload.paths.length === 0 || onAssetDrop === undefined) {
      setAssetDropLineHighlight(editor, null);
      return;
    }

    const markdownText = await onAssetDrop(event.payload.paths);

    const currentEditor = editorRef.current;

    if (currentEditor === null) {
      return;
    }

    if (markdownText === null || markdownText.length === 0) {
      setAssetDropLineHighlight(currentEditor, null);
      return;
    }

    insertDroppedAssetMarkdown(currentEditor, lineNumber, markdownText);
  }, [onAssetDrop]);

  useEffect(() => {
    if (!isTauri() || onAssetDrop === undefined) {
      return;
    }

    let isDisposed = false;
    let unlisten: (() => void) | null = null;

    void listenRuntimeDragDropEvent((event) => {
      void handleTauriDragDropEvent(event);
    })
      .then((nextUnlisten) => {
        if (isDisposed) {
          nextUnlisten();
          return;
        }

        unlisten = nextUnlisten;
      })
      .catch(() => {});

    return () => {
      isDisposed = true;
      unlisten?.();
    };
  }, [handleTauriDragDropEvent, onAssetDrop]);

  const assetPasteExtension = useMemo<Extension>(() => EditorView.domEventHandlers({
    paste(event, view) {
      if (onAssetPaste === undefined || event.clipboardData === null) {
        return false;
      }

      const files = collectClipboardAssetFiles(event.clipboardData);

      if (files.length === 0) {
        return false;
      }

      event.preventDefault();

      const pasteSelection = view.state.selection;

      void createPastedMarkdownAssetFiles(files)
        .then((pastedFiles) => onAssetPaste(pastedFiles))
        .then((markdownText) => {
          const currentEditor = editorRef.current;

          if (
            currentEditor === null
            || currentEditor !== view
            || markdownText === null
            || markdownText.length === 0
          ) {
            return;
          }

          insertPastedAssetMarkdown(currentEditor, pasteSelection, markdownText);
        })
        .catch(() => {});

      return true;
    },
  }), [onAssetPaste]);

  const appThemeMode = resolveAppThemeMode(appThemeId);
  const editorSyntaxHighlighting = resolveCodeMirrorSyntaxHighlighting(appThemeMode);
  const editorTheme = useMemo(() => createCodeMirrorEditorTheme({
    mode: appThemeMode,
    fontFamily: resolveEditFontFamily(editFontId),
    lineWrappingEnabled,
    tableLineWrappingEnabled,
    showMobileInputHelperBar,
  }), [appThemeMode, editFontId, lineWrappingEnabled, tableLineWrappingEnabled, showMobileInputHelperBar]);

  const extensions = useMemo<Extension[]>(() => {
    const ctrlCmdUsesMetaKey = usesMetaKeyForCtrlCmd();
    const editorKeyBindings = [
      {
        key: "Enter",
        run: runMarkdownEnter,
      },
      {
        key: "Shift-Tab",
        run: (view: EditorView) => runMarkdownTab(view, true),
      },
      {
        key: "Tab",
        run: (view: EditorView) => runMarkdownTab(view, false),
      },
    ];

    if (blurOnEscapeWhenSelectionEmpty) {
      editorKeyBindings.unshift({
        key: "Escape",
        run: (view: EditorView) => {
          if (!view.hasFocus || view.state.selection.ranges.length !== 1 || !view.state.selection.main.empty || isCompletionOrSnippetActive(view)) {
            return false;
          }

          const activeElement = view.dom.ownerDocument.activeElement;

          if (activeElement instanceof HTMLElement && view.dom.contains(activeElement)) {
            activeElement.blur();
            return true;
          }

          view.contentDOM.blur();
          return true;
        },
      });
    }

    return [
      EditorState.allowMultipleSelections.of(true),
      EditorState.transactionFilter.of((transaction) => (
        externalReloadLockedRef.current
          && transaction.docChanged
          && !transaction.annotation(remoteEditorMutation)
          ? []
          : transaction
      )),
      codeInputExtension,
      codeHighlightExtension,
      history(),
      highlightSpecialChars(),
      drawSelection(),
      editorSyntaxHighlighting,
      editorCompletion,
      kmarkInputExtension({ managedShortcuts: true }),
      closeBrackets(),
      placeholder(t("ここに Markdown を書きます", language)),
      phrases,
      // A removed binding must not uncover a second CodeMirror command
      // (notably Mod-i/selectParentSyntax or Mod-u/undoSelection).
      keymap.of([...closeBracketsKeymap,
        ...defaultKeymap.filter(binding => !["Mod-i", "Mod-/"].includes(binding.key ?? "")),
        ...historyKeymap.filter(binding => binding.key === "Alt-u"),
      ]),
      CODE_MIRROR_SEARCH_EXTENSION,
      markdown(),
      previewRequestedLineHighlightField,
      assetDropLineHighlightField,
      KMARK_VALIDATION_EXTENSION,
      MARKDOWN_TABLE_EDIT_EXTENSION,
      FIXED_GUTTER_SCROLLBAR_MASK_EXTENSION,
      SHIFT_WHEEL_HORIZONTAL_SCROLL_EXTENSION,
      ...(showLineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []),
      KMARK_SCOPE_DISPLAY_EXTENSION,
      Prec.highest(assetPasteExtension),
      tableMeasurements,
      ...(lineWrappingEnabled || tableLineWrappingEnabled ? [EditorView.lineWrapping] : []),
      EditorView.contentAttributes.of({ "aria-label": t("Markdown エディター", language), spellcheck: "false" }),
      MARKDOWN_SELECTION_WRAP_EXTENSION,
      formatting.extension,
      Prec.highest(keymap.of(editorKeyBindings)),
      EditorView.clickAddsSelectionRange.of((event) => (
        multiCursorModifier === "alt"
          ? event.altKey
          : ctrlCmdUsesMetaKey
            ? event.metaKey
            : event.ctrlKey
      )),
      editorTheme,
      EditorView.updateListener.of(handleEditorUpdate),
    ];
  }, [assetPasteExtension, blurOnEscapeWhenSelectionEmpty, editorCompletion, editorSyntaxHighlighting, editorTheme, formatting, handleEditorUpdate, language, lineWrappingEnabled, tableLineWrappingEnabled, multiCursorModifier, phrases, showLineNumbers]);

  const extensionsRef = useRef(extensions);
  extensionsRef.current = extensions;

  // Replacing the document or reconfiguring the theme must not replace the view.
  const mountEditor = useEffectEvent((host: HTMLDivElement) => {
    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: document.content,
        extensions: extensionsRef.current,
      }),
    });
    editorRef.current = view;
    formatting.attach(view);
    appliedDocumentKeyRef.current = document.key;
    lastSelectionRef.current = view.state.selection;
    const handle: MarkdownEditorHandle = {
      applyFormatChanges: (changes) => {
        if (changes.length) view.dispatch({ changes, annotations: isolateHistory.of("full") });
      },
      applyRemoteContent: (content, onChange) => {
        const current = view.state.doc.toString();
        if (current === content) {
          return;
        }
        const change = findSingleReplacement(current, content);
        const transaction = view.state.update({
          annotations: [
            remoteEditorMutation.of(true),
            Transaction.remote.of(true),
            Transaction.addToHistory.of(false),
          ],
          changes: change,
        });
        view.dispatch(transaction);
        onChange?.(presenterLineChanges(transaction));
      },
      getSnapshot: () => view.state.doc.toString(),
      insertHelpExample(text, standalone = false) {
        if (!text || externalReloadLockedRef.current || view.state.readOnly || view.compositionStarted) return false;
        const from = view.state.selection.main.to;
        if (standalone) {
          // A paper scope is a block. Keep its delimiters separate from the
          // surrounding paragraph without creating extra blank pages.
          const line = view.state.doc.lineAt(from);
          if (from > line.from && !text.startsWith("\n")) text = "\n" + text;
          if (from < line.to && !text.endsWith("\n")) text += "\n";
        }
        const insert = view.state.toText(text);
        view.dispatch({
          changes: { from, insert },
          selection: EditorSelection.cursor(from + insert.length),
          annotations: isolateHistory.of("full"),
          scrollIntoView: true,
          userEvent: "input.help",
        });
        view.focus();
        return true;
      },
      openSearch: () => { openCodeMirrorSearch(view); },
      openReplace: () => { openCodeMirrorReplace(view); },
      replaceContent: (content) => {
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: content },
        });
      },
      setExternalReloadLocked: (locked) => {
        externalReloadLockedRef.current = locked;
      },
    };
    onEditorHandleChangeRef.current?.(handle);

    if (requestedLineSelection !== null && requestedLineSelection !== undefined) {
      applyRequestedLineSelection(view, requestedLineSelection);
    } else {
      emitCursorLine(view);
    }

    return () => {
      onEditorHandleChangeRef.current?.(null);
      editorRef.current = null;
      formatting.attach(null);
      view.destroy();
    };
  });

  useEffect(() => {
    const host = editorHostRef.current;
    if (host !== null) return mountEditor(host);
  }, []);

  useEffect(() => {
    const view = editorRef.current;
    if (view === null) {
      return;
    }
    const restore = previousPhrases.current !== phrases ? preserveSearchPanel(view) : undefined;
    previousPhrases.current = phrases;
    view.dispatch({ effects: StateEffect.reconfigure.of(extensions) });
    restore?.();
  }, [extensions, phrases]);

  useEffect(() => {
    const view = editorRef.current;
    if (view === null || appliedDocumentKeyRef.current === document.key) {
      return;
    }
    view.setState(EditorState.create({
      doc: document.content,
      extensions: extensionsRef.current,
    }));
    appliedDocumentKeyRef.current = document.key;
    lastSelectionRef.current = view.state.selection;
    formatting.attach(view);
    emitCursorLine(view);
  }, [document, emitCursorLine, formatting]);

  return (
    <div className="kmark-editor-column">
      {!mobile && !showMobileInputHelperBar ? <KmarkFormatToolbar showMarkdownToolbar={showMarkdownToolbar} currentDocumentFilePath={currentDocumentFilePath} formatting={formatting} onAssetInsert={onAssetInsert} /> : null}
      <div ref={editorHostRef} className="kmark-editor-host" />
      {showMobileInputHelperBar ? (
        <MobileInputHelperBar insertAdapter={mobileInsertAdapter}>
          <KmarkFormatToolbar showMarkdownToolbar={showMarkdownToolbar} currentDocumentFilePath={currentDocumentFilePath} formatting={formatting} onAssetInsert={onAssetInsert} mobile />
        </MobileInputHelperBar>
      ) : null}
    </div>
  );
}

export const DesktopMarkdownInput = memo(function DesktopMarkdownInput(props: DesktopMarkdownInputProps) {
  return <EditorShortcutBoundary><DesktopMarkdownInputComponent {...props} /></EditorShortcutBoundary>;
});

/** All ranges in one CodeMirror ChangeSet refer to its original document. */
function presenterLineChanges(transaction: Transaction): LineChanges {
  const changes: LineChanges = [];
  const before = transaction.startState.doc;
  transaction.changes.iterChanges((from, to, _fromB, _toB, inserted) => {
    const line = before.lineAt(from);
    const end = before.lineAt(to).number;
    if (line.number === end && inserted.lines === 1) return;
    // Inserting a newline inside a line leaves that line's first character in place.
    const offset = line.number === end && from > line.from ? 1 : 0;
    changes.push({ start: line.number + offset, end: end + offset, inserted: inserted.lines - 1 });
  });
  return changes.reverse();
}

function findSingleReplacement(current: string, next: string): {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
} {
  let prefix = 0;
  const prefixLimit = Math.min(current.length, next.length);
  while (prefix < prefixLimit && current.charCodeAt(prefix) === next.charCodeAt(prefix)) {
    prefix += 1;
  }
  if (prefix > 0 && isInsideSurrogatePair(current, prefix)) {
    prefix -= 1;
  }

  let currentSuffix = current.length;
  let nextSuffix = next.length;
  while (
    currentSuffix > prefix
    && nextSuffix > prefix
    && current.charCodeAt(currentSuffix - 1) === next.charCodeAt(nextSuffix - 1)
  ) {
    currentSuffix -= 1;
    nextSuffix -= 1;
  }
  if (isInsideSurrogatePair(current, currentSuffix)) {
    currentSuffix += 1;
    nextSuffix += 1;
  }

  return {
    from: prefix,
    to: currentSuffix,
    insert: next.slice(prefix, nextSuffix),
  };
}

function isInsideSurrogatePair(value: string, offset: number): boolean {
  if (offset <= 0 || offset >= value.length) {
    return false;
  }
  const previous = value.charCodeAt(offset - 1);
  const next = value.charCodeAt(offset);
  return previous >= 0xd800 && previous <= 0xdbff && next >= 0xdc00 && next <= 0xdfff;
}
