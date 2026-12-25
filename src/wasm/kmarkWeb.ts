import { type PreviewDisplayMode } from "../domain/preview";
import type { MarkdownSyntaxPayload, UpdateCheckPayload } from "../contracts/generated";
import {
  type EditorDocumentSnapshotPayload,
  type EditorMutationAckPayload,
  type EditorMutationBatchPayload,
  type FormatMarkdownTablesPayload as GeneratedFormatMarkdownTablesPayload,
  type FinalizeGeneratedSvgRequestPayload,
  type FinalizeGeneratedSvgResultPayload,
  type RenderedPreviewPayload,
  type SessionPreviewPayload,
  type SourceRangePayload as GeneratedSourceRangePayload,
  type TableDiagnosticKindPayload,
  type TableDiagnosticPayload as GeneratedTableDiagnosticPayload,
} from "../contracts/generated";
import { type RecentFile } from "../domain/recentFiles";
import { bindKmarkRatioWarnings, bindKmarkValueValidator } from "../features/kmark-completion/schema/kmarkValueValidator";
import { bindKmarkParser } from "../domain/kmarkScopeSyntax";

type KmarkWebModule = typeof import("./pkg/kmark_web");

let loadedModule: KmarkWebModule | null = null;
let pendingModule: Promise<KmarkWebModule> | null = null;

/** CodeMirror may mount while the shared WASM module is still initializing. */
export function codeBlocksJsonWithWasmSync(markdown: string): string | undefined {
  return loadedModule?.code_blocks_json(markdown);
}

export function codeLanguageDefaultsJsonWithWasmSync(languageId: string): string | undefined {
  return loadedModule?.code_language_defaults_json(languageId);
}

// Keep one immutable source index per active editor. A caret move sends only ranges.
let formatIndex: {
  source: string;
  syntax?: MarkdownSyntaxPayload;
  index: InstanceType<KmarkWebModule["WebKmarkFormat"]>;
} | null = null;

function getFormatIndex(source: string, syntax?: MarkdownSyntaxPayload) {
  if (formatIndex?.source !== source
    || formatIndex.syntax?.underscoreUnderline !== syntax?.underscoreUnderline
    || formatIndex.syntax?.doubleUnderscoreUnderline !== syntax?.doubleUnderscoreUnderline) {
    const { WebKmarkFormat } = loadKmarkWebModuleSync();
    const index = syntax
      ? WebKmarkFormat.with_syntax(source, syntax.underscoreUnderline, syntax.doubleUnderscoreUnderline)
      : new WebKmarkFormat(source);
    formatIndex?.index.free();
    formatIndex = { source, syntax, index };
  }
  return formatIndex.index;
}

export function kmarkFormatWithWasmSync(source: string, request: string, syntax?: MarkdownSyntaxPayload): string {
  return getFormatIndex(source, syntax).query(request);
}

export function legacyItalicCountWithWasmSync(source: string, syntax?: MarkdownSyntaxPayload): number {
  return getFormatIndex(source, syntax).legacy_italic_count();
}

export function emphasisSpansWithWasmSync(source: string, syntax?: MarkdownSyntaxPayload) {
  return parseJsonPayload<readonly [number, number, "italic" | "bold" | "underline"][]>(
    getFormatIndex(source, syntax).emphasis_spans_json(),
  );
}

export type EditTableLayout = readonly [
  columns: readonly (readonly [width: number, alignment: "default" | "left" | "center" | "right"])[],
  rows: readonly (readonly [
    lineStart: number, firstBoundary: number, pipes: readonly number[], tabs: readonly [position: number, width: number][],
  ])[],
];

export function editTablesWithWasmSync(source: string, syntax?: MarkdownSyntaxPayload) {
  return parseJsonPayload<readonly EditTableLayout[]>(getFormatIndex(source, syntax).edit_tables_json());
}

export function editTablePaddingWithWasmSync(columns: number, distances: Float64Array) {
  loadKmarkWebModuleSync().edit_table_padding(columns, distances);
}

export function fixedAsciiAdvancesWithWasmSync(advances: Uint32Array) {
  return loadKmarkWebModuleSync().fixed_ascii_advances(advances);
}

export function editWidthSampleWithWasmSync() {
  return loadKmarkWebModuleSync().edit_width_sample();
}

export type RenderedMarkdownPreviewPayload = Readonly<RenderedPreviewPayload>;

export type TableFormatOptionsPayload = {
  readonly inferNumericAlignment?: boolean;
  readonly minSeparatorWidth?: number;
  readonly tabWidth?: number;
  readonly preserveLineEnding?: boolean;
};

export type TableFormatLineRangePayload = {
  readonly startLine: number;
  readonly endLine: number;
};

export type TableDiagnosticKind = TableDiagnosticKindPayload;
export type SourceRangePayload = Readonly<GeneratedSourceRangePayload>;
export type TableDiagnosticPayload = Readonly<GeneratedTableDiagnosticPayload>;
export type FormatMarkdownTablesPayload = Readonly<GeneratedFormatMarkdownTablesPayload>;

