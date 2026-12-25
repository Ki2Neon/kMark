import { type EditorSessionAction } from "../../application/editorSession/editorSessionAction";
import type { KmarkFormatInput, KmarkFormatEdit, KmarkFormatInspection, KmarkFormatResult, RatioSource } from "../../domain/kmarkFormat";
import { emphasisSpansWithWasmSync, kmarkFormatWithWasmSync, legacyItalicCountWithWasmSync } from "../../wasm/kmarkWeb";
import {
  type EditorStateActionPayload,
  type EditorStatePayload,
} from "../../contracts/generated";
import { type StoredEdit, type EditorDocumentState, type EditorState, type EditorStats } from "../../domain/editor";
import { type EditorPreferences, type StartupEditMode } from "../../domain/editorPreferences";
import { type PreviewPreferences } from "../../domain/preview";
import { type ThemePreferences } from "../../domain/theme";
import {
  createStartupEditorStateJsonWithWasmSync,
  deriveEditorStatsJsonWithWasmSync,
  formatMarkdownTablesInLineRangesJsonWithWasmSync,
  formatMarkdownTablesJsonWithWasmSync,
  normalizeEditorPreferencesJsonWithWasmSync,
  normalizeMarkdownFileNameWithWasmSync,
  normalizePreviewPreferencesJsonWithWasmSync,
  normalizeThemePreferencesJsonWithWasmSync,
  parseJsonPayload,
  reduceEditorStateJsonWithWasmSync,
  resolveAppFontFamilyWithWasmSync,
  resolveEditFontFamilyWithWasmSync,
  syncMarkdownListsWithWasmSync,
  syncMarkdownTablesWithWasmSync,
  resolveDocumentFileStemWithWasmSync,
  type FormatMarkdownTablesPayload,
  type TableFormatLineRangePayload,
  type TableFormatOptionsPayload,
} from "../../wasm/kmarkWeb";

export function inspectKmarkFormat(input: KmarkFormatInput): KmarkFormatInspection {
  const { markdown, syntax, ...request } = input;
  return parseJsonPayload<KmarkFormatInspection>(kmarkFormatWithWasmSync(markdown, JSON.stringify(request), syntax));
}

export function syncMarkdownTables(
  markdown: string, ranges: readonly TableFormatLineRangePayload[], onInsert: boolean,
) {
  return parseJsonPayload<KmarkFormatResult["changes"]>(syncMarkdownTablesWithWasmSync(markdown, ranges, onInsert));
}

export function syncMarkdownLists(markdown: string) {
  return parseJsonPayload<KmarkFormatResult["changes"]>(syncMarkdownListsWithWasmSync(markdown));
}

export function ratioDefaultAt(markdown: string, offset: number): string | null {
  return parseJsonPayload<string | null>(kmarkFormatWithWasmSync(markdown, JSON.stringify({
    action: "ratioDefault", ranges: [{anchor: offset, head: offset}], mainIndex: 0,
  })));
}

type RatioInput = Pick<KmarkFormatInput, "markdown" | "syntax">;
export function ratioSources({ markdown, syntax }: RatioInput) {
  return parseJsonPayload<RatioSource[]>(kmarkFormatWithWasmSync(markdown, JSON.stringify({
    action: "ratioSources", ranges: [], mainIndex: 0,
  }), syntax));
}

export function syncRatios({ markdown, syntax }: RatioInput, sources: readonly RatioSource[]) {
  return parseJsonPayload<{ changes: KmarkFormatResult["changes"]; pending: number[] }>(
    kmarkFormatWithWasmSync(markdown, JSON.stringify({ action: "syncRatios", ranges: [], mainIndex: 0, sources }), syntax),
  );
}

export function insertRatio(
  kind: "table" | "row" | "column", rows: number, columns: number,
  value?: string, previous?: readonly [number, number],
): string {
  return parseJsonPayload<string>(kmarkFormatWithWasmSync("", JSON.stringify({
    action: "insertRatio", ranges: [], mainIndex: 0, grid: {kind, rows, columns, value, previous},
  })));
}

export function legacyItalicCount({ markdown, syntax }: KmarkFormatInput): number {
  return legacyItalicCountWithWasmSync(markdown, syntax);
}

export function emphasisSpans({ markdown, syntax }: KmarkFormatInput) {
  return emphasisSpansWithWasmSync(markdown, syntax);
}

export function editKmarkFormat(input: KmarkFormatEdit): KmarkFormatResult {
  const { markdown, syntax, ...request } = input;
  return parseJsonPayload<KmarkFormatResult>(kmarkFormatWithWasmSync(markdown, JSON.stringify(request), syntax));
}

