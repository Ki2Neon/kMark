mod code_blocks;
mod code_preferences;
mod format_history;
mod help;
mod kmark_format;
mod kmark_syntax;
pub mod presentation;
pub mod presenter_comments;
pub mod presenter_dock;
pub mod presenter_preferences;
mod templates;

use kmark_contract::{
    DesktopLayoutPreferencesPayload, EditorDocumentSnapshotPayload, EditorDraftPayload,
    EditorMutationAckPayload, EditorMutationBatchPayload, EditorPreferencesPayload,
    EditorStateActionPayload, EditorStateInput, EditorStatePayload, EditorStatsPayload,
    FinalizeGeneratedSvgRequestPayload, FinalizeGeneratedSvgResultPayload,
    FormatMarkdownTablesPayload, LineEndingPayload, PreviewPreferencesPayload, RecentFilePayload,
    RenderedPreviewPayload, SessionPreviewPayload, TableDiagnosticPayload, ThemePreferencesPayload,
};
use kmark_core::{
    create_localized_startup_editor_state, derive_editor_stats, ensure_markdown_file_name,
    finalize_generated_svg, format_markdown_tables, format_markdown_tables_in_line_ranges,
    normalize_plantuml_https_hosts, reduce_editor_state, render_markdown_preview_with_syntax,
    resolve_app_font_family, resolve_document_file_stem, resolve_edit_font_family,
    DesktopLayoutPreferences, EditorDocument, EditorMutationImpact, EditorPreferences, EditorState,
    EditorStateAction, GeneratedSvgPresentation, PreviewDisplayMode, PreviewPreferences,
    PreviewRenderCache, PreviewRenderChange, RecentFile, RecentFiles, StoredEdit,
    TableFormatLineRange, TableFormatOptions, ThemePreferences,
};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn check_web_release_json(body: &str) -> String {
    let result = serde_json::from_str::<kmark_contract::GitHubRelease>(body)
        .map(|release| release.compare(None))
        .unwrap_or(kmark_contract::UpdateCheckPayload::InvalidResponse);
    serde_json::to_string(&result).expect("release status contains only strings")
}