export function parseJsonPayload<T>(json: string): T {
  return JSON.parse(json) as T;
}

export type WebEditorDocumentHandle = InstanceType<KmarkWebModule["WebEditorDocument"]>;

export function syncMarkdownTablesWithWasmSync(
  markdown: string, ranges: readonly TableFormatLineRangePayload[], onInsert: boolean,
): string {
  return loadKmarkWebModuleSync().sync_markdown_tables_json(markdown, JSON.stringify(ranges), onInsert);
}

export function syncMarkdownListsWithWasmSync(markdown: string): string {
  return loadKmarkWebModuleSync().sync_markdown_lists_json(markdown);
}

export async function createWebEditorDocument(input: {
  readonly previewMirror?: boolean;
  readonly content: string;
  readonly revision: number;
  readonly isDirty: boolean;
}): Promise<WebEditorDocumentHandle> {
  await initializeKmarkWeb();
  return new (loadKmarkWebModuleSync().WebEditorDocument)(JSON.stringify(input));
}

export function applyWebEditorMutationBatch(
  document: WebEditorDocumentHandle,
  batch: EditorMutationBatchPayload,
): EditorMutationAckPayload {
  return parseJsonPayload<EditorMutationAckPayload>(
    document.apply_mutation_batch_json(JSON.stringify(batch)),
  );
}

export function renderWebSessionPreview(
  document: WebEditorDocumentHandle,
  request: {
    readonly syntax?: MarkdownSyntaxPayload;
    readonly revision: number;
    readonly baseRevision: number | null;
    readonly filePath: string | null;
  },
): SessionPreviewPayload {
  return parseJsonPayload<SessionPreviewPayload>(
    document.render_session_preview_json(JSON.stringify(request)),
  );
}

export function snapshotWebEditorDocument(
  document: WebEditorDocumentHandle,
): EditorDocumentSnapshotPayload {
  return parseJsonPayload<EditorDocumentSnapshotPayload>(document.snapshot_json());
}

export function markWebEditorDocumentSaved(document: WebEditorDocumentHandle): void {
  document.mark_saved();
}

export function createHelpIndex(json: string) {
  const { WebHelpIndex } = loadKmarkWebModuleSync();
  return new WebHelpIndex(json);
}

export function checkWebRelease(body: string): UpdateCheckPayload {
  return parseJsonPayload<UpdateCheckPayload>(loadKmarkWebModuleSync().check_web_release_json(body));
}

export async function createTemplateLibrary() {
  await initializeKmarkWeb();
  return new (loadKmarkWebModuleSync().WebTemplates)();
}

export function loadKmarkWebModuleSync(): KmarkWebModule {
  if (loadedModule === null) {
    throw new Error("kmark wasm module is not initialized");
  }

  return loadedModule;
}

export function parseCustomGrammarWithWasmSync(text: string): string {
  return loadKmarkWebModuleSync().parse_custom_grammar_json(text);
}

export function normalizeCodePreferencesWithWasmSync(text: string): string {
  return loadKmarkWebModuleSync().normalize_code_preferences_json(text);
}

export function isKmarkWebInitialized(): boolean {
  return loadedModule !== null;
}

export async function initializeKmarkWeb(): Promise<void> {
  if (loadedModule !== null) {
    return;
  }

  if (pendingModule === null) {
    pendingModule = import("./pkg/kmark_web").then(async (module) => {
      await module.default();
      bindKmarkValueValidator(module.is_valid_kmark_value);
      bindKmarkRatioWarnings(kmarkFormatWithWasmSync);
      bindKmarkParser(module.kmark_parse_directive_json);
      loadedModule = module;
      return module;
    });
  }

  try {
    await pendingModule;
  } catch (error) {
    pendingModule = null;
    throw error;
  }
}

export async function renderMarkdownPreviewWithWasm(
  content: string,
  filePath?: string | null,
  displayMode: PreviewDisplayMode = "standard",
  syntax?: MarkdownSyntaxPayload,
): Promise<RenderedMarkdownPreviewPayload> {
  await initializeKmarkWeb();
  return parseJsonPayload<RenderedMarkdownPreviewPayload>(
    loadKmarkWebModuleSync().render_markdown_preview_json(
      content, filePath ?? null, displayMode, syntax?.underscoreUnderline, syntax?.doubleUnderscoreUnderline,
      syntax?.dummyLanguage,
    ),
  );
}

export async function normalizePlantUmlSourceWithWasm(source: string): Promise<string> {
  await initializeKmarkWeb();
  return loadKmarkWebModuleSync().normalize_plantuml_source(source);
}

export async function finalizeGeneratedSvgWithWasm(
  request: FinalizeGeneratedSvgRequestPayload,
): Promise<FinalizeGeneratedSvgResultPayload> {
  await initializeKmarkWeb();
  return parseJsonPayload<FinalizeGeneratedSvgResultPayload>(
    loadKmarkWebModuleSync().finalize_generated_svg_json(
      JSON.stringify(request),
    ),
  );
}