export function createDefaultThemePreferences(): ThemePreferences {
  return parseJsonPayload<ThemePreferences>(normalizeThemePreferencesJsonWithWasmSync(null));
}

export function normalizeThemePreferences(themePreferences: ThemePreferences): ThemePreferences {
  return parseJsonPayload<ThemePreferences>(
    normalizeThemePreferencesJsonWithWasmSync(JSON.stringify(themePreferences)),
  );
}

export function createDefaultEditorPreferences(): EditorPreferences {
  return parseJsonPayload<EditorPreferences>(normalizeEditorPreferencesJsonWithWasmSync(null));
}

export function normalizeEditorPreferences(editorPreferences: EditorPreferences): EditorPreferences {
  return parseJsonPayload<EditorPreferences>(
    normalizeEditorPreferencesJsonWithWasmSync(JSON.stringify(editorPreferences)),
  );
}

export function createDefaultPreviewPreferences(): PreviewPreferences {
  return parseJsonPayload<PreviewPreferences>(normalizePreviewPreferencesJsonWithWasmSync(null));
}

export function normalizePreviewPreferences(previewPreferences: PreviewPreferences): PreviewPreferences {
  return parseJsonPayload<PreviewPreferences>(
    normalizePreviewPreferencesJsonWithWasmSync(JSON.stringify(previewPreferences)),
  );
}

export function createStartupEditorState(
  startupEditMode: StartupEditMode,
  storedEdit: StoredEdit | null,
  language = "ja",
): EditorDocumentState {
  return parseJsonPayload<EditorDocumentState>(
    createStartupEditorStateJsonWithWasmSync(
      startupEditMode,
      storedEdit === null ? null : JSON.stringify(storedEdit),
      language,
    ),
  );
}

export function reduceEditorState(state: EditorState, action: EditorSessionAction): EditorState {
  if (action.type === "editor/documentMutated" || action.type === "editor/documentDirtyResolved") {
    return { ...state, isDirty: action.type === "editor/documentMutated" ? true : action.isDirty, errorMessage: null };
  }
  const contractState: EditorStatePayload = { ...state, content: "" };
  const contractAction = toEditorStateActionPayload(action);
  const result = parseJsonPayload<EditorStatePayload>(
    reduceEditorStateJsonWithWasmSync(JSON.stringify(contractState), JSON.stringify(contractAction)),
  );
  return {
    fileName: result.fileName,
    filePath: result.filePath,
    isDirty: result.isDirty,
    lastSavedAt: result.lastSavedAt,
    errorMessage: result.errorMessage,
  };
}

function toEditorStateActionPayload(action: EditorSessionAction): EditorStateActionPayload {
  switch (action.type) {
    case "editor/bootstrapLoaded":
      return {
        type: action.type,
        state: {
          content: null,
          fileName: action.state.fileName,
          filePath: action.state.filePath,
          isDirty: action.state.isDirty,
          lastSavedAt: action.state.lastSavedAt,
          errorMessage: action.state.errorMessage,
        },
      };
    case "editor/documentLoaded":
    case "editor/documentReset":
    case "editor/saveSucceeded":
    case "editor/errorRaised":
    case "editor/errorCleared":
      return action;
    case "editor/documentMutated":
    case "editor/documentDirtyResolved":
      throw new Error("Editor document dirty actions must be reduced without WASM serialization");
  }
}

export function normalizeMarkdownFileName(fileName: string): string {
  return normalizeMarkdownFileNameWithWasmSync(fileName);
}

export function resolveDocumentFileStem(fileName: string): string {
  return resolveDocumentFileStemWithWasmSync(fileName);
}

export function deriveEditorStats(content: string): EditorStats {
  return parseJsonPayload<EditorStats>(deriveEditorStatsJsonWithWasmSync(content));
}

export function formatMarkdownTables(
  content: string,
  options: TableFormatOptionsPayload | null = null,
): FormatMarkdownTablesPayload {
  return parseJsonPayload<FormatMarkdownTablesPayload>(
    formatMarkdownTablesJsonWithWasmSync(content, options),
  );
}

export function formatMarkdownTablesInLineRanges(
  content: string,
  lineRanges: readonly TableFormatLineRangePayload[],
  options: TableFormatOptionsPayload | null = null,
): FormatMarkdownTablesPayload {
  return parseJsonPayload<FormatMarkdownTablesPayload>(
    formatMarkdownTablesInLineRangesJsonWithWasmSync(content, lineRanges, options),
  );
}

export function resolveAppFontFamily(appFontId: string): string {
  return resolveAppFontFamilyWithWasmSync(appFontId);
}

export function resolveEditFontFamily(editFontId: string): string {
  return resolveEditFontFamilyWithWasmSync(editFontId);
}