#[wasm_bindgen]
pub fn is_valid_kmark_value(name: &str, value: &str) -> bool {
    kmark_core::is_valid_kmark_value(name, value)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ThemePreferencesInput {
    app_theme_id: Option<String>,
    preview_theme_id: Option<String>,
    preview_uses_app_theme_colors: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DesktopLayoutPreferencesInput {
    desktop_split_ratio: Option<u32>,
    desktop_preview_width_px: Option<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EditorPreferencesInput {
    app_font_id: Option<String>,
    edit_font_id: Option<String>,
    system_font_size_px: Option<u32>,
    edit_font_size_px: Option<u32>,
    multi_cursor_modifier: Option<String>,
    completion_accept_key: Option<String>,
    show_markdown_toolbar: Option<bool>,
    line_wrapping_enabled: Option<bool>,
    table_line_wrapping_enabled: Option<bool>,
    underscore_underline: Option<bool>,
    double_underscore_underline: Option<bool>,
    show_line_numbers: Option<bool>,
    startup_edit_mode: Option<String>,
    startup_document_mode: Option<String>,
    memo_directory: Option<String>,
    #[serde(default)]
    shortcut_overrides: kmark_contract::ShortcutOverridesPayload,
    windows_startup_tray_resident_enabled: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TableFormatOptionsInput {
    infer_numeric_alignment: Option<bool>,
    min_separator_width: Option<usize>,
    tab_width: Option<usize>,
    preserve_line_ending: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TableFormatLineRangeInput {
    start_line: usize,
    end_line: usize,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PreviewPreferencesInput {
    preview_display_mode: Option<String>,
    is_preview_visible: Option<bool>,
    plantuml_https_hosts: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EditorDraftInput {
    file_name: Option<String>,
    content: Option<String>,
    file_path: Option<String>,
    saved_at: Option<u64>,
    line_ending: Option<LineEndingPayload>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecentFileInput {
    file_name: Option<String>,
    file_path: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WebEditorDocumentInput {
    #[serde(default)]
    preview_mirror: bool,
    content: String,
    revision: u64,
    is_dirty: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WebSessionPreviewRequest {
    revision: u64,
    base_revision: Option<u64>,
    file_path: Option<String>,
    syntax: Option<kmark_contract::MarkdownSyntaxPayload>,
}

#[wasm_bindgen]
pub struct WebEditorDocument {
    document: EditorDocument,
    preview_cache: Option<PreviewRenderCache>,
    preview_impact: Option<(u64, Option<EditorMutationImpact>)>,
}

#[wasm_bindgen]
impl WebEditorDocument {
    #[wasm_bindgen(constructor)]
    pub fn new(input_json: String) -> Result<WebEditorDocument, JsValue> {
        let input = serde_json::from_str::<WebEditorDocumentInput>(&input_json)
            .map_err(|error| JsValue::from_str(&format!("invalid_editor_document:{error}")))?;
        Ok(Self {
            // Mirrors must accept the exact offsets of the source session,
            // including any transient composition text during recovery.
            document: if input.preview_mirror {
                EditorDocument::from_external_text(&input.content, input.revision, input.is_dirty)
            } else {
                EditorDocument::open_markdown(&input.content, input.revision, input.is_dirty)
            },
            preview_cache: None,
            preview_impact: None,
        })
    }

    pub fn apply_mutation_batch_json(&mut self, batch_json: String) -> Result<String, JsValue> {
        let payload =
            serde_json::from_str::<EditorMutationBatchPayload>(&batch_json).map_err(|error| {
                JsValue::from_str(&format!("invalid_editor_mutation_batch:{error}"))
            })?;
        let batch = payload.into();
        let impact = self.document.single_change_impact(&batch);
        let ack = self
            .document
            .apply_mutation_batch(&batch)
            .map_err(|error| JsValue::from_str(&format!("{}:{error}", error.code())))?;
        if !ack.replayed {
            self.preview_impact = Some((ack.revision, impact));
        }
        Ok(stringify(&EditorMutationAckPayload::from(&ack)))
    }

    pub fn render_session_preview_json(&mut self, request_json: String) -> Result<String, JsValue> {
        let request = serde_json::from_str::<WebSessionPreviewRequest>(&request_json)
            .map_err(|error| JsValue::from_str(&format!("invalid_preview_request:{error}")))?;
        if self.document.revision() != request.revision {
            return Err(JsValue::from_str("preview_revision_gap"));
        }
        let syntax = request.syntax.map(Into::into).unwrap_or_default();
        let impact = self
            .preview_impact
            .as_ref()
            .filter(|(revision, _)| *revision == request.revision)
            .and_then(|(_, impact)| impact.as_ref());
        if let (Some(cache), Some(base_revision)) = (&mut self.preview_cache, request.base_revision)
        {
            if let Some(patch) = cache.patch_with_cached_assets_and_syntax(
                &self.document,
                impact,
                request.file_path.as_deref(),
                syntax,
            ) {
                if patch.base_revision == base_revision {
                    return Ok(stringify(&SessionPreviewPayload::from(
                        PreviewRenderChange::Patch(patch),
                    )));
                }
            }
        }
        let (cache, preview) = PreviewRenderCache::new_with_syntax(
            &self.document,
            request.file_path.as_deref(),
            &std::collections::HashMap::new(),
            syntax,
        );
        self.preview_cache = Some(cache);
        Ok(stringify(&SessionPreviewPayload::from(
            PreviewRenderChange::Full {
                revision: request.revision,
                preview,
            },
        )))
    }

    pub fn snapshot_json(&self) -> String {
        stringify(&EditorDocumentSnapshotPayload {
            revision: self.document.revision(),
            line_ending: self.document.line_ending().into(),
            content: self.document.canonical_text(),
            is_dirty: self.document.is_dirty(),
            document_length_utf16: self.document.len_utf16() as u64,
        })
    }

    pub fn mark_saved(&mut self) {
        self.document.mark_saved();
    }
}

#[wasm_bindgen]
pub fn render_markdown_preview_json(
    content: String,
    file_path: Option<String>,
    display_mode: String,
    underline: Option<bool>,
    double: Option<bool>,
    dummy_language: Option<String>,
) -> String {
    let syntax =
        kmark_core::MarkdownSyntax::new(underline.unwrap_or(true), double.unwrap_or(false))
            .with_dummy_language(dummy_language.as_deref().unwrap_or("ja"));
    let rendered_preview =
        render_markdown_preview_with_syntax(&content, file_path.as_deref(), syntax);
    let display_mode = PreviewDisplayMode::from_str(&display_mode).unwrap_or_default();
    stringify(&RenderedPreviewPayload::from_pages(
        display_mode,
        rendered_preview.pages,
        rendered_preview.default_page_style,
        rendered_preview.default_text_style,
    ))
}

#[wasm_bindgen]
pub fn normalize_plantuml_source(source: String) -> Result<String, JsValue> {
    kmark_core::normalize_plantuml_source(&source)
        .map_err(|error| JsValue::from_str(&format!("{}:{}", error.code(), error)))
}

#[wasm_bindgen]
pub fn finalize_generated_svg_json(request_input: String) -> Result<String, JsValue> {
    let request = serde_json::from_str::<FinalizeGeneratedSvgRequestPayload>(&request_input)
        .map_err(|error| JsValue::from_str(&format!("generated_svg_invalid_request:{error}")))?;
    let https_hosts = normalize_plantuml_https_hosts(&request.https_hosts)
        .map_err(|error| JsValue::from_str(&format!("generated_svg_invalid_hosts:{error}")))?;
    let presentation = GeneratedSvgPresentation {
        root_style: request.presentation.root_style,
        position: request.presentation.position,
    };
    let svg = finalize_generated_svg(
        &request.raw_svg,
        &request.render_id,
        &presentation,
        &https_hosts,
    )
    .map_err(|error| JsValue::from_str(&format!("{}:{error}", error.code())))?;

    Ok(stringify(&FinalizeGeneratedSvgResultPayload {
        revision: request.revision,
        render_id: request.render_id,
        svg,
    }))
}

#[wasm_bindgen]
pub fn normalize_theme_preferences_json(input: Option<String>) -> String {
    let payload = parse_json::<ThemePreferencesInput>(input);
    let theme_preferences = ThemePreferences::new(
        payload
            .as_ref()
            .and_then(|value| value.app_theme_id.as_deref()),
        payload
            .as_ref()
            .and_then(|value| value.preview_theme_id.as_deref()),
        payload
            .as_ref()
            .and_then(|value| value.preview_uses_app_theme_colors),
    );
    stringify(&ThemePreferencesPayload::from(&theme_preferences))
}

#[wasm_bindgen]
pub fn normalize_desktop_layout_preferences_json(input: Option<String>) -> String {
    let payload = parse_json::<DesktopLayoutPreferencesInput>(input);
    let desktop_layout_preferences = DesktopLayoutPreferences::new(
        payload.as_ref().and_then(|value| value.desktop_split_ratio),
        payload.and_then(|value| value.desktop_preview_width_px),
    );
    stringify(&DesktopLayoutPreferencesPayload::from(
        &desktop_layout_preferences,
    ))
}

#[wasm_bindgen]
pub fn normalize_editor_preferences_json(input: Option<String>, mac: Option<bool>) -> String {
    let payload = parse_json::<EditorPreferencesInput>(input);
    let editor_preferences = EditorPreferences::new(
        payload
            .as_ref()
            .and_then(|value| value.app_font_id.as_deref()),
        payload
            .as_ref()
            .and_then(|value| value.edit_font_id.as_deref()),
        payload.as_ref().and_then(|value| value.system_font_size_px),
        payload.as_ref().and_then(|value| value.edit_font_size_px),
        payload
            .as_ref()
            .and_then(|value| value.multi_cursor_modifier.as_deref()),
        payload
            .as_ref()
            .and_then(|value| value.line_wrapping_enabled),
        payload.as_ref().and_then(|value| value.show_line_numbers),
        payload
            .as_ref()
            .and_then(|value| value.startup_edit_mode.as_deref()),
        payload
            .as_ref()
            .and_then(|value| value.windows_startup_tray_resident_enabled),
    )
    .with_completion_accept_key(
        payload
            .as_ref()
            .and_then(|p| p.completion_accept_key.as_deref()),
    )
    .with_markdown_toolbar(payload.as_ref().and_then(|p| p.show_markdown_toolbar))
    .with_table_line_wrapping(payload.as_ref().and_then(|p| p.table_line_wrapping_enabled))
    .with_underscore_preferences(
        payload
            .as_ref()
            .and_then(|value| value.underscore_underline),
        payload
            .as_ref()
            .and_then(|value| value.double_underscore_underline),
    )
    .with_memo_preferences(
        payload
            .as_ref()
            .and_then(|value| value.startup_document_mode.as_deref()),
        payload
            .as_ref()
            .and_then(|value| value.memo_directory.as_deref()),
    )
    .with_shortcut_overrides(
        &payload
            .map(|value| value.shortcut_overrides.bindings)
            .unwrap_or_default(),
        mac.unwrap_or(false),
    );
    stringify(&EditorPreferencesPayload::from(&editor_preferences))
}

#[wasm_bindgen]
pub fn fixed_ascii_advances(advances: &[u32]) -> bool {
    kmark_core::fixed_ascii_advances(advances)
}

#[wasm_bindgen]
pub fn edit_width_sample() -> String {
    kmark_core::table_format::edit_width_sample()
}

#[wasm_bindgen]
pub fn create_startup_editor_state_json(
    startup_edit_mode: Option<String>,
    stored_edit_input: Option<String>,
    language: Option<String>,
) -> String {
    let payload = parse_json::<EditorDraftInput>(stored_edit_input);
    let stored_edit = payload.and_then(|value| {
        let file_name = value.file_name?;
        let content = value.content?;
        Some(StoredEdit::new_with_line_ending(
            file_name,
            content,
            value.file_path,
            value.saved_at,
            value.line_ending.unwrap_or_default().into(),
        ))
    });
    let editor_state = create_localized_startup_editor_state(
        startup_edit_mode
            .as_deref()
            .and_then(kmark_core::StartupEditMode::from_str)
            .unwrap_or_default(),
        stored_edit.as_ref(),
        language.as_deref().unwrap_or("ja"),
    );
    stringify(&EditorStatePayload::from(&editor_state))
}

#[wasm_bindgen]
pub fn reduce_editor_state_json(current_state_input: String, action_input: String) -> String {
    let current_state = EditorState::from(
        parse_json::<EditorStateInput>(Some(current_state_input)).unwrap_or_default(),
    );
    let action = parse_json::<EditorStateActionPayload>(Some(action_input))
        .map(EditorStateAction::from)
        .unwrap_or(EditorStateAction::BootstrapLoaded(current_state.clone()));
    let next_state = reduce_editor_state(&current_state, &action);

    stringify(&EditorStatePayload::from(&next_state))
}

#[wasm_bindgen]
pub fn large_markdown_open_warning_bytes() -> u32 {
    kmark_core::LARGE_MARKDOWN_OPEN_WARNING_BYTES
}

#[wasm_bindgen]
pub fn normalize_markdown_file_name_json(file_name: String) -> String {
    ensure_markdown_file_name(&file_name)
}

#[wasm_bindgen]
pub fn resolve_document_file_stem_json(file_name: String) -> String {
    resolve_document_file_stem(&file_name)
}

#[wasm_bindgen]
pub fn resolve_app_font_family_json(app_font_id: String) -> String {
    resolve_app_font_family(&app_font_id)
}

#[wasm_bindgen]
pub fn resolve_edit_font_family_json(edit_font_id: String) -> String {
    resolve_edit_font_family(&edit_font_id)
}

#[wasm_bindgen]
pub fn derive_editor_stats_json(content: String) -> String {
    let editor_stats = derive_editor_stats(&content);
    stringify(&EditorStatsPayload::from(&editor_stats))
}

#[wasm_bindgen]
pub fn format_markdown_tables_json(content: String, options_input: Option<String>) -> String {
    let options = parse_json::<TableFormatOptionsInput>(options_input)
        .map(TableFormatOptions::from)
        .unwrap_or_default();
    let result = format_markdown_tables(&content, options);

    stringify_format_result(result)
}

#[wasm_bindgen]
pub fn format_markdown_tables_in_line_ranges_json(
    content: String,
    line_ranges_input: String,
    options_input: Option<String>,
) -> String {
    let line_ranges = parse_json::<Vec<TableFormatLineRangeInput>>(Some(line_ranges_input))
        .unwrap_or_default()
        .into_iter()
        .map(TableFormatLineRange::from)
        .collect::<Vec<_>>();
    let options = parse_json::<TableFormatOptionsInput>(options_input)
        .map(TableFormatOptions::from)
        .unwrap_or_default();
    let result = format_markdown_tables_in_line_ranges(&content, &line_ranges, options);

    stringify_format_result(result)
}

fn stringify_format_result(result: kmark_core::FormatResult) -> String {
    stringify(&FormatMarkdownTablesPayload {
        text: result.text,
        diagnostics: result
            .diagnostics
            .iter()
            .map(TableDiagnosticPayload::from)
            .collect(),
    })
}

#[wasm_bindgen]
pub fn normalize_preview_preferences_json(input: Option<String>) -> String {
    let payload = parse_json::<PreviewPreferencesInput>(input);
    let preview_preferences = PreviewPreferences::new(
        payload
            .as_ref()
            .and_then(|value| value.preview_display_mode.as_deref()),
        payload.as_ref().and_then(|value| value.is_preview_visible),
        payload
            .as_ref()
            .and_then(|value| value.plantuml_https_hosts.as_deref()),
    );
    stringify(&PreviewPreferencesPayload::from(&preview_preferences))
}

#[wasm_bindgen]
pub fn normalize_editor_draft_json(input: Option<String>) -> Option<String> {
    let payload = parse_json::<EditorDraftInput>(input)?;
    let file_name = payload.file_name?;
    let content = payload.content?;
    let stored_edit = StoredEdit::new_with_line_ending(
        file_name,
        content,
        payload.file_path,
        payload.saved_at,
        payload.line_ending.unwrap_or_default().into(),
    );
    Some(stringify(&EditorDraftPayload::from(&stored_edit)))
}

#[wasm_bindgen]
pub fn normalize_recent_files_json(input: Option<String>) -> String {
    let recent_files = RecentFiles::new(
        parse_json::<Vec<RecentFileInput>>(input)
            .unwrap_or_default()
            .into_iter()
            .filter_map(recent_file_from_input),
    );

    stringify_recent_files(&recent_files)
}

#[wasm_bindgen]
pub fn record_recent_file_json(current_input: Option<String>, recent_file_input: String) -> String {
    let recent_files = RecentFiles::new(
        parse_json::<Vec<RecentFileInput>>(current_input)
            .unwrap_or_default()
            .into_iter()
            .filter_map(recent_file_from_input),
    );
    let recent_file =
        parse_json::<RecentFileInput>(Some(recent_file_input)).and_then(recent_file_from_input);

    match recent_file {
        Some(recent_file) => stringify_recent_files(&recent_files.record(recent_file)),
        None => stringify_recent_files(&recent_files),
    }
}

fn parse_json<T: for<'de> Deserialize<'de>>(input: Option<String>) -> Option<T> {
    let text = input?;

    if text.trim().is_empty() {
        return None;
    }

    serde_json::from_str(&text).ok()
}

fn stringify<T: Serialize>(value: &T) -> String {
    serde_json::to_string(value).expect("json serialization failed")
}

fn stringify_recent_files(recent_files: &RecentFiles) -> String {
    stringify(
        &recent_files
            .files()
            .iter()
            .map(RecentFilePayload::from)
            .collect::<Vec<_>>(),
    )
}

fn recent_file_from_input(input: RecentFileInput) -> Option<RecentFile> {
    RecentFile::new(input.file_name.unwrap_or_default(), input.file_path?)
}

impl From<TableFormatOptionsInput> for TableFormatOptions {
    fn from(input: TableFormatOptionsInput) -> Self {
        let default_options = TableFormatOptions::default();

        Self {
            infer_numeric_alignment: input
                .infer_numeric_alignment
                .unwrap_or(default_options.infer_numeric_alignment),
            min_separator_width: input
                .min_separator_width
                .unwrap_or(default_options.min_separator_width),
            tab_width: input.tab_width.unwrap_or(default_options.tab_width),
            preserve_line_ending: input
                .preserve_line_ending
                .unwrap_or(default_options.preserve_line_ending),
        }
    }
}

impl From<TableFormatLineRangeInput> for TableFormatLineRange {
    fn from(input: TableFormatLineRangeInput) -> Self {
        Self {
            start_line: input.start_line,
            end_line: input.end_line,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        finalize_generated_svg_json, format_markdown_tables_in_line_ranges_json,
        format_markdown_tables_json, normalize_plantuml_source, render_markdown_preview_json,
        FinalizeGeneratedSvgResultPayload, FormatMarkdownTablesPayload,
    };

    #[test]
    fn editor_syntax_and_font_round_trip_with_old_preferences() {
        let normalize = |source: &str| {
            let json = super::normalize_editor_preferences_json(Some(source.to_owned()), None);
            serde_json::from_str::<kmark_contract::EditorPreferencesPayload>(&json).unwrap()
        };
        let defaults = normalize("{}");
        assert_eq!(defaults.edit_font_id, "monospace");
        assert!(defaults.line_wrapping_enabled);
        assert!(!defaults.table_line_wrapping_enabled);
        assert!(defaults.underscore_underline);
        assert!(!defaults.double_underscore_underline);
        assert!(defaults.show_markdown_toolbar);
        assert_eq!(defaults.completion_accept_key, "enter");
        let saved = normalize(
            r#"{"completionAcceptKey":"tab","showMarkdownToolbar":false,"lineWrappingEnabled":false,"tableLineWrappingEnabled":true}"#,
        );
        assert!(!saved.line_wrapping_enabled);
        assert!(saved.table_line_wrapping_enabled);
        assert_eq!(saved.completion_accept_key, "tab");
        assert!(!saved.show_markdown_toolbar);
        let restored = kmark_core::EditorPreferences::from(saved.clone());
        assert_eq!(
            kmark_contract::EditorPreferencesPayload::from(&restored),
            saved
        );
        assert_eq!(
            normalize(r#"{"completionAcceptKey":"enter"}"#).completion_accept_key,
            "enter"
        );
        assert_eq!(
            normalize(r#"{"completionAcceptKey":"other"}"#).completion_accept_key,
            "enter"
        );
        let legacy = normalize(r#"{"editFontId":"Iosevka Term"}"#);
        assert_eq!(legacy.edit_font_id, "Iosevka Term");
        assert!(legacy.underscore_underline);
        let stored = normalize(r#"{"underscoreUnderline":false,"doubleUnderscoreUnderline":true}"#);
        assert!(!stored.underscore_underline);
        assert!(stored.double_underscore_underline);
        let state = kmark_core::EditorPreferences::from(stored.clone());
        assert!(!state.markdown_syntax().double_underscore_underline);
        assert_eq!(
            kmark_contract::EditorPreferencesPayload::from(&state),
            stored
        );
    }

    #[test]
    fn shortcut_preferences_handle_legacy_memo_and_corrupt_bindings() {
        let normalize = |json: &str, mac| {
            let raw = super::normalize_editor_preferences_json(Some(json.to_owned()), Some(mac));
            serde_json::from_str::<serde_json::Value>(&raw).unwrap()
        };
        for legacy in [
            r#"{}"#,
            r#"{"shortcutOverrides":null}"#,
            r#"{"shortcutOverrides":[]}"#,
        ] {
            assert_eq!(
                normalize(legacy, false)["shortcutOverrides"],
                serde_json::json!({})
            );
        }
        let raw = r#"{
            "startupDocumentMode":"memo","memoDirectory":"/local/memos","editFontSizePx":18,
            "shortcutOverrides":{
                "file.open":[23],"format.bold":[],"format.styles":["Mod+B","Ctrl+S"],
                "file.folder":"invalid","missing":["F7"]
            }
        }"#;
        let desktop = normalize(raw, false);
        assert_eq!(desktop["startupDocumentMode"], "memo");
        assert_eq!(desktop["memoDirectory"], "/local/memos");
        assert_eq!(desktop["editFontSizePx"], 18);
        assert_eq!(
            desktop["shortcutOverrides"],
            serde_json::json!({"format.bold":[],"format.styles":["Mod+B"]})
        );
        assert_eq!(
            normalize(raw, true)["shortcutOverrides"]["format.styles"],
            serde_json::json!(["Mod+B", "Ctrl+S"])
        );
        assert_eq!(normalize(&desktop.to_string(), false), desktop);
        let payload: kmark_contract::EditorPreferencesPayload =
            serde_json::from_value(desktop).unwrap();
        let state = kmark_core::EditorPreferences::from(payload.clone());
        assert_eq!(
            kmark_contract::EditorPreferencesPayload::from(&state),
            payload
        );
    }

    #[test]
    fn wasm_render_output_matches_core_renderer() {
        let markdown = "| Left | Right |\n| :--- | ----: |\n| ~~a~~ | [x] |\n\n- [x] done\n\nNote[^alpha].\n\n[^alpha]: Footnote";
        let core_output = kmark_core::render_markdown_preview(markdown);
        let wasm_output = serde_json::from_str::<kmark_contract::RenderedPreviewPayload>(
            &render_markdown_preview_json(
                markdown.to_owned(),
                None,
                "standard".to_owned(),
                None,
                None,
                None,
            ),
        )
        .expect("wasm render payload parse failed");

        let kmark_contract::RenderedPreviewPayload::Standard { html, .. } = wasm_output else {
            panic!("expected standard payload");
        };
        assert_eq!(
            html,
            core_output
                .pages
                .iter()
                .map(|page| page.html.as_str())
                .collect::<String>()
        );
    }

    #[test]
    fn wasm_table_formatter_returns_core_format_result() {
        let output = serde_json::from_str::<FormatMarkdownTablesPayload>(
            &format_markdown_tables_json("|名前|年齢|\n|-|-|\n|山田|20|".to_owned(), None),
        )
        .expect("wasm table format payload parse failed");

        assert_eq!(
            output.text,
            "| 名前 | 年齢 |\n| ---- | ---: |\n| 山田 |   20 |"
        );
        assert!(output.diagnostics.is_empty());
    }

    #[test]
    fn wasm_table_formatter_can_limit_target_line_ranges() {
        let output = serde_json::from_str::<FormatMarkdownTablesPayload>(
            &format_markdown_tables_in_line_ranges_json(
                "|a|b|\n|-|-|\n|x|y|\n\n|c|d|\n|-|-|\n|1|2|".to_owned(),
                r#"[{"startLine":5,"endLine":5}]"#.to_owned(),
                None,
            ),
        )
        .expect("wasm table format payload parse failed");

        assert_eq!(
            output.text,
            "|a|b|\n|-|-|\n|x|y|\n\n|    c |    d |\n| ---: | ---: |\n|    1 |    2 |"
        );
        assert!(output.diagnostics.is_empty());
    }

    #[test]
    fn wasm_plantuml_normalization_and_svg_finalizer_match_boundary_contracts() {
        let source =
            normalize_plantuml_source(" \n@startuml\nAlice -> Bob\n@enduml\n\n".to_owned())
                .expect("PlantUML normalization failed");
        assert_eq!(source, "@startuml\nAlice -> Bob\n@enduml\n");

        let finalized = serde_json::from_str::<FinalizeGeneratedSvgResultPayload>(
            &finalize_generated_svg_json(
                r#"{"revision":7,"renderId":"wasm-7","rawSvg":"<svg><text>ok</text></svg>","presentation":{"rootStyle":"width:100px;","position":"center"},"httpsHosts":[]}"#.to_owned(),
            )
            .expect("SVG finalization failed"),
        )
        .expect("SVG finalizer payload parse failed");
        assert_eq!(finalized.revision, 7);
        assert!(finalized.svg.contains("width:100px"));
        assert!(finalized.svg.contains("role=\"img\""));
    }
}