export function normalizeThemePreferencesJsonWithWasmSync(input: string | null): string {
  return loadKmarkWebModuleSync().normalize_theme_preferences_json(input);
}

export async function normalizeThemePreferencesWithWasm(input: string | null): Promise<string> {
  await initializeKmarkWeb();
  return normalizeThemePreferencesJsonWithWasmSync(input);
}

export function normalizeEditorPreferencesJsonWithWasmSync(input: string | null): string {
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.platform);
  return loadKmarkWebModuleSync().normalize_editor_preferences_json(input, mac);
}

export async function normalizeEditorPreferencesWithWasm(input: string | null): Promise<string> {
  await initializeKmarkWeb();
  return normalizeEditorPreferencesJsonWithWasmSync(input);
}

export function normalizeDesktopLayoutPreferencesJsonWithWasmSync(input: string | null): string {
  return loadKmarkWebModuleSync().normalize_desktop_layout_preferences_json(input);
}

export async function normalizeDesktopLayoutPreferencesWithWasm(input: string | null): Promise<string> {
  await initializeKmarkWeb();
  return normalizeDesktopLayoutPreferencesJsonWithWasmSync(input);
}

export function normalizePreviewPreferencesJsonWithWasmSync(input: string | null): string {
  return loadKmarkWebModuleSync().normalize_preview_preferences_json(input);
}

export async function normalizePreviewPreferencesWithWasm(input: string | null): Promise<string> {
  await initializeKmarkWeb();
  return normalizePreviewPreferencesJsonWithWasmSync(input);
}

export function normalizeEditorDraftJsonWithWasmSync(input: string | null): string | null {
  return loadKmarkWebModuleSync().normalize_editor_draft_json(input) ?? null;
}

export async function normalizeEditorDraftWithWasm(input: string | null): Promise<string | null> {
  await initializeKmarkWeb();
  return normalizeEditorDraftJsonWithWasmSync(input);
}

export async function reduceFormatHistoryWithWasm(current: string | null, action: string): Promise<string> {
  await initializeKmarkWeb();
  return loadKmarkWebModuleSync().format_history_json(current, action);
}

export function normalizeRecentFilesJsonWithWasmSync(input: string | null): string {
  return loadKmarkWebModuleSync().normalize_recent_files_json(input);
}

export async function normalizeRecentFilesWithWasm(input: string | null): Promise<string> {
  await initializeKmarkWeb();
  return normalizeRecentFilesJsonWithWasmSync(input);
}

export function recordRecentFileJsonWithWasmSync(
  currentInput: string | null,
  recentFile: RecentFile,
): string {
  return loadKmarkWebModuleSync().record_recent_file_json(currentInput, JSON.stringify(recentFile));
}

export async function recordRecentFileWithWasm(
  currentInput: string | null,
  recentFile: RecentFile,
): Promise<string> {
  await initializeKmarkWeb();
  return recordRecentFileJsonWithWasmSync(currentInput, recentFile);
}

export function createStartupEditorStateJsonWithWasmSync(
  startupEditMode: string | null,
  storedEditJson: string | null,
  language: string,
): string {
  return loadKmarkWebModuleSync().create_startup_editor_state_json(startupEditMode, storedEditJson, language);
}

export function reduceEditorStateJsonWithWasmSync(
  currentStateJson: string,
  actionJson: string,
): string {
  return loadKmarkWebModuleSync().reduce_editor_state_json(currentStateJson, actionJson);
}

export function getLargeMarkdownOpenWarningBytes(): number {
  return loadKmarkWebModuleSync().large_markdown_open_warning_bytes();
}

export function normalizeMarkdownFileNameWithWasmSync(fileName: string): string {
  return loadKmarkWebModuleSync().normalize_markdown_file_name_json(fileName);
}

export function resolveDocumentFileStemWithWasmSync(fileName: string): string {
  return loadKmarkWebModuleSync().resolve_document_file_stem_json(fileName);
}

export function resolveAppFontFamilyWithWasmSync(appFontId: string): string {
  return loadKmarkWebModuleSync().resolve_app_font_family_json(appFontId);
}

export function resolveEditFontFamilyWithWasmSync(editFontId: string): string {
  return loadKmarkWebModuleSync().resolve_edit_font_family_json(editFontId);
}

export function deriveEditorStatsJsonWithWasmSync(content: string): string {
  return loadKmarkWebModuleSync().derive_editor_stats_json(content);
}

export function formatMarkdownTablesJsonWithWasmSync(
  content: string,
  options: TableFormatOptionsPayload | null,
): string {
  return loadKmarkWebModuleSync().format_markdown_tables_json(
    content,
    options === null ? null : JSON.stringify(options),
  );
}

export function formatMarkdownTablesInLineRangesJsonWithWasmSync(
  content: string,
  lineRanges: readonly TableFormatLineRangePayload[],
  options: TableFormatOptionsPayload | null,
): string {
  return loadKmarkWebModuleSync().format_markdown_tables_in_line_ranges_json(
    content,
    JSON.stringify(lineRanges),
    options === null ? null : JSON.stringify(options),
  );
}
