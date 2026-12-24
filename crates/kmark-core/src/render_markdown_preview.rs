#[path = "kmark_block.rs"]
mod kmark_block;
use kmark_block::{BlockEvents, BlockIndex};

#[path = "kmark_format.rs"]
pub(crate) mod kmark_format;

#[path = "kmark_box_spacing.rs"]
mod kmark_box_spacing;
use kmark_box_spacing::BoxSpacing;

#[path = "kmark_ratio_render.rs"]
mod kmark_ratio_render;
use kmark_ratio_render::{RatioGrid, SlotPlacement};

#[path = "page_flow.rs"]
mod page_flow;
use page_flow::PageTextRun;

#[path = "render_markdown_preview_underline.rs"]
mod underline;
use underline::UnderlinePairs;

#[path = "presenter_comments.rs"]
mod presenter_comments;
pub use presenter_comments::presenter_comments;

#[path = "kmark_values.rs"]
mod kmark_values;
pub(crate) use kmark_values::accepts_kmark_value;

use std::{
    borrow::Cow,
    collections::{HashMap, HashSet},
    ops::Range,
    path::Path,
};

use pulldown_cmark::{
    Alignment, CodeBlockKind, CowStr, Event, HeadingLevel, LinkType, MetadataBlockKind, Options,
    Parser, Tag, TagEnd,
};
use ropey::Rope;

#[path = "model_asset.rs"]
mod model_asset;
use model_asset::{CachedModels, ModelAssets, ModelResolver};
pub use model_asset::{KmarkModelConvertOptions, KmarkModelReference, KmarkModelUpAxis};

use crate::{
    dummy::{Dummy, Language as DummyLanguage, INLINE_OBJECT},
    editor_document::{EditorDocument, EditorMutationImpact},
    kmark_ratio::Ratio,
    math_render::{render_math_html, MarkdownMathDisplay},
    table_format::{has_table_delimiter_pipe, split_table_cells},
    MarkdownSyntax,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RenderedMarkdownPreview {
    #[cfg(test)]
    pub html: String,
    #[cfg(test)]
    pub page_htmls: Vec<String>,
    pub pages: Vec<RenderedPage>,
    /// Maps each explicit source section to its rendered-page range. Empty source sections
    /// have an empty range; page-style directives may produce multiple pages per section.
    pub source_section_page_ranges: Vec<Range<usize>>,
    pub default_page_style: PageStyle,
    pub default_text_style: PreviewTextStyle,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KmarkModelAssetResolution {
    pub display_destination_url: Option<String>,
    pub error: Option<KmarkModelAssetError>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KmarkModelAssetError {
    pub title: String,
    pub details: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RenderedPage {
    pub html: String,
    pub page_style: PageStyle,
    pub text_style: PreviewTextStyle,
    pub page_number_config: PageNumberConfig,
    pub page_chrome_config: PageChromeConfig,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PageStyle {
    pub width: CssLength,
    pub height: CssLength,
    pub margin_top: CssLength,
    pub margin_right: CssLength,
    pub margin_bottom: CssLength,
    pub margin_left: CssLength,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PreviewTextStyle {
    pub font_size: CssLength,
    pub font_family: String,
    pub heading_font_family: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PageNumberConfig {
    pub position: PageNumberPosition,
    pub format: String,
    pub start: u32,
    pub reset: bool,
    pub count: bool,
    pub visible: bool,
    pub style: PageNumberStyle,
    pub font_size: CssLength,
    pub color: String,
    pub margin_top: CssLength,
    pub margin_bottom: CssLength,
    pub margin_left: CssLength,
    pub margin_right: CssLength,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PageChromeConfig {
    pub header: PageChromeRegionConfig,
    pub footer: PageChromeRegionConfig,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PageChromeRegionConfig {
    pub enabled: bool,
    pub left: Option<String>,
    pub center: Option<String>,
    pub right: Option<String>,
    pub opacity: String,
    pub offset: Option<CssLength>,
    pub border_size: Option<String>,
    pub border_color: Option<String>,
    pub border_style: Option<String>,
    pub font_size: Option<String>,
    pub font_family: Option<String>,
    pub font_color: Option<String>,
    pub padding: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PageNumberPosition {
    None,
    TopLeft,
    TopCenter,
    TopRight,
    BottomLeft,
    BottomCenter,
    BottomRight,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PageNumberStyle {
    Decimal,
    LowerRoman,
    UpperRoman,
    LowerAlpha,
    UpperAlpha,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CssLength {
    value: String,
}

struct MarkdownPageSegment {
    inherited: KmarkInheritedStyles,
    content: String,
    line_offset: usize,
    page_directive: PartialPageDirective,
    text_runs: Vec<PageTextRun>,
}

struct MarkdownPageSegments {
    segments: Vec<MarkdownPageSegment>,
    explicit_break_lines: Vec<usize>,
    source_section_page_ranges: Vec<Range<usize>>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum RenderTarget {
    Preview,
    Portable,
}

/// Document-wide render inputs shared by every source section. These must be refreshed
/// whenever an edit changes cross-section Markdown semantics.
struct PreviewDocumentContext {
    target: RenderTarget,
    syntax: MarkdownSyntax,
    headings: KmarkHeadingDocument,
    heading_numbers: KmarkHeadingNumberDocument,
    page_config: DocumentPageConfig,
}

struct PreviewRenderParts {
    context: PreviewDocumentContext,
    markdown_pages: MarkdownPageSegments,
    mermaid_start_indices: Vec<usize>,
    preview: RenderedMarkdownPreview,
}

impl PreviewDocumentContext {
    fn collect(content: &str, target: RenderTarget, syntax: MarkdownSyntax) -> Self {
        // A single parse keeps heading numbers, anchors and source offsets
        // identical, including when the preview cache checks a changed page.
        let preprocessed = preprocess_markdown_comments(content, 0);
        let events = collect_preprocessed_markdown_events(&preprocessed);
        Self {
            target,
            syntax,
            headings: collect_kmark_heading_document(&preprocessed, &events, syntax.dummy_language),
            heading_numbers: collect_kmark_heading_number_document(&preprocessed, events),
            page_config: DocumentPageConfig::default_config(),
        }
    }
}

/// Pure Rust preview cache. A patch is emitted only when cross-section output is proven
/// unchanged; every other edit rebuilds through the existing full renderer.
pub struct PreviewRenderCache {
    revision: u64,
    rope: Rope,
    sections: Vec<ExplicitSourceSection>,
    file_path: Option<String>,
    model_assets: HashMap<String, KmarkModelAssetResolution>,
    parts: PreviewRenderParts,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PreviewSectionPatch {
    pub base_revision: u64,
    pub revision: u64,
    pub section_index: usize,
    pub pages: Vec<RenderedPage>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PreviewRenderChange {
    Full {
        revision: u64,
        preview: RenderedMarkdownPreview,
    },
    Patch(PreviewSectionPatch),
}

impl PreviewRenderCache {
    pub fn revision(&self) -> u64 {
        self.revision
    }

    /// Syntax is part of the cache key even when the document revision is unchanged.
    pub fn syntax(&self) -> MarkdownSyntax {
        self.parts.context.syntax
    }

    pub fn new(
        document: &EditorDocument,
        file_path: Option<&str>,
        model_assets: &HashMap<String, KmarkModelAssetResolution>,
    ) -> (Self, RenderedMarkdownPreview) {
        Self::new_with_syntax(document, file_path, model_assets, MarkdownSyntax::default())
    }

    pub fn new_with_syntax(
        document: &EditorDocument,
        file_path: Option<&str>,
        model_assets: &HashMap<String, KmarkModelAssetResolution>,
        syntax: MarkdownSyntax,
    ) -> (Self, RenderedMarkdownPreview) {
        let parts = render_preview_parts(
            &document.canonical_text(),
            file_path,
            model_assets,
            RenderTarget::Preview,
            syntax,
        );
        Self::from_parts(document, file_path, parts, model_assets.clone())
    }

    /// Resolves external assets only for a full build. A successful local patch bypasses
    /// this callback and keeps the previous asset resolutions.
    pub fn with_asset_resolver<F>(
        document: &EditorDocument,
        file_path: Option<&str>,
        resolve_assets: F,
    ) -> (Self, RenderedMarkdownPreview)
    where
        F: Fn(Option<&str>, &KmarkModelReference) -> Option<KmarkModelAssetResolution>,
    {
        Self::with_asset_resolver_and_syntax(
            document,
            file_path,
            resolve_assets,
            MarkdownSyntax::default(),
        )
    }

    pub fn with_asset_resolver_and_syntax<F>(
        document: &EditorDocument,
        file_path: Option<&str>,
        resolve_assets: F,
        syntax: MarkdownSyntax,
    ) -> (Self, RenderedMarkdownPreview)
    where
        F: Fn(Option<&str>, &KmarkModelReference) -> Option<KmarkModelAssetResolution>,
    {
        let content = document.canonical_text();
        let resolver = ModelResolver::new(|reference| resolve_assets(file_path, reference));
        let parts = render_preview_parts(
            &content,
            file_path,
            &resolver,
            RenderTarget::Preview,
            syntax,
        );
        Self::from_parts(document, file_path, parts, resolver.into_cache())
    }

    fn from_parts(
        document: &EditorDocument,
        file_path: Option<&str>,
        parts: PreviewRenderParts,
        model_assets: HashMap<String, KmarkModelAssetResolution>,
    ) -> (Self, RenderedMarkdownPreview) {
        let preview = parts.preview.clone();
        (
            Self {
                revision: document.revision(),
                rope: document.canonical_rope().clone(),
                sections: sections_from_break_lines(
                    document,
                    &parts.markdown_pages.explicit_break_lines,
                ),
                file_path: file_path.map(str::to_owned),
                model_assets,
                parts,
            },
            preview,
        )
    }

    pub fn update(
        &mut self,
        document: &EditorDocument,
        impact: Option<&EditorMutationImpact>,
        file_path: Option<&str>,
        model_assets: &HashMap<String, KmarkModelAssetResolution>,
    ) -> PreviewRenderChange {
        self.update_with_syntax(document, impact, file_path, model_assets, self.syntax())
    }

    pub fn update_with_syntax(
        &mut self,
        document: &EditorDocument,
        impact: Option<&EditorMutationImpact>,
        file_path: Option<&str>,
        model_assets: &HashMap<String, KmarkModelAssetResolution>,
        syntax: MarkdownSyntax,
    ) -> PreviewRenderChange {
        if &self.model_assets == model_assets {
            if let Some(patch) =
                self.patch_with_cached_assets_and_syntax(document, impact, file_path, syntax)
            {
                return PreviewRenderChange::Patch(patch);
            }
        }
        let (replacement, preview) =
            Self::new_with_syntax(document, file_path, model_assets, syntax);
        *self = replacement;
        PreviewRenderChange::Full {
            revision: document.revision(),
            preview,
        }
    }

    /// Attempts a local patch without resolving assets again. Falls back to a full
    /// render if the edit exposes any previously unresolved model configuration.
    pub fn patch_with_cached_assets(
        &mut self,
        document: &EditorDocument,
        impact: Option<&EditorMutationImpact>,
        file_path: Option<&str>,
    ) -> Option<PreviewSectionPatch> {
        self.patch_with_cached_assets_and_syntax(document, impact, file_path, self.syntax())
    }

    pub fn patch_with_cached_assets_and_syntax(
        &mut self,
        document: &EditorDocument,
        impact: Option<&EditorMutationImpact>,
        file_path: Option<&str>,
        syntax: MarkdownSyntax,
    ) -> Option<PreviewSectionPatch> {
        let impact = impact?;
        if syntax != self.syntax()
            || document.revision() != self.revision.checked_add(1)?
            || self.file_path.as_deref() != file_path
            || self.sections.len() < 2
        {
            return None;
        }
        let section_index = self.sections.iter().position(|section| {
            let range = &impact.before_char_range;
            range.start >= section.char_range.start
                && range.end <= section.char_range.end
                && !(range.is_empty() && range.start == section.char_range.end)
        })?;
        let old_section = &self.sections[section_index];
        let old_text = self
            .rope
            .get_slice(old_section.char_range.clone())?
            .to_string();
        let char_delta = isize::try_from(document.canonical_rope().len_chars()).ok()?
            - isize::try_from(self.rope.len_chars()).ok()?;
        if impact.after_char_range.start != impact.before_char_range.start
            || isize::try_from(impact.after_char_range.len()).ok()?
                - isize::try_from(impact.before_char_range.len()).ok()?
                != char_delta
        {
            return None;
        }
        let new_end = old_section.char_range.end.checked_add_signed(char_delta)?;
        let new_text = document.canonical_text_range(old_section.char_range.start..new_end)?;
        if !section_has_stable_document_context(&old_text, &new_text, syntax) {
            return None;
        }
        let new_sections = reindex_unchanged_section_boundaries(
            document,
            &self.sections,
            section_index,
            new_end,
            char_delta,
        )?;
        let new_section = &new_sections[section_index];
        if new_text.is_empty() {
            return None;
        }
        let page_range = self
            .parts
            .preview
            .source_section_page_ranges
            .get(section_index)?;
        if page_range.len() != 1 {
            return None;
        }
        let page_index = page_range.start;
        let old_segment = self.parts.markdown_pages.segments.get(page_index)?;
        if old_segment.content != old_text || old_segment.line_offset != old_section.start_line {
            return None;
        }
        let new_segment = split_markdown_pages(&new_text);
        if new_segment.segments.len() != 1
            || new_segment.segments[0].content != new_text
            || new_segment.source_section_page_ranges.len() != 1
            || new_segment.source_section_page_ranges[0] != (0..1)
        {
            return None;
        }
        let segment = MarkdownPageSegment {
            content: new_text,
            line_offset: new_section.start_line,
            page_directive: old_segment.page_directive.clone(),
            text_runs: old_segment.text_runs.clone(),
            inherited: old_segment.inherited.clone(),
        };
        let cached_models = CachedModels::new(&self.model_assets);
        let (page, next_mermaid_index) = render_page_segment(
            &segment,
            &self.parts.context,
            file_path,
            &cached_models,
            *self.parts.mermaid_start_indices.get(page_index)?,
        );
        if cached_models.missed()
            || next_mermaid_index != self.parts.mermaid_start_indices[page_index]
        {
            return None;
        }

        self.parts.markdown_pages.segments[page_index] = segment;
        self.parts.preview.pages[page_index] = page.clone();
        #[cfg(test)]
        {
            self.parts.preview.page_htmls[page_index] = page.html.clone();
            self.parts.preview.html = self.parts.preview.page_htmls.join("");
        }
        let base_revision = self.revision;
        self.revision = document.revision();
        self.rope = document.canonical_rope().clone();
        self.sections = new_sections;
        Some(PreviewSectionPatch {
            base_revision,
            revision: self.revision,
            section_index,
            pages: vec![page],
        })
    }
}

fn reindex_unchanged_section_boundaries(
    document: &EditorDocument,
    old_sections: &[ExplicitSourceSection],
    changed_index: usize,
    changed_end: usize,
    char_delta: isize,
) -> Option<Vec<ExplicitSourceSection>> {
    let rope = document.canonical_rope();
    if let Some(next_section) = old_sections.get(changed_index + 1) {
        let marker_line = rope.char_to_line(changed_end);
        if rope.line_to_char(marker_line) != changed_end {
            return None;
        }
        let marker_slice = rope.line(marker_line);
        let marker_text = marker_slice.to_string();
        if !is_page_break_line(marker_text.trim_end_matches('\n'))
            || changed_end.checked_add(marker_slice.len_chars())?
                != next_section
                    .char_range
                    .start
                    .checked_add_signed(char_delta)?
        {
            return None;
        }
    } else if changed_end != rope.len_chars() {
        return None;
    }

    old_sections
        .iter()
        .enumerate()
        .map(|(index, old)| {
            Some(ExplicitSourceSection {
                revision: document.revision(),
                char_range: old
                    .char_range
                    .start
                    .checked_add_signed(if index <= changed_index {
                        0
                    } else {
                        char_delta
                    })?
                    ..old
                        .char_range
                        .end
                        .checked_add_signed(if index < changed_index { 0 } else { char_delta })?,
                start_line: old.start_line,
            })
        })
        .collect()
}

fn section_has_stable_document_context(
    old_text: &str,
    new_text: &str,
    syntax: MarkdownSyntax,
) -> bool {
    if old_text.bytes().filter(|byte| *byte == b'\n').count()
        != new_text.bytes().filter(|byte| *byte == b'\n').count()
    {
        return false;
    }
    // Only the edited line can introduce syntax that changes a document-wide
    // projection. Unchanged links, directives, and fences in this section do
    // not invalidate a local body edit. Reference definitions are kept on the
    // full path because their continuation lines can change another section.
    if [old_text, new_text].iter().any(|text| {
        text.lines()
            .any(|line| line.contains('[') && line.contains("]:"))
    }) {
        return false;
    }
    let mut changed_line = None;
    let mut in_directive = false;
    for (old_line, new_line) in old_text.split('\n').zip(new_text.split('\n')) {
        if old_line == new_line {
            // A change to a continuation line can alter styles, presets or
            // page settings inherited by every following source section.
            in_directive = (in_directive || begins_named_kmark_comment(old_line))
                && !old_line.contains(PAGE_BREAK_TOKEN_CLOSE);
            continue;
        }
        if in_directive || changed_line.is_some() {
            return false;
        }
        changed_line = Some((old_line, new_line));
    }
    let Some((old_line, new_line)) = changed_line else {
        return false;
    };
    // Inserting or removing the only content between directives changes
    // both the sheet's base typography and which pending transitions apply.
    if old_line.trim().is_empty() != new_line.trim().is_empty()
        && old_text.contains(PAGE_BREAK_TOKEN_OPEN)
    {
        return false;
    }
    if [old_line, new_line].iter().any(|line| {
        line.contains('[')
            || line.contains('<')
            || line.contains(PAGE_BREAK_TOKEN_CLOSE)
            || line.contains("$$")
            || line.contains("```")
            || line.contains("~~~")
            || line.trim_start().starts_with('#')
    }) {
        return false;
    }
    let old = PreviewDocumentContext::collect(old_text, RenderTarget::Preview, syntax);
    let new = PreviewDocumentContext::collect(new_text, RenderTarget::Preview, syntax);
    old.headings == new.headings && old.heading_numbers == new.heading_numbers
}

/// Source bounded by explicit page breaks. A section may produce multiple rendered pages
/// when a page-style scope changes, and may later produce multiple physical A4 pages.
/// Empty sections are retained so adjacent breaks remain visible to invalidation logic.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExplicitSourceSection {
    pub revision: u64,
    pub char_range: Range<usize>,
    pub start_line: usize,
}

impl ExplicitSourceSection {
    /// Rejects a section index after the document has advanced to another revision.
    pub fn canonical_text(&self, document: &EditorDocument) -> Option<String> {
        if self.revision != document.revision() {
            return None;
        }
        document.canonical_text_range(self.char_range.clone())
    }
}

#[derive(Clone, Copy)]
struct MarkdownLineSpan {
    start: usize,
    content_end: usize,
    end: usize,
}

#[derive(Clone, Copy)]
struct MarkdownFence {
    marker: char,
    length: usize,
}

#[derive(Debug, Clone, Copy)]
enum TableSection {
    Head,
    Body,
}

#[derive(Debug, Clone)]
struct ImageContext {
    raw_destination_url: String,
    destination_url: Option<String>,
    title: String,
    alt_text: String,
    style: Option<String>,
    video: KmarkVideoParams,
    model: KmarkModelParams,
    source_line_attributes: String,
}

#[derive(Debug, Clone)]
struct FootnoteDefinitionContext {
    label: String,
    paragraph_count: usize,
}

#[derive(Debug, Clone)]
struct ParagraphContext {
    open_tag_start: usize,
    source_line_end: usize,
    image_count: usize,
    contains_non_image_content: bool,
    soft_break_ranges: Vec<Range<usize>>,
    block_decoration: KmarkRootDecoration,
    image_paragraph_decoration: KmarkRootDecoration,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CalloutKind {
    Note,
    Tip,
    Important,
    Warning,
    Caution,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct CalloutStart {
    kind: CalloutKind,
    title: String,
    marker_line_end: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum CalloutMarkerParagraphState {
    Pending,
    Delayed {
        open_tag: String,
        source_line_end: usize,
    },
    Open,
    Done,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ActiveCalloutContext {
    marker_line_end: usize,
    marker_paragraph: CalloutMarkerParagraphState,
    text: KmarkTextParams,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ActiveMermaidBlock {
    index: usize,
    source: String,
    source_line_start: usize,
    source_line_end: usize,
    decoration: KmarkMermaidDecoration,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ActiveGeneratedSvgBlock {
    engine: GeneratedSvgEngine,
    index: usize,
    source: String,
    source_line_start: usize,
    source_line_end: usize,
    decoration: KmarkGeneratedSvgDecoration,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum GeneratedSvgEngine {
    Dot,
    PlantUml,
}

impl GeneratedSvgEngine {
    const fn id(self) -> &'static str {
        match self {
            Self::Dot => "dot",
            Self::PlantUml => "plantuml",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum BlockQuoteRenderKind {
    Normal,
    Callout,
}

/// A synthetic close/reopen at a blank retains the task gutter without
/// rendering another checkbox for the same item.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Continuation {
    None,
    Block,
    TaskItem,
}

#[derive(Debug, Clone)]
struct OwnedEvent {
    event: Event<'static>,
    range: Range<usize>,
    source_line_range: Option<(usize, usize)>,
    continuation: Continuation,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct PreprocessedMarkdown {
    content: String,
    source_line_by_clean_line: Vec<usize>,
    kmark_directives: Vec<PreprocessedKmarkDirective>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct PreprocessedKmarkDirective {
    html: String,
    offset: usize,
    source_line_start: usize,
    source_line_end: usize,
    is_inline: bool,
    inline_object: bool,
}

struct HtmlRenderOutput {
    html: String,
    next_mermaid_block_index: usize,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkBoxParams {
    placement: SlotPlacement,
    width: Option<KmarkSizeValue>,
    height: Option<KmarkSizeValue>,
    border_size: Option<String>,
    border_color: Option<String>,
    border_style: Option<String>,
    radius: Option<String>,
    background: Option<String>,
    opacity: Option<String>,
    rotate: Option<String>,
    shadow: Option<String>,
    margin: BoxSpacing,
    padding: BoxSpacing,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkVideoParams {
    autoplay: Option<bool>,
    muted: Option<bool>,
    loop_playback: Option<bool>,
    poster: Option<String>,
    poster_time_seconds: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkModelParams {
    view: Option<String>,
    projection: Option<String>,
    fov: Option<String>,
    camera_yaw: Option<String>,
    camera_pitch: Option<String>,
    camera_distance: Option<String>,
    camera_position: Option<String>,
    camera_target: Option<String>,
    camera_zoom: Option<String>,
    light_preset: Option<String>,
    controls: Option<bool>,
    rotate: Option<bool>,
    zoom: Option<bool>,
    pan: Option<bool>,
    auto_rotate: Option<bool>,
    auto_rotate_speed: Option<String>,
    turn_table: Option<bool>,
    turn_table_speed: Option<String>,
    turn_table_axis: Option<String>,
    background: Option<String>,
    loading: Option<String>,
    poster: Option<String>,
    convert: Option<String>,
    convert_force: Option<bool>,
    convert_scale: Option<String>,
    convert_up: Option<String>,
    convert_center: Option<bool>,
    shadow: Option<bool>,
    grid: Option<bool>,
    axes: Option<bool>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkMermaidParams {
    font_size: Option<String>,
    gantt_font_size: Option<String>,
    gantt_section_font_size: Option<String>,
    gantt_auto_bar_size: Option<bool>,
    gantt_bar_height: Option<String>,
    gantt_bar_gap: Option<String>,
    gantt_text_line_height: Option<String>,
    gantt_bar_padding_y: Option<String>,
    gantt_min_bar_height: Option<String>,
    gantt_max_bar_height: Option<String>,
    theme: Option<String>,
    background: Option<String>,
    init_merge: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum KmarkSizeValue {
    Length(String),
    Fit,
    PageFit,
    PageFitContain,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkLayoutParams {
    layout: Option<KmarkLayout>,
    align: Option<KmarkAlign>,
    valign: Option<KmarkValign>,
    // Only direct children of a ratio grid have an allocated slot.
    in_ratio_grid: bool,
    gap: Option<String>,
    wrap: Option<bool>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkTextParams {
    color: Option<String>,
    background_color: Option<String>,
    font_size: Option<String>,
    font_weight: Option<String>,
    font_family: Option<String>,
    font_style: Option<String>,
    letter_spacing: Option<String>,
    line_height: Option<String>,
    underline: Option<bool>,
    strike: Option<bool>,
    ruby: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkTableParams {
    cell_padding_x: Option<String>,
    cell_padding_y: Option<String>,
    fit: Option<KmarkTableFit>,
    layout: Option<KmarkTableLayout>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkPageParams {
    valign: Option<KmarkVerticalAlign>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkTocParams {
    enabled: Option<bool>,
    max_depth: Option<u8>,
    min_depth: Option<u8>,
    title: Option<String>,
    ordered: Option<bool>,
    links: Option<bool>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkHeadingNumberParams {
    enabled: Option<bool>,
    from: Option<u8>,
    depth: Option<u8>,
    pattern: Option<KmarkHeadingNumberPattern>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkHeadingNumberPattern {
    Dot,
    DotTrailing,
    Hyphen,
    Chapter,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkParams {
    ratio: Option<Ratio>,
    block: KmarkBoxParams,
    video: KmarkVideoParams,
    model: KmarkModelParams,
    mermaid: KmarkMermaidParams,
    layout: KmarkLayoutParams,
    text: KmarkTextParams,
    table: KmarkTableParams,
    page: KmarkPageParams,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkParamBundle {
    preset_use: Option<String>,
    dummy: Option<Dummy>,
    dummy_language: Option<DummyLanguage>,
    params: KmarkParams,
    toc: KmarkTocParams,
    heading_number: KmarkHeadingNumberParams,
    page_directive: PartialPageDirective,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkParamLayer {
    preset: KmarkParams,
    direct: KmarkParams,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkScopeParams {
    // A preceding single directive owns the layout box. The opening directive
    // supplies direct box styles and inheritable placement for nested layouts.
    outer: KmarkBoxParams,
    align: Option<KmarkAlign>,
    valign: Option<KmarkValign>,
    defaults: KmarkParams,
}

/// Only an explicit scope may be popped by a closing kMark directive.
/// Source blocks and individual list overrides end at their parser boundary.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ScopeOrigin {
    Directive,
    SourceBlock,
    ListItem(usize),
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct KmarkScopeContext {
    origin: ScopeOrigin,
    defaults: KmarkParams,
    container_depth: usize,
    renders_wrapper: bool,
    ratio_grid: Option<RatioGrid>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct KmarkScopeSyntaxConfig {
    directive_names: &'static [&'static str],
    open_scope_token: &'static str,
    close_scope_token: &'static str,
    allow_bare_close: bool,
}

#[derive(Debug, Clone)]
struct PendingKmarkParams {
    bundle: KmarkParamBundle,
    start_line: usize,
    end_offset: usize,
    end_line: usize,
    clean_end_line: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ActiveKmarkSingleBlock {
    layer: KmarkParamLayer,
    end: KmarkBlockEnd,
    nested_same_kind_count: usize,
    media_target_line: Option<usize>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkRootDecoration {
    style: Option<String>,
    page_valign: Option<KmarkVerticalAlign>,
    paper_text: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkMermaidDecoration {
    generated_svg: KmarkGeneratedSvgDecoration,
    params: KmarkMermaidParams,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkGeneratedSvgDecoration {
    root: KmarkRootDecoration,
    svg_style: Option<String>,
    has_image_params: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkParagraphDecorations {
    block: KmarkRootDecoration,
    image_paragraph: KmarkRootDecoration,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkLayout {
    Row,
    Column,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkAlign {
    Left,
    Center,
    Right,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkValign {
    Top,
    Center,
    Bottom,
    Stretch,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkVerticalAlign {
    Top,
    Center,
    Bottom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkTableFit {
    Auto,
    Off,
    Shrink,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkTableLayout {
    Auto,
    Fixed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KmarkBlockEnd {
    Paragraph,
    Heading,
    BlockQuote,
    CodeBlock,
    List,
    FootnoteDefinition,
    DefinitionList,
    Table,
    MetadataBlock,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PageSizePreset {
    Ratio16x9,
    Ratio4x3,
    Ratio1x1,
    A3,
    A4,
    A5,
    B4,
    B5,
    Letter,
    Legal,
    Custom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PageOrientation {
    Portrait,
    Landscape,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct PartialPageDirective {
    page_size: Option<PageSizePreset>,
    page_orientation: Option<PageOrientation>,
    page_width: Option<CssLength>,
    page_height: Option<CssLength>,
    page_margin: Option<CssLength>,
    page_margin_top: Option<CssLength>,
    page_margin_right: Option<CssLength>,
    page_margin_bottom: Option<CssLength>,
    page_margin_left: Option<CssLength>,
    page_font_size: Option<CssLength>,
    page_font_family: Option<String>,
    page_heading_font_family: Option<String>,
    page_number_position: Option<PageNumberPosition>,
    page_number_display: Option<bool>,
    page_number_format: Option<String>,
    page_number_start: Option<u32>,
    page_number_reset: Option<bool>,
    page_number_count: Option<bool>,
    page_number_visible: Option<bool>,
    page_number_style: Option<PageNumberStyle>,
    page_number_font_size: Option<CssLength>,
    page_number_color: Option<String>,
    page_number_margin_top: Option<CssLength>,
    page_number_margin_bottom: Option<CssLength>,
    page_number_margin_left: Option<CssLength>,
    page_number_margin_right: Option<CssLength>,
    page_header: PartialPageChromeRegionDirective,
    page_footer: PartialPageChromeRegionDirective,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct PartialPageChromeRegionDirective {
    enabled: Option<bool>,
    left: Option<String>,
    center: Option<String>,
    right: Option<String>,
    opacity: Option<String>,
    offset: Option<CssLength>,
    border_size: Option<String>,
    border_color: Option<String>,
    border_style: Option<String>,
    font_size: Option<String>,
    font_family: Option<String>,
    font_color: Option<String>,
    padding: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct PendingKmarkScopePrelude {
    bundle: KmarkParamBundle,
    start: usize,
    line: usize,
}

impl PendingKmarkScopePrelude {
    fn at(start: usize, line: usize) -> Self {
        Self {
            start,
            line,
            bundle: KmarkParamBundle::default(),
        }
    }
}

#[derive(Clone, Default)]
struct KmarkInheritedStyles {
    presets: std::sync::Arc<HashMap<String, KmarkParams>>,
    scopes: Vec<KmarkScopeParams>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct PageGeometryBasis {
    page_size: PageSizePreset,
    page_orientation: PageOrientation,
    page_width: Option<CssLength>,
    page_height: Option<CssLength>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct DocumentPageConfig {
    geometry: PageGeometryBasis,
    default_page_style: PageStyle,
    default_text_style: PreviewTextStyle,
    page_number_config: PageNumberConfig,
    page_chrome_config: PageChromeConfig,
}

/// Document-wide heading identities shared by ordinary links and generated TOC links.
#[derive(Debug, Clone, PartialEq, Eq)]
struct KmarkHeadingDocument {
    headings: Vec<KmarkHeadingEntry>,
    generated_heading_ids: HashMap<usize, String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct KmarkHeadingNumberDocument {
    text_by_source_line: HashMap<usize, String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct KmarkHeadingEntry {
    source_line: usize,
    level: u8,
    text: String,
    explicit_id: Option<String>,
    generated_id: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct KmarkTocConfig {
    min_depth: u8,
    max_depth: u8,
    ordered: bool,
    links: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct KmarkTocRenderNode<'a> {
    heading: &'a KmarkHeadingEntry,
    children: Vec<KmarkTocRenderNode<'a>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct KmarkHeadingNumberConfig {
    enabled: bool,
    from: u8,
    depth: u8,
    pattern: KmarkHeadingNumberPattern,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct PendingKmarkHeading {
    source_line: usize,
    level: u8,
    explicit_id: Option<String>,
    text: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum KmarkComment {
    Params(KmarkParamBundle),
    Define {
        name: String,
        bundle: KmarkParamBundle,
    },
    ScopeStart(KmarkParamBundle),
    ScopeEnd,
}

struct HtmlEmitter<'a> {
    target: RenderTarget,
    text_runs: &'a [PageTextRun],
    paper_text: Option<&'a str>,
    tag_depth: usize,
    // Quotes, lists and tables consume a slot. Their descendants inherit
    // typography, but must not each receive a second copy of the box.
    container_depth: usize,
    mixed_list: bool,
    syntax: MarkdownSyntax,
    content: &'a str,
    line_offset: usize,
    source_line_by_clean_line: &'a [usize],
    markdown_file_path: Option<&'a str>,
    model_assets: &'a dyn ModelAssets,
    heading_document: &'a KmarkHeadingDocument,
    heading_number_document: &'a KmarkHeadingNumberDocument,
    line_starts: Vec<usize>,
    html: String,
    blockquote_stack: Vec<BlockQuoteRenderKind>,
    callout_stack: Vec<ActiveCalloutContext>,
    image_stack: Vec<ImageContext>,
    suppressed_link_depth: usize,
    suppressed_html_text_depth: usize,
    table_section: TableSection,
    table_alignments: Vec<Alignment>,
    table_valign: Option<KmarkValign>,
    table_cell_index: usize,
    table_body_open: bool,
    table_html_start: Option<usize>,
    table_source_start: Option<usize>,
    footnote_numbers: HashMap<String, usize>,
    footnote_reference_ids: HashMap<String, Vec<String>>,
    footnote_reference_render_counts: HashMap<String, usize>,
    footnote_definition_stack: Vec<FootnoteDefinitionContext>,
    paragraph_context: Option<ParagraphContext>,
    kmark_presets: std::sync::Arc<HashMap<String, KmarkParams>>,
    kmark_scope_stack: Vec<KmarkScopeContext>,
    kmark_inline_scope_stack: Vec<KmarkTextParams>,
    strike_depth: usize,
    underline_depth: usize,
    source_underline_depth: usize,
    paired_underline_tags: HashSet<usize>,
    has_inline_styles: bool,
    pending_kmark_params: Option<PendingKmarkParams>,
    active_kmark_single_block: Option<ActiveKmarkSingleBlock>,
    pending_item_media: Option<(usize, Box<KmarkParamLayer>)>,
    pending_kmark_block_style: Option<String>,
    pending_kmark_image_paragraph_style: Option<String>,
    pending_kmark_page_valign: Option<KmarkVerticalAlign>,
    in_code_block: bool,
    active_mermaid_block: Option<ActiveMermaidBlock>,
    active_generated_svg_block: Option<ActiveGeneratedSvgBlock>,
    next_mermaid_block_index: usize,
    definition_list_title_line: Option<usize>,
}

const PAGE_BREAK_TOKEN_OPEN: &str = "<!--";
const PAGE_BREAK_TOKEN_CLOSE: &str = "-->";
const LINK_REL: &str = "noreferrer noopener";
const DEFAULT_PAGE_WIDTH: &str = "210mm";
const DEFAULT_PAGE_HEIGHT: &str = "297mm";
const DEFAULT_PAGE_MARGIN_TOP: &str = "16mm";
const DEFAULT_PAGE_MARGIN_RIGHT: &str = "16mm";
const DEFAULT_PAGE_MARGIN_BOTTOM: &str = "18mm";
const DEFAULT_PAGE_MARGIN_LEFT: &str = "16mm";
const DEFAULT_PREVIEW_FONT_SIZE: &str = "10.5pt";
const DEFAULT_PREVIEW_FONT_FAMILY: &str = "BIZ UDPGothic";
const DEFAULT_TOC_TITLE: &str = "目次";
const HEADING_NUMBER_MAX_LEVEL: u8 = 6;
const ESCAPED_DEFINITION_MARKER_COLON: char = '\u{1f}';
const DEFAULT_KMARK_SCOPE_SYNTAX_CONFIG: KmarkScopeSyntaxConfig = KmarkScopeSyntaxConfig {
    directive_names: &["k", "kmark"],
    open_scope_token: "{",
    close_scope_token: "}",
    allow_bare_close: true,
};

pub fn render_markdown_preview(content: &str) -> RenderedMarkdownPreview {
    render_markdown_preview_with_file_path(content, None)
}

/// Standalone indexing skips implicit breaks. The preview cache already has
/// the exact source break lines from its render and never rescans the Rope.
pub fn index_explicit_source_sections(document: &EditorDocument) -> Vec<ExplicitSourceSection> {
    let rope = document.canonical_rope();
    let mut candidates = Vec::new();
    let mut needs_protection = false;
    for (line_index, line_slice) in rope.lines().enumerate() {
        let line_text = line_slice
            .as_str()
            .map(Cow::Borrowed)
            .unwrap_or_else(|| Cow::Owned(line_slice.to_string()));
        let line = line_text.trim_end_matches('\n');
        if is_page_break_line(line) {
            candidates.push(line_index);
        } else if !needs_protection
            && (line.contains(['`', '~', '$']) || line.contains(PAGE_BREAK_TOKEN_OPEN))
        {
            needs_protection = true;
        }
    }
    if needs_protection && !candidates.is_empty() {
        let comments = markdown_comment_index(&document.canonical_text());
        candidates.retain(|line| {
            protected_range_at(&comments.protected, rope.line_to_byte(*line)).is_none()
        });
    }
    sections_from_break_lines(document, &candidates)
}

fn sections_from_break_lines(
    document: &EditorDocument,
    breaks: &[usize],
) -> Vec<ExplicitSourceSection> {
    let rope = document.canonical_rope();
    let mut sections = Vec::with_capacity(breaks.len() + 1);
    let mut start_char = 0;
    let mut start_line = 0;
    for &line in breaks {
        let break_start = rope.line_to_char(line);
        sections.push(ExplicitSourceSection {
            revision: document.revision(),
            char_range: start_char..break_start,
            start_line,
        });
        start_char = break_start + rope.line(line).len_chars();
        start_line = line + 1;
    }
    sections.push(ExplicitSourceSection {
        revision: document.revision(),
        char_range: start_char..rope.len_chars(),
        start_line,
    });
    sections
}

pub fn render_markdown_preview_with_file_path(
    content: &str,
    markdown_file_path: Option<&str>,
) -> RenderedMarkdownPreview {
    render_markdown_preview_with_syntax(content, markdown_file_path, MarkdownSyntax::default())
}

pub fn render_markdown_preview_with_syntax(
    content: &str,
    markdown_file_path: Option<&str>,
    syntax: MarkdownSyntax,
) -> RenderedMarkdownPreview {
    render_markdown_preview_with_file_path_and_model_assets_and_syntax(
        content,
        markdown_file_path,
        &HashMap::new(),
        syntax,
    )
}

pub fn render_markdown_preview_with_file_path_and_model_assets(
    content: &str,
    markdown_file_path: Option<&str>,
    model_assets: &HashMap<String, KmarkModelAssetResolution>,
) -> RenderedMarkdownPreview {
    render_markdown_preview_with_file_path_and_model_assets_and_syntax(
        content,
        markdown_file_path,
        model_assets,
        MarkdownSyntax::default(),
    )
}

pub fn render_markdown_preview_with_file_path_and_model_assets_and_syntax(
    content: &str,
    markdown_file_path: Option<&str>,
    model_assets: &HashMap<String, KmarkModelAssetResolution>,
    syntax: MarkdownSyntax,
) -> RenderedMarkdownPreview {
    render_preview_parts(
        content,
        markdown_file_path,
        model_assets,
        RenderTarget::Preview,
        syntax,
    )
    .preview
}

/// Produces inert attachment markers and original model references for the
/// exporter's asset collector. Never install this intermediate HTML as a preview.
pub fn render_portable_markdown_preview(content: &str) -> RenderedMarkdownPreview {
    render_portable_markdown_preview_with_syntax(content, MarkdownSyntax::default())
}

pub fn render_portable_markdown_preview_with_syntax(
    content: &str,
    syntax: MarkdownSyntax,
) -> RenderedMarkdownPreview {
    render_preview_parts(
        content,
        None,
        &HashMap::new(),
        RenderTarget::Portable,
        syntax,
    )
    .preview
}

/// Lazily resolve each effective conversion once, after Markdown scoping.
pub fn render_markdown_preview_with_model_resolver(
    content: &str,
    markdown_file_path: Option<&str>,
    resolve: impl Fn(Option<&str>, &KmarkModelReference) -> Option<KmarkModelAssetResolution>,
) -> RenderedMarkdownPreview {
    render_markdown_preview_with_model_resolver_and_syntax(
        content,
        markdown_file_path,
        resolve,
        MarkdownSyntax::default(),
    )
}

pub fn render_markdown_preview_with_model_resolver_and_syntax(
    content: &str,
    markdown_file_path: Option<&str>,
    resolve: impl Fn(Option<&str>, &KmarkModelReference) -> Option<KmarkModelAssetResolution>,
    syntax: MarkdownSyntax,
) -> RenderedMarkdownPreview {
    let assets = ModelResolver::new(|reference| resolve(markdown_file_path, reference));
    render_preview_parts(
        content,
        markdown_file_path,
        &assets,
        RenderTarget::Preview,
        syntax,
    )
    .preview
}

fn render_preview_parts(
    content: &str,
    markdown_file_path: Option<&str>,
    model_assets: &dyn ModelAssets,
    target: RenderTarget,
    syntax: MarkdownSyntax,
) -> PreviewRenderParts {
    let context = PreviewDocumentContext::collect(content, target, syntax);
    let markdown_pages = split_markdown_pages(content);
    let mut next_mermaid_block_index = 1usize;
    let mut mermaid_start_indices = Vec::with_capacity(markdown_pages.segments.len());
    let pages = markdown_pages
        .segments
        .iter()
        .map(|page_segment| {
            mermaid_start_indices.push(next_mermaid_block_index);
            let (rendered_page, next_index) = render_page_segment(
                page_segment,
                &context,
                markdown_file_path,
                model_assets,
                next_mermaid_block_index,
            );
            next_mermaid_block_index = next_index;
            rendered_page
        })
        .collect::<Vec<_>>();
    #[cfg(test)]
    let page_htmls = pages
        .iter()
        .map(|page| page.html.clone())
        .collect::<Vec<_>>();

    let preview = RenderedMarkdownPreview {
        #[cfg(test)]
        html: page_htmls.join(""),
        #[cfg(test)]
        page_htmls,
        pages,
        source_section_page_ranges: markdown_pages.source_section_page_ranges.clone(),
        default_page_style: context.page_config.default_page_style.clone(),
        default_text_style: context.page_config.default_text_style.clone(),
    };
    PreviewRenderParts {
        context,
        markdown_pages,
        mermaid_start_indices,
        preview,
    }
}

fn render_page_segment(
    segment: &MarkdownPageSegment,
    context: &PreviewDocumentContext,
    markdown_file_path: Option<&str>,
    model_assets: &dyn ModelAssets,
    next_mermaid_block_index: usize,
) -> (RenderedPage, usize) {
    let page_config = context.page_config.resolve_page(&segment.page_directive);
    let rendered = render_markdown_page(
        segment,
        markdown_file_path,
        model_assets,
        context,
        next_mermaid_block_index,
    );
    (
        RenderedPage {
            html: rendered.html,
            page_style: page_config.default_page_style,
            text_style: page_config.default_text_style,
            page_number_config: page_config.page_number_config,
            page_chrome_config: page_config.page_chrome_config,
        },
        rendered.next_mermaid_block_index,
    )
}

fn render_markdown_page(
    segment: &MarkdownPageSegment,
    markdown_file_path: Option<&str>,
    model_assets: &dyn ModelAssets,
    context: &PreviewDocumentContext,
    next_mermaid_block_index: usize,
) -> HtmlRenderOutput {
    let line_offset = segment.line_offset;
    let comments = markdown_comment_index(&segment.content);
    let blocks = BlockIndex::new(&segment.content, &comments, &segment.inherited);
    let preprocessed = preprocess_indexed_comments(&segment.content, line_offset, &comments);
    let events = collect_preprocessed_markdown_events(&preprocessed);
    let mut emitter = HtmlEmitter::new(
        &preprocessed,
        line_offset,
        markdown_file_path,
        model_assets,
        context,
        next_mermaid_block_index,
    );
    emitter.text_runs = &segment.text_runs;
    emitter.kmark_presets = segment.inherited.presets.clone();
    for layer in &segment.inherited.scopes {
        emitter.start_kmark_block_scope(layer.clone());
    }
    let events = blocks.split_containers(&emitter, events);
    let groups = blocks.event_groups(&emitter, &events);
    emitter.prepare_inline_events(&events);
    emitter.render(events, groups)
}

fn collect_markdown_events(content: &str) -> Vec<OwnedEvent> {
    let parser_content = escape_invalid_definition_markers(content);

    Parser::new_ext(parser_content.as_ref(), markdown_options())
        .into_offset_iter()
        .map(|(event, range)| OwnedEvent {
            event: restore_escaped_definition_markers_in_event(event.into_static()),
            range: normalize_source_range(parser_content.as_ref(), range),
            source_line_range: None,
            continuation: Continuation::None,
        })
        .collect()
}

fn collect_preprocessed_markdown_events(markdown: &PreprocessedMarkdown) -> Vec<OwnedEvent> {
    let parser_events = collect_markdown_events(&markdown.content);
    let mut events = Vec::with_capacity(parser_events.len() + markdown.kmark_directives.len());
    let mut directive_index = 0;

    for event in parser_events {
        while let Some(directive) = markdown.kmark_directives.get(directive_index) {
            if directive.offset > event.range.start
                || (directive.is_inline
                    && directive.offset == event.range.start
                    && (directive.inline_object || is_block_start_event(&event.event)))
            {
                break;
            }
            events.push(kmark_directive_to_event(directive));
            directive_index += 1;
        }
        push_preprocessed_event_with_inline_directives(
            &mut events,
            event,
            markdown,
            &mut directive_index,
        );
    }

    for directive in &markdown.kmark_directives[directive_index..] {
        events.push(kmark_directive_to_event(directive));
    }

    events
}

fn push_preprocessed_event_with_inline_directives(
    events: &mut Vec<OwnedEvent>,
    event: OwnedEvent,
    markdown: &PreprocessedMarkdown,
    directive_index: &mut usize,
) {
    let Event::Text(text) = &event.event else {
        events.push(event);
        return;
    };

    let mut text_start = event.range.start;
    let mut text_cursor = 0usize;
    let text = text.as_ref();
    let source = source_slice(markdown.content.as_str(), event.range.clone());

    while let Some(directive) = markdown.kmark_directives.get(*directive_index) {
        if !directive.is_inline
            || directive.offset > event.range.end
            || (directive.inline_object && directive.offset == event.range.end)
        {
            break;
        }

        if directive.offset < event.range.start {
            break;
        }

        let source_split_offset = directive.offset - event.range.start;
        let split_offset = resolve_text_event_split_offset(source, text, source_split_offset);
        if split_offset > text_cursor && split_offset <= text.len() {
            events.push(OwnedEvent {
                event: Event::Text(text[text_cursor..split_offset].to_owned().into()),
                range: text_start..directive.offset,
                source_line_range: event.source_line_range,
                continuation: Continuation::None,
            });
        }

        events.push(kmark_directive_to_event(directive));
        *directive_index += 1;
        text_cursor = split_offset.min(text.len());
        text_start = directive.offset;
        if directive.inline_object && text[text_cursor..].starts_with(INLINE_OBJECT) {
            text_cursor += INLINE_OBJECT.len();
            text_start += INLINE_OBJECT.len();
        }
    }

    if text_cursor < text.len() {
        events.push(OwnedEvent {
            event: Event::Text(text[text_cursor..].to_owned().into()),
            range: text_start..event.range.end,
            source_line_range: event.source_line_range,
            continuation: Continuation::None,
        });
    }
}

fn resolve_text_event_split_offset(source: &str, text: &str, source_offset: usize) -> usize {
    let target_source_offset = previous_char_boundary(source, source_offset);
    let mut source_cursor = 0usize;
    let mut text_cursor = 0usize;

    while source_cursor < target_source_offset
        && source_cursor < source.len()
        && text_cursor < text.len()
    {
        if let Some((source_end, text_value)) = parse_source_entity_at(source, source_cursor) {
            if text[text_cursor..].starts_with(text_value.as_str()) {
                if target_source_offset < source_end {
                    return text_cursor;
                }
                source_cursor = source_end;
                text_cursor += text_value.len();
                continue;
            }
        }

        if let Some((source_end, text_value)) =
            parse_source_backslash_escape_at(source, source_cursor)
        {
            if text[text_cursor..].starts_with(text_value) {
                if target_source_offset < source_end {
                    return text_cursor;
                }
                source_cursor = source_end;
                text_cursor += text_value.len_utf8();
                continue;
            }
        }

        let Some(source_character) = source[source_cursor..].chars().next() else {
            break;
        };
        let Some(text_character) = text[text_cursor..].chars().next() else {
            break;
        };

        if source_character != text_character {
            return previous_char_boundary(text, target_source_offset.min(text.len()));
        }

        let next_source_cursor = source_cursor + source_character.len_utf8();
        if target_source_offset < next_source_cursor {
            return text_cursor;
        }

        source_cursor = next_source_cursor;
        text_cursor += text_character.len_utf8();
    }

    if source_cursor >= target_source_offset {
        return text_cursor;
    }

    previous_char_boundary(text, target_source_offset.min(text.len()))
}

fn previous_char_boundary(value: &str, offset: usize) -> usize {
    let mut boundary = offset.min(value.len());

    while boundary > 0 && !value.is_char_boundary(boundary) {
        boundary -= 1;
    }

    boundary
}

fn next_char_boundary(value: &str, offset: usize) -> usize {
    let mut boundary = offset.min(value.len());

    while boundary < value.len() && !value.is_char_boundary(boundary) {
        boundary += 1;
    }

    boundary
}

fn normalize_source_range(value: &str, range: Range<usize>) -> Range<usize> {
    let start = previous_char_boundary(value, range.start);
    let end = next_char_boundary(value, range.end).max(start);

    start..end
}

fn source_slice(value: &str, range: Range<usize>) -> &str {
    value
        .get(normalize_source_range(value, range))
        .unwrap_or_default()
}

fn parse_source_backslash_escape_at(source: &str, cursor: usize) -> Option<(usize, char)> {
    let rest = source.get(cursor..)?;
    let after_slash = rest.strip_prefix('\\')?;
    let character = after_slash.chars().next()?;

    if !character.is_ascii_punctuation() {
        return None;
    }

    Some((cursor + '\\'.len_utf8() + character.len_utf8(), character))
}

fn parse_source_entity_at(source: &str, cursor: usize) -> Option<(usize, String)> {
    let rest = source.get(cursor..)?;

    if !rest.starts_with('&') {
        return None;
    }

    let semicolon_offset = rest.find(';')?;
    let entity = &rest[1..semicolon_offset];
    let decoded = decode_markdown_entity(entity)?;

    Some((cursor + semicolon_offset + ';'.len_utf8(), decoded))
}

fn decode_markdown_entity(entity: &str) -> Option<String> {
    match entity {
        "amp" => return Some("&".to_owned()),
        "apos" => return Some("'".to_owned()),
        "gt" => return Some(">".to_owned()),
        "lt" => return Some("<".to_owned()),
        "quot" => return Some("\"".to_owned()),
        _ => {}
    }

    let codepoint = if let Some(hex) = entity
        .strip_prefix("#x")
        .or_else(|| entity.strip_prefix("#X"))
    {
        u32::from_str_radix(hex, 16).ok()?
    } else if let Some(decimal) = entity.strip_prefix('#') {
        decimal.parse::<u32>().ok()?
    } else {
        return None;
    };

    char::from_u32(codepoint).map(|character| character.to_string())
}

fn is_block_start_event(event: &Event<'_>) -> bool {
    matches!(
        event,
        Event::Start(
            Tag::Paragraph
                | Tag::Heading { .. }
                | Tag::BlockQuote(_)
                | Tag::CodeBlock(_)
                | Tag::List(_)
                | Tag::Item
                | Tag::FootnoteDefinition(_)
                | Tag::DefinitionList
                | Tag::DefinitionListTitle
                | Tag::DefinitionListDefinition
                | Tag::Table(_)
                | Tag::TableHead
                | Tag::TableRow
                | Tag::TableCell
                | Tag::MetadataBlock(_)
        )
    )
}

fn kmark_directive_to_event(directive: &PreprocessedKmarkDirective) -> OwnedEvent {
    OwnedEvent {
        event: if directive.is_inline {
            Event::InlineHtml(directive.html.clone().into())
        } else {
            Event::Html(directive.html.clone().into())
        },
        range: directive.offset..directive.offset,
        source_line_range: Some((directive.source_line_start, directive.source_line_end)),
        continuation: Continuation::None,
    }
}

fn escape_invalid_definition_markers(content: &str) -> Cow<'_, str> {
    let bytes = content.as_bytes();
    let mut line_start = 0usize;
    let mut escaped: Option<String> = None;

    while line_start < content.len() {
        let mut line_content_end = line_start;
        while line_content_end < content.len() && !matches!(bytes[line_content_end], b'\r' | b'\n')
        {
            line_content_end += 1;
        }

        if let Some(marker_offset) =
            invalid_definition_marker_offset(content, line_start, line_content_end)
        {
            let escaped_content = escaped.get_or_insert_with(|| content.to_owned());
            escaped_content.replace_range(
                marker_offset..marker_offset + 1,
                &ESCAPED_DEFINITION_MARKER_COLON.to_string(),
            );
        }

        line_start = if matches!(bytes.get(line_content_end), Some(b'\r'))
            && matches!(bytes.get(line_content_end + 1), Some(b'\n'))
        {
            line_content_end + 2
        } else if line_content_end < content.len() {
            line_content_end + 1
        } else {
            line_content_end
        };
    }

    escaped.map(Cow::Owned).unwrap_or(Cow::Borrowed(content))
}

fn invalid_definition_marker_offset(
    content: &str,
    line_start: usize,
    line_content_end: usize,
) -> Option<usize> {
    let line = &content[line_start..line_content_end];
    let mut indent_width = 0usize;
    let mut marker_offset = line_start;

    for byte in line.as_bytes() {
        match byte {
            b' ' if indent_width < 4 => {
                indent_width += 1;
                marker_offset += 1;
            }
            _ => break,
        }
    }

    if indent_width > 3 || !matches!(content.as_bytes().get(marker_offset), Some(b':')) {
        return None;
    }

    let after_marker_offset = marker_offset + 1;
    let Some(after_marker) = content.as_bytes().get(after_marker_offset) else {
        return Some(marker_offset);
    };

    if !matches!(after_marker, b' ' | b'\t') {
        return Some(marker_offset);
    }

    let definition_content = &content[after_marker_offset + 1..line_content_end];
    definition_content
        .trim()
        .is_empty()
        .then_some(marker_offset)
}

fn restore_escaped_definition_marker_colons(value: CowStr<'static>) -> CowStr<'static> {
    if value.contains(ESCAPED_DEFINITION_MARKER_COLON) {
        value.replace(ESCAPED_DEFINITION_MARKER_COLON, ":").into()
    } else {
        value
    }
}

fn restore_escaped_definition_markers_in_event(event: Event<'static>) -> Event<'static> {
    match event {
        Event::Text(value) => Event::Text(restore_escaped_definition_marker_colons(value)),
        Event::Code(value) => Event::Code(restore_escaped_definition_marker_colons(value)),
        Event::InlineMath(value) => {
            Event::InlineMath(restore_escaped_definition_marker_colons(value))
        }
        Event::DisplayMath(value) => {
            Event::DisplayMath(restore_escaped_definition_marker_colons(value))
        }
        event => event,
    }
}

pub(crate) fn markdown_options() -> Options {
    let mut options = Options::empty();
    options.insert(Options::ENABLE_TABLES);
    options.insert(Options::ENABLE_FOOTNOTES);
    options.insert(Options::ENABLE_STRIKETHROUGH);
    options.insert(Options::ENABLE_TASKLISTS);
    options.insert(Options::ENABLE_HEADING_ATTRIBUTES);
    options.insert(Options::ENABLE_DEFINITION_LIST);
    options.insert(Options::ENABLE_MATH);
    options
}

/// Byte ranges in the original source. A block directive can span lines
/// only when its name follows the delimiter on the first physical line.
#[derive(Default)]
struct MarkdownCommentIndex {
    protected: Vec<Range<usize>>,
    standalone: Vec<Range<usize>>,
}

fn begins_named_kmark_comment(line: &str) -> bool {
    line.trim_start_matches([' ', '\t'])
        .strip_prefix(PAGE_BREAK_TOKEN_OPEN)
        .and_then(|body| {
            strip_named_kmark_prefix(
                body.trim_start_matches([' ', '\t']),
                &DEFAULT_KMARK_SCOPE_SYNTAX_CONFIG,
            )
        })
        .is_some()
}

fn markdown_literal_ranges(content: &str) -> Vec<Range<usize>> {
    // Ordinary prose and kMark comments need no second Markdown pass.
    // Indented blocks count as code even without fence characters.
    if !content.contains(['`', '~', '$', '\t']) && !content.contains("    ") {
        return Vec::new();
    }
    let mut ranges = Vec::new();
    for (event, range) in Parser::new_ext(content, markdown_options()).into_offset_iter() {
        if matches!(
            event,
            Event::Start(Tag::CodeBlock(_))
                | Event::Code(_)
                | Event::InlineMath(_)
                | Event::DisplayMath(_)
        ) {
            ranges.push(range);
        }
    }
    // A column-zero HTML block interrupts a display formula in CommonMark.
    // Probe only formulas with comment delimiters, preserving byte offsets
    // and leaving fences inside unrelated comments invisible to Markdown.
    if content.contains("$$") && content.contains(PAGE_BREAK_TOKEN_OPEN) {
        let masked = content.replace(PAGE_BREAK_TOKEN_OPEN, "x!--");
        let formulas: Vec<_> = Parser::new_ext(&masked, markdown_options())
            .into_offset_iter()
            .filter_map(|(event, range)| {
                (matches!(event, Event::DisplayMath(_))
                    && protected_range_at(&ranges, range.start).is_none()
                    && content[range.clone()].contains(PAGE_BREAK_TOKEN_OPEN))
                .then_some(range)
            })
            .collect();
        if !formulas.is_empty() {
            ranges.retain(|r| protected_range_at(&formulas, r.start).is_none());
            ranges.extend(formulas);
            ranges.sort_unstable_by_key(|r| r.start);
        }
    }
    ranges
}

fn markdown_comment_index(content: &str) -> MarkdownCommentIndex {
    scan_markdown_comments(content, |_| {})
}

/// Visit complete, unescaped tokens in raw source order. The renderer only
/// needs the index, so private presentation notes never enter preview HTML.
fn scan_markdown_comments(
    content: &str,
    mut visit: impl FnMut(Range<usize>),
) -> MarkdownCommentIndex {
    let mut index = MarkdownCommentIndex {
        protected: markdown_literal_ranges(content),
        standalone: Vec::new(),
    };
    let mut cursor = 0;
    let mut comments = Vec::new();
    let mut ends = content.match_indices(PAGE_BREAK_TOKEN_CLOSE).peekable();
    while let Some(offset) = content[cursor..].find(PAGE_BREAK_TOKEN_OPEN) {
        let start = cursor + offset;
        if let Some(code) = protected_range_at(&index.protected, start) {
            cursor = code.end;
            continue;
        }
        let escaped = content.as_bytes()[..start]
            .iter()
            .rev()
            .take_while(|&&b| b == b'\\')
            .count()
            % 2
            == 1;
        let body = start + PAGE_BREAK_TOKEN_OPEN.len();
        let before = content[..start].trim_end_matches([' ', '\t']);
        let at_line_start = before.is_empty() || before.ends_with('\n');
        let named = begins_named_kmark_comment(&content[start..]);
        while ends.next_if(|(at, _)| *at < body).is_some() {}
        let end = ends.peek().map(|(at, _)| at + PAGE_BREAK_TOKEN_CLOSE.len());
        cursor = end.unwrap_or(content.len());
        // Never use a subsequent directive's closing delimiter to execute
        // an incomplete opener. Resume scanning at the next comment.
        if named && (end.is_none() || content[body..cursor].contains(PAGE_BREAK_TOKEN_OPEN)) {
            cursor = body;
            comments.push(start..body);
            continue;
        }
        if !escaped && end.is_some() {
            visit(start..cursor);
        }
        let multiline = content[start..cursor].contains('\n');
        let after = content[cursor..].trim_start_matches([' ', '\t', '\r']);
        let standalone =
            at_line_start && end.is_some() && (after.is_empty() || after.starts_with('\n'));
        if standalone
            && (named || !multiline && parse_kmark_comment_body(&content[start..cursor]).is_some())
        {
            index.standalone.push(start..cursor);
        } else if escaped || multiline {
            comments.push(start..cursor);
        }
    }
    if !comments.is_empty() {
        index
            .protected
            .retain(|code| protected_range_at(&comments, code.start).is_none());
        index.protected.extend(comments);
        index.protected.sort_unstable_by_key(|r| r.start);
    }
    index
}

/// Fold only recognized standalone comments. Offsets, line endings and source
/// line numbers remain physical, including on the closing delimiter.
fn logical_markdown_lines<'a>(
    content: &'a str,
    comments: &'a MarkdownCommentIndex,
) -> impl Iterator<Item = (usize, usize, MarkdownLineSpan)> + 'a {
    let mut spans = collect_markdown_line_spans(content).into_iter().enumerate();
    let mut directives = comments.standalone.iter().peekable();
    std::iter::from_fn(move || {
        let (first, mut span) = spans.next()?;
        let mut last = first;
        if let Some(directive) = directives.next_if(|r| r.start < span.end) {
            while span.content_end < directive.end {
                let (line, tail) = spans.next()?;
                last = line;
                span.content_end = tail.content_end;
                span.end = tail.end;
            }
        }
        Some((first, last, span))
    })
}

fn protected_range_at(ranges: &[Range<usize>], offset: usize) -> Option<&Range<usize>> {
    ranges
        .get(ranges.partition_point(|r| r.end <= offset))
        .filter(|r| r.contains(&offset))
}

/// Inserting a synthetic blank before a media item would make the entire
/// Markdown list loose, changing spacing even on untouched siblings.
fn starts_media_list_item(line: &str) -> bool {
    let line = line.trim_start();
    let rest = line.strip_prefix(['-', '+', '*']).or_else(|| {
        let marker = line.trim_start_matches(|ch: char| ch.is_ascii_digit());
        if (1..=9).contains(&(line.len() - marker.len())) {
            marker.strip_prefix(['.', ')'])
        } else {
            None
        }
    });
    rest.is_some_and(|rest| {
        if !rest.starts_with([' ', '\t']) {
            return false;
        }
        let body = rest.trim_start();
        body.starts_with("![")
            || body
                .strip_prefix(PAGE_BREAK_TOKEN_OPEN)
                .and_then(|_| body.find(PAGE_BREAK_TOKEN_CLOSE))
                .and_then(|end| parse_kmark_comment(&body[..end + PAGE_BREAK_TOKEN_CLOSE.len()]))
                .is_some_and(|comment| {
                    matches!(comment, KmarkComment::Params(b)
                if matches!(b.dummy, Some(Dummy::Image | Dummy::Movie | Dummy::Model)))
                })
    })
}

fn preprocess_markdown_comments(content: &str, line_offset: usize) -> PreprocessedMarkdown {
    let comments = if content.contains(PAGE_BREAK_TOKEN_OPEN) {
        markdown_comment_index(content)
    } else {
        MarkdownCommentIndex::default()
    };
    preprocess_indexed_comments(content, line_offset, &comments)
}

fn preprocess_indexed_comments(
    content: &str,
    line_offset: usize,
    comments: &MarkdownCommentIndex,
) -> PreprocessedMarkdown {
    let protected = &comments.protected;
    let mut clean_content = String::new();
    let mut source_line_by_clean_line = Vec::new();
    let mut kmark_directives = Vec::new();
    let mut active_fence = None;
    let mut is_inside_html_comment_block = false;

    for (line_index, source_end, line_span) in logical_markdown_lines(content, comments) {
        let source_line = line_offset + line_index;
        let line = &content[line_span.start..line_span.content_end];
        let line_with_ending = &content[line_span.start..line_span.end];

        if is_inside_html_comment_block {
            if line.contains(PAGE_BREAK_TOKEN_CLOSE) {
                is_inside_html_comment_block = false;
            }
            continue;
        }

        if let Some(fence) = active_fence {
            push_preprocessed_markdown_line(
                &mut clean_content,
                &mut source_line_by_clean_line,
                line_with_ending,
                source_line,
            );
            if is_markdown_fence_close(line, fence) {
                active_fence = None;
            }
            continue;
        }

        if let Some(fence) = parse_markdown_fence_open(line) {
            push_preprocessed_markdown_line(
                &mut clean_content,
                &mut source_line_by_clean_line,
                line_with_ending,
                source_line,
            );
            active_fence = Some(fence);
            continue;
        }

        // Preserve code as written, including an entire line that looks like
        // a standalone directive. Fences are handled above.
        let first = line_span.start + line.len() - line.trim_start().len();
        if protected_range_at(protected, first).is_some_and(|r| {
            r.end >= line_span.content_end
                && (r.start < first || line.starts_with("    ") || line.starts_with('\t'))
        }) {
            push_preprocessed_markdown_line(
                &mut clean_content,
                &mut source_line_by_clean_line,
                line_with_ending,
                source_line,
            );
            continue;
        }

        if let Some(comment) = standalone_html_comment_line(line) {
            if parse_kmark_comment_body(comment).is_some() {
                let next = content[line_span.end..].lines().next().unwrap_or_default();
                let continues_images = (starts_media_list_item(next)
                    || (clean_content
                        .lines()
                        .next_back()
                        .is_some_and(|s| s.trim_start().starts_with("!["))
                        && next.trim_start().starts_with("![")))
                    && matches!(parse_kmark_comment(comment), Some(KmarkComment::Params(b)) if b.dummy.is_none());
                // Removing a directive must not concatenate two paragraphs and
                // allow a block style to leak through its closing marker.
                if !continues_images
                    && !clean_content.is_empty()
                    && !clean_content.ends_with("\n\n")
                    && !clean_content.ends_with("\r\n\r\n")
                    && kmark_directives
                        .last()
                        .is_none_or(|d: &PreprocessedKmarkDirective| {
                            d.offset != clean_content.len()
                        })
                {
                    push_preprocessed_markdown_line(
                        &mut clean_content,
                        &mut source_line_by_clean_line,
                        "\n",
                        source_line,
                    );
                }
                kmark_directives.push(PreprocessedKmarkDirective {
                    html: comment.to_owned(),
                    offset: clean_content.len(),
                    source_line_start: source_line,
                    source_line_end: line_offset + source_end,
                    is_inline: false,
                    inline_object: false,
                });
            }
            continue;
        }

        if starts_standalone_html_comment_block(line) {
            is_inside_html_comment_block = !begins_named_kmark_comment(line);
            continue;
        }

        push_preprocessed_markdown_line_with_kmark_comments(
            &mut clean_content,
            &mut source_line_by_clean_line,
            &mut kmark_directives,
            protected,
            line_span.start,
            line_with_ending,
            source_line,
        );
    }

    if source_line_by_clean_line.is_empty() {
        source_line_by_clean_line.push(line_offset);
    } else if clean_content.ends_with('\n') {
        source_line_by_clean_line.push(line_offset + content.lines().count());
    }

    PreprocessedMarkdown {
        content: clean_content,
        source_line_by_clean_line,
        kmark_directives,
    }
}

fn push_preprocessed_markdown_line(
    clean_content: &mut String,
    source_line_by_clean_line: &mut Vec<usize>,
    line: &str,
    source_line: usize,
) {
    if clean_content.is_empty() || clean_content.ends_with('\n') {
        source_line_by_clean_line.push(source_line);
    }
    clean_content.push_str(line);
}

fn push_preprocessed_markdown_line_with_kmark_comments(
    clean_content: &mut String,
    source_line_by_clean_line: &mut Vec<usize>,
    kmark_directives: &mut Vec<PreprocessedKmarkDirective>,
    protected: &[Range<usize>],
    line_start: usize,
    line: &str,
    source_line: usize,
) {
    let mut cursor = 0usize;
    let mut search_start = 0usize;
    let mut found_kmark_comment = false;

    while let Some(open_offset) = line[search_start..].find(PAGE_BREAK_TOKEN_OPEN) {
        let token_start = search_start + open_offset;
        if let Some(protected_range) = protected_range_at(protected, line_start + token_start) {
            search_start = protected_range
                .end
                .saturating_sub(line_start)
                .min(line.len());
            continue;
        }
        let Some(close_offset) =
            line[token_start + PAGE_BREAK_TOKEN_OPEN.len()..].find(PAGE_BREAK_TOKEN_CLOSE)
        else {
            break;
        };
        let token_end =
            token_start + PAGE_BREAK_TOKEN_OPEN.len() + close_offset + PAGE_BREAK_TOKEN_CLOSE.len();
        let comment = &line[token_start..token_end];

        if parse_kmark_comment_body(comment).is_some() {
            if cursor < token_start {
                push_preprocessed_markdown_line(
                    clean_content,
                    source_line_by_clean_line,
                    &line[cursor..token_start],
                    source_line,
                );
            }
            let inline_object = comment.contains("dummy_")
                && matches!(parse_kmark_comment(comment), Some(KmarkComment::Params(b)) if b.dummy.is_some());
            kmark_directives.push(PreprocessedKmarkDirective {
                html: comment.to_owned(),
                offset: clean_content.len(),
                source_line_start: source_line,
                source_line_end: source_line,
                is_inline: true,
                inline_object,
            });
            if inline_object {
                push_preprocessed_markdown_line(
                    clean_content,
                    source_line_by_clean_line,
                    INLINE_OBJECT,
                    source_line,
                );
            }
            cursor = token_end;
            found_kmark_comment = true;
        }

        search_start = token_end;
    }

    if !found_kmark_comment {
        push_preprocessed_markdown_line(
            clean_content,
            source_line_by_clean_line,
            line,
            source_line,
        );
        return;
    }

    if cursor < line.len() {
        push_preprocessed_markdown_line(
            clean_content,
            source_line_by_clean_line,
            &line[cursor..],
            source_line,
        );
    }
}

fn standalone_html_comment_line(line: &str) -> Option<&str> {
    let trimmed = line.trim();

    let remainder = trimmed.strip_prefix(PAGE_BREAK_TOKEN_OPEN)?;
    let close_offset = remainder.find(PAGE_BREAK_TOKEN_CLOSE)?;
    let token_end = PAGE_BREAK_TOKEN_OPEN.len() + close_offset + PAGE_BREAK_TOKEN_CLOSE.len();

    (token_end == trimmed.len()).then_some(trimmed)
}

fn starts_standalone_html_comment_block(line: &str) -> bool {
    let trimmed = line.trim();

    trimmed.starts_with(PAGE_BREAK_TOKEN_OPEN) && !trimmed.contains(PAGE_BREAK_TOKEN_CLOSE)
}

pub(crate) fn first_markdown_heading_text(content: &str) -> Option<String> {
    let preprocessed = preprocess_markdown_comments(content, 0);
    let events = collect_preprocessed_markdown_events(&preprocessed);
    collect_kmark_heading_document(&preprocessed, &events, DummyLanguage::default())
        .headings
        .into_iter()
        .next()
        .map(|heading| heading.text)
}

fn collect_kmark_heading_document(
    preprocessed: &PreprocessedMarkdown,
    events: &[OwnedEvent],
    language: DummyLanguage,
) -> KmarkHeadingDocument {
    let line_starts = collect_line_starts(&preprocessed.content);
    let mut headings = Vec::new();
    let mut pending_heading: Option<PendingKmarkHeading> = None;

    for owned_event in events {
        let OwnedEvent { event, range, .. } = owned_event;
        match event {
            Event::Start(Tag::Heading { level, id, .. }) => {
                pending_heading = Some(PendingKmarkHeading {
                    source_line: resolve_source_line_number(
                        &line_starts,
                        &preprocessed.source_line_by_clean_line,
                        0,
                        range.start,
                    ),
                    level: heading_level_number(*level),
                    explicit_id: id.as_ref().map(|value| value.to_string()),
                    text: String::new(),
                });
            }
            Event::End(TagEnd::Heading(_)) => {
                if let Some(pending) = pending_heading.take() {
                    let text = normalize_toc_heading_text(&pending.text);

                    if !text.is_empty() {
                        headings.push(KmarkHeadingEntry {
                            source_line: pending.source_line,
                            level: pending.level,
                            text,
                            explicit_id: pending.explicit_id,
                            generated_id: None,
                        });
                    }
                }
            }
            Event::Text(text) => {
                if let Some(pending) = pending_heading.as_mut() {
                    push_text_as_toc_heading_text(&mut pending.text, text.as_ref());
                }
            }
            Event::Code(text) | Event::InlineMath(text) | Event::DisplayMath(text) => {
                if let Some(pending) = pending_heading.as_mut() {
                    pending.text.push_str(text.as_ref());
                }
            }
            Event::SoftBreak | Event::HardBreak => {
                if let Some(pending) = pending_heading.as_mut() {
                    pending.text.push(' ');
                }
            }
            Event::Html(html) | Event::InlineHtml(html) => {
                if let Some(pending) = pending_heading.as_mut() {
                    if is_html_line_break(html.as_ref()) {
                        pending.text.push(' ');
                    } else if owned_event.source_line_range.is_some() {
                        if let Some(KmarkComment::Params(bundle)) = parse_kmark_comment(html) {
                            if let Some(Dummy::Text(count)) = bundle.dummy {
                                pending.text.push_str(
                                    &bundle.dummy_language.unwrap_or(language).excerpt(count),
                                );
                            }
                        }
                    }
                }
            }
            _ => {}
        }
    }

    assign_generated_heading_ids(&mut headings);
    let generated_heading_ids = headings
        .iter()
        .filter_map(|heading| {
            heading
                .generated_id
                .as_ref()
                .map(|id| (heading.source_line, id.clone()))
        })
        .collect();

    KmarkHeadingDocument {
        headings,
        generated_heading_ids,
    }
}

fn collect_kmark_heading_number_document(
    preprocessed: &PreprocessedMarkdown,
    events: Vec<OwnedEvent>,
) -> KmarkHeadingNumberDocument {
    let line_starts = collect_line_starts(&preprocessed.content);
    let mut text_by_source_line = HashMap::new();
    let mut scope_stack = Vec::new();
    let mut pending_kmark_params: Option<PendingKmarkParams> = None;
    let mut counters = [0u32; HEADING_NUMBER_MAX_LEVEL as usize];

    for owned_event in events {
        let OwnedEvent {
            event,
            range,
            source_line_range,
            ..
        } = owned_event;
        if let Event::Html(html) = &event {
            if let Some(comment) =
                source_line_range.and_then(|_| parse_kmark_comment(html.as_ref()))
            {
                apply_kmark_heading_number_comment(
                    comment,
                    range.clone(),
                    &preprocessed.content,
                    &line_starts,
                    &mut pending_kmark_params,
                    &mut scope_stack,
                );
                continue;
            }

            pending_kmark_params = None;
        }

        if let Event::Start(Tag::Heading { level, .. }) = event {
            discard_pending_kmark_params_if_gap_is_incompatible_for_heading_numbers(
                &mut pending_kmark_params,
                &preprocessed.content,
                &line_starts,
                range.start,
            );
            let pending = pending_kmark_params.take();
            if let Some(single) = &pending {
                scope_stack.push(single.bundle.heading_number.clone());
            }
            let source_line = resolve_source_line_number(
                &line_starts,
                &preprocessed.source_line_by_clean_line,
                0,
                range.start,
            );
            let level = heading_level_number(level);

            if let Some(text) = next_kmark_heading_number_text(&scope_stack, &mut counters, level) {
                text_by_source_line.insert(source_line, text);
            }
            if pending.is_some() {
                scope_stack.pop();
            }
        } else if is_pending_heading_number_break_event(&event) {
            pending_kmark_params = None;
        }
    }

    KmarkHeadingNumberDocument {
        text_by_source_line,
    }
}

fn apply_kmark_heading_number_comment(
    comment: KmarkComment,
    range: Range<usize>,
    content: &str,
    line_starts: &[usize],
    pending_kmark_params: &mut Option<PendingKmarkParams>,
    scope_stack: &mut Vec<KmarkHeadingNumberParams>,
) {
    discard_pending_kmark_params_if_gap_is_incompatible_for_heading_numbers(
        pending_kmark_params,
        content,
        line_starts,
        range.start,
    );

    match comment {
        KmarkComment::Params(bundle) => {
            let start_line = resolve_line_number(line_starts, range.start);
            let end_line = if content.is_empty() {
                start_line
            } else {
                let end_offset = range
                    .end
                    .saturating_sub(1)
                    .min(content.len().saturating_sub(1));
                resolve_line_number(line_starts, end_offset)
            };

            if let Some(pending) = pending_kmark_params.as_mut() {
                pending.bundle.merge(&bundle);
                pending.end_offset = range.end;
                pending.end_line = end_line;
                pending.clean_end_line = end_line;
            } else {
                *pending_kmark_params = Some(PendingKmarkParams {
                    bundle,
                    start_line,
                    end_offset: range.end,
                    end_line,
                    clean_end_line: end_line,
                });
            }
        }
        KmarkComment::Define { .. } => {
            *pending_kmark_params = None;
        }
        KmarkComment::ScopeStart(bundle) => {
            let mut final_bundle = pending_kmark_params
                .take()
                .map(|pending| pending.bundle)
                .unwrap_or_default();
            final_bundle.merge(&bundle);
            scope_stack.push(final_bundle.heading_number);
        }
        KmarkComment::ScopeEnd => {
            *pending_kmark_params = None;
            scope_stack.pop();
        }
    }
}

fn discard_pending_kmark_params_if_gap_is_incompatible_for_heading_numbers(
    pending_kmark_params: &mut Option<PendingKmarkParams>,
    content: &str,
    line_starts: &[usize],
    next_offset: usize,
) {
    let Some(pending) = pending_kmark_params.as_ref() else {
        return;
    };

    let next_start_line = resolve_line_number(line_starts, next_offset);

    if next_start_line > pending.clean_end_line + 1 {
        *pending_kmark_params = None;
        return;
    }

    if next_offset < pending.end_offset {
        return;
    }

    let gap = source_slice(content, pending.end_offset..next_offset);

    if !gap.chars().all(char::is_whitespace) || contains_pending_kmark_break_gap(gap) {
        *pending_kmark_params = None;
    }
}

fn is_pending_heading_number_break_event(event: &Event<'static>) -> bool {
    match event {
        Event::Start(Tag::HtmlBlock) | Event::End(TagEnd::HtmlBlock) => false,
        Event::Start(tag) => KmarkBlockEnd::from_start_tag(tag).is_some(),
        Event::Rule => true,
        _ => false,
    }
}

fn next_kmark_heading_number_text(
    scope_stack: &[KmarkHeadingNumberParams],
    counters: &mut [u32; HEADING_NUMBER_MAX_LEVEL as usize],
    level: u8,
) -> Option<String> {
    let config = resolve_active_heading_number_config(scope_stack);

    if !config.enabled {
        return None;
    }

    let max_level = config
        .from
        .saturating_add(config.depth)
        .saturating_sub(1)
        .min(HEADING_NUMBER_MAX_LEVEL);

    if level < config.from || level > max_level {
        return None;
    }

    let from_index = usize::from(config.from - 1);
    let level_index = usize::from(level - 1);

    for counter in &mut counters[from_index..level_index] {
        if *counter == 0 {
            *counter = 1;
        }
    }

    counters[level_index] = counters[level_index].saturating_add(1);

    for counter in &mut counters[level_index + 1..] {
        *counter = 0;
    }

    Some(format_kmark_heading_number(
        &counters[from_index..=level_index],
        config.pattern,
    ))
}

fn resolve_active_heading_number_config(
    scope_stack: &[KmarkHeadingNumberParams],
) -> KmarkHeadingNumberConfig {
    let mut config = KmarkHeadingNumberConfig::default_config();

    for params in scope_stack {
        config.apply(params);
    }

    config
}

fn format_kmark_heading_number(counters: &[u32], pattern: KmarkHeadingNumberPattern) -> String {
    match pattern {
        KmarkHeadingNumberPattern::Dot => {
            let number = join_heading_number_components(counters, ".");
            if counters.len() == 1 {
                format!("{number}.")
            } else {
                number
            }
        }
        KmarkHeadingNumberPattern::DotTrailing => {
            format!("{}.", join_heading_number_components(counters, "."))
        }
        KmarkHeadingNumberPattern::Hyphen => join_heading_number_components(counters, "-"),
        KmarkHeadingNumberPattern::Chapter => {
            if counters.len() == 1 {
                format!("第{}章", counters[0])
            } else {
                join_heading_number_components(counters, ".")
            }
        }
    }
}

fn join_heading_number_components(counters: &[u32], separator: &str) -> String {
    counters
        .iter()
        .map(u32::to_string)
        .collect::<Vec<_>>()
        .join(separator)
}

fn assign_generated_heading_ids(headings: &mut [KmarkHeadingEntry]) {
    // Reserve explicit IDs first so an earlier generated slug cannot steal one.
    let mut used_ids = headings
        .iter()
        .filter_map(|heading| heading.explicit_id.clone())
        .collect::<HashSet<_>>();

    for heading in headings
        .iter_mut()
        .filter(|heading| heading.explicit_id.is_none())
    {
        let base = heading_slug(&heading.text);
        let base = if base.is_empty() { "section" } else { &base };
        let mut candidate = base.to_string();
        let mut suffix = 1usize;
        while !used_ids.insert(candidate.clone()) {
            candidate = format!("{base}-{suffix}");
            suffix += 1;
        }
        heading.generated_id = Some(candidate);
    }
}

fn heading_slug(text: &str) -> String {
    let mut slug = String::new();
    for character in text.trim().chars() {
        if character == ' ' {
            slug.push('-');
        } else if character.is_alphanumeric() || matches!(character, '-' | '_') {
            slug.extend(character.to_lowercase());
        }
    }
    slug
}

fn normalize_toc_heading_text(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn heading_level_number(level: HeadingLevel) -> u8 {
    match level {
        HeadingLevel::H1 => 1,
        HeadingLevel::H2 => 2,
        HeadingLevel::H3 => 3,
        HeadingLevel::H4 => 4,
        HeadingLevel::H5 => 5,
        HeadingLevel::H6 => 6,
    }
}

/// Keep inherited state separate from the source. Synthetic scope prefixes
/// used to change source offsets, lose definitions and split purely visual
/// scopes when a continuation page closed one.
#[derive(Default)]
struct PageSplitState {
    segments: Vec<MarkdownPageSegment>,
    start: usize,
    start_line: usize,
    // The first content fixes the sheet. Directives can still change the
    // typography of following blocks or stage settings for the next sheet.
    first_page: Option<PartialPageDirective>,
    pending_boundary: Option<PageBoundary>,
    text_runs: Vec<PageTextRun>,
    page: PartialPageDirective,
    parent_pages: Vec<PartialPageDirective>,
    styles: KmarkInheritedStyles,
    opening_styles: KmarkInheritedStyles,
}

struct PageBoundary {
    end: usize,
    start: usize,
    line: usize,
    inherited: KmarkInheritedStyles,
}

impl PageSplitState {
    fn boundary(&mut self, source: &str, boundary: PageBoundary) {
        if let Some(page_directive) = self.first_page.take() {
            self.segments.push(MarkdownPageSegment {
                content: source[self.start..boundary.end].to_owned(),
                line_offset: self.start_line,
                page_directive,
                text_runs: std::mem::take(&mut self.text_runs),
                inherited: std::mem::take(&mut self.opening_styles),
            });
        }
        self.opening_styles = boundary.inherited;
        self.start = boundary.start;
        self.start_line = boundary.line;
        self.pending_boundary = None;
    }

    fn marker(&self, end: usize, start: usize, line: usize) -> PageBoundary {
        PageBoundary {
            end,
            start,
            line,
            inherited: self.styles.clone(),
        }
    }

    /// Compare the settings on actual content, not intermediate states such
    /// as an empty scope or the gap between two matching sibling scopes.
    fn content(&mut self, source: &str) {
        if let Some(boundary) = self.pending_boundary.take() {
            if let Some(first) = &self.first_page {
                let defaults = DocumentPageConfig::default_config();
                let current = defaults.resolve_page(first);
                let next = defaults.resolve_page(&self.page);
                if current.requires_new_sheet(&next) {
                    self.boundary(source, boundary);
                } else {
                    PageTextRun::record(
                        &mut self.text_runs,
                        boundary.line,
                        &current.default_text_style,
                        &next.default_text_style,
                    );
                }
            }
        }
        if self.first_page.is_none() {
            self.first_page = Some(self.page.clone());
            // Consume a reset only once, at the first nonempty block.
            if self.page.page_number_reset.take().is_some() {
                for parent in &mut self.parent_pages {
                    parent.page_number_reset = None;
                }
            }
        }
    }

    fn apply(
        &mut self,
        source: &str,
        pending: &PendingKmarkScopePrelude,
        opening: Option<KmarkScopeParams>,
    ) {
        let directive = &pending.bundle.page_directive;
        if self.first_page.is_some()
            && self.pending_boundary.is_none()
            && directive.has_page_directive()
        {
            self.pending_boundary = Some(self.marker(pending.start, pending.start, pending.line));
        }
        let single = opening.is_none();
        if let Some(scope) = opening {
            self.parent_pages.push(self.page.clone());
            self.styles.scopes.push(scope);
        }
        self.page.overlay(directive);
        if single && (pending.bundle.toc.enabled == Some(true) || pending.bundle.dummy.is_some()) {
            self.content(source);
        }
    }

    fn close_scope(&mut self, end_line: usize, span: MarkdownLineSpan) {
        let Some(parent) = self.parent_pages.pop() else {
            return;
        };
        self.styles.scopes.pop();
        if self.first_page.is_some() && self.pending_boundary.is_none() && self.page != parent {
            self.pending_boundary = Some(self.marker(span.start, span.end, end_line + 1));
        }
        self.page = parent;
    }
}

fn split_markdown_pages(content: &str) -> MarkdownPageSegments {
    let mut state = PageSplitState::default();
    let mut explicit_break_lines = Vec::new();
    let mut source_section_page_ranges = Vec::new();
    let mut section_start = 0;
    let mut pending: Option<PendingKmarkScopePrelude> = None;
    let mut fence = None;
    let mut in_comment = false;
    let comments = if content.contains(PAGE_BREAK_TOKEN_OPEN) {
        markdown_comment_index(content)
    } else {
        MarkdownCommentIndex::default()
    };
    for (line_index, end_line, span) in logical_markdown_lines(content, &comments) {
        let line = &content[span.start..span.content_end];
        if in_comment {
            in_comment = !line.contains(PAGE_BREAK_TOKEN_CLOSE);
            continue;
        }
        if let Some(marker) = fence {
            if is_markdown_fence_close(line, marker) {
                fence = None;
            }
            continue;
        }
        if is_unclosed_html_comment_line(line) {
            in_comment = !begins_named_kmark_comment(line);
            continue;
        }
        let standalone = is_standalone_html_comment_line(line)
            && protected_range_at(
                &comments.protected,
                span.start + line.len() - line.trim_start().len(),
            )
            .is_none();
        let is_break = standalone && is_page_break_line(line);
        if standalone && !is_break {
            let Some(comment) = parse_kmark_comment(line) else {
                continue;
            };
            if !matches!(comment, KmarkComment::Params(_))
                && pending
                    .as_ref()
                    .is_some_and(|p| p.bundle.toc.enabled == Some(true))
            {
                if let Some(toc) = pending.take() {
                    state.apply(content, &toc, None);
                }
            }
            match comment {
                KmarkComment::ScopeEnd => {
                    pending = None;
                    state.close_scope(end_line, span);
                }
                KmarkComment::Params(bundle) => {
                    let single = pending.get_or_insert_with(|| {
                        PendingKmarkScopePrelude::at(span.start, line_index)
                    });
                    single.bundle.merge(&bundle);
                    // A sample terminates its own prelude. Consecutive samples are distinct blocks.
                    if single.bundle.dummy.is_some() {
                        state.apply(content, single, None);
                        pending = None;
                    }
                }
                KmarkComment::Define { name, bundle } => {
                    let mut combined = pending.take().map(|p| p.bundle).unwrap_or_default();
                    combined.merge(&bundle);
                    let params = combined.layer(&state.styles.presets).resolved_params();
                    std::sync::Arc::make_mut(&mut state.styles.presets).insert(name, params);
                }
                KmarkComment::ScopeStart(bundle) => {
                    let mut opener = pending
                        .take()
                        .unwrap_or_else(|| PendingKmarkScopePrelude::at(span.start, line_index));
                    let scope = opener.bundle.scope_params(&bundle, &state.styles.presets);
                    opener.bundle.merge(&bundle);
                    state.apply(content, &opener, Some(scope));
                }
            }
            continue;
        }
        if let Some(directive) = pending.take() {
            state.apply(content, &directive, None);
        }
        if is_break {
            explicit_break_lines.push(line_index);
            state.boundary(content, state.marker(span.start, span.end, line_index + 1));
            source_section_page_ranges.push(section_start..state.segments.len());
            section_start = state.segments.len();
        } else if !line.trim().is_empty() {
            fence = parse_markdown_fence_open(line);
            state.content(content);
        }
    }
    if let Some(directive) = pending {
        state.apply(content, &directive, None);
    }
    state.boundary(content, state.marker(content.len(), content.len(), 0));
    if state.segments.is_empty() {
        state.segments.push(MarkdownPageSegment {
            content: String::new(),
            line_offset: 0,
            page_directive: state.page,
            text_runs: Vec::new(),
            inherited: KmarkInheritedStyles::default(),
        });
    }
    source_section_page_ranges.push(section_start..state.segments.len());
    MarkdownPageSegments {
        segments: state.segments,
        explicit_break_lines,
        source_section_page_ranges,
    }
}

fn collect_markdown_line_spans(content: &str) -> Vec<MarkdownLineSpan> {
    let mut line_spans = Vec::new();
    let mut start = 0;
    let bytes = content.as_bytes();

    while start < content.len() {
        let mut end = start;

        while end < content.len() && bytes[end] != b'\n' {
            end += 1;
        }

        let mut content_end = end;
        if content_end > start && bytes[content_end - 1] == b'\r' {
            content_end -= 1;
        }

        let line_end = if end < content.len() { end + 1 } else { end };

        line_spans.push(MarkdownLineSpan {
            start,
            content_end,
            end: line_end,
        });

        start = line_end;
    }

    line_spans
}

fn strip_markdown_fence_indent(line: &str) -> Option<&str> {
    let indent_width = line
        .chars()
        .take_while(|character| *character == ' ')
        .count();

    if indent_width > 3 {
        return None;
    }

    Some(&line[indent_width..])
}

fn parse_markdown_fence_open(line: &str) -> Option<MarkdownFence> {
    let rest = strip_markdown_fence_indent(line)?;
    let marker = rest.chars().next()?;

    if marker != '`' && marker != '~' {
        return None;
    }

    let length = rest
        .chars()
        .take_while(|character| *character == marker)
        .count();
    if length < 3 {
        return None;
    }

    let info = &rest[marker.len_utf8() * length..];
    if marker == '`' && info.contains('`') {
        return None;
    }

    Some(MarkdownFence { marker, length })
}

fn is_markdown_fence_close(line: &str, fence: MarkdownFence) -> bool {
    let Some(rest) = strip_markdown_fence_indent(line) else {
        return false;
    };

    let length = rest
        .chars()
        .take_while(|character| *character == fence.marker)
        .count();

    length >= fence.length && rest[fence.marker.len_utf8() * length..].trim().is_empty()
}

pub(crate) fn is_page_break_line(line: &str) -> bool {
    let Some(remainder) = line.strip_prefix(PAGE_BREAK_TOKEN_OPEN) else {
        return false;
    };
    let Some(close_offset) = remainder.find(PAGE_BREAK_TOKEN_CLOSE) else {
        return false;
    };

    let token_end = PAGE_BREAK_TOKEN_OPEN.len() + close_offset + PAGE_BREAK_TOKEN_CLOSE.len();
    let token = &line[..token_end];

    is_page_break_token(token) && line[token_end..].trim().is_empty()
}

fn is_unclosed_html_comment_line(line: &str) -> bool {
    let Some(rest) = strip_markdown_fence_indent(line) else {
        return false;
    };

    rest.starts_with(PAGE_BREAK_TOKEN_OPEN) && !rest.contains(PAGE_BREAK_TOKEN_CLOSE)
}

fn is_standalone_html_comment_line(line: &str) -> bool {
    let Some(rest) = strip_markdown_fence_indent(line) else {
        return false;
    };
    let trimmed = rest.trim_end();

    let Some(remainder) = trimmed.strip_prefix(PAGE_BREAK_TOKEN_OPEN) else {
        return false;
    };
    let Some(close_offset) = remainder.find(PAGE_BREAK_TOKEN_CLOSE) else {
        return false;
    };
    let token_end = PAGE_BREAK_TOKEN_OPEN.len() + close_offset + PAGE_BREAK_TOKEN_CLOSE.len();

    token_end == trimmed.len()
}

pub(crate) fn parse_kmark_comment_body(line: &str) -> Option<&str> {
    let trimmed = line.trim();
    let remainder = trimmed.strip_prefix(PAGE_BREAK_TOKEN_OPEN)?;
    let close_offset = remainder.find(PAGE_BREAK_TOKEN_CLOSE)?;
    let token_end = PAGE_BREAK_TOKEN_OPEN.len() + close_offset + PAGE_BREAK_TOKEN_CLOSE.len();
    if token_end != trimmed.len() {
        return None;
    }
    if let Some((first, _)) = trimmed.split_once('\n') {
        if !begins_named_kmark_comment(first) {
            return None;
        }
    }
    let body =
        trimmed[PAGE_BREAK_TOKEN_OPEN.len()..trimmed.len() - PAGE_BREAK_TOKEN_CLOSE.len()].trim();

    parse_kmark_directive_remainder(body, &DEFAULT_KMARK_SCOPE_SYNTAX_CONFIG)
}

impl<'a> HtmlEmitter<'a> {
    fn new(
        preprocessed: &'a PreprocessedMarkdown,
        line_offset: usize,
        markdown_file_path: Option<&'a str>,
        model_assets: &'a dyn ModelAssets,
        context: &'a PreviewDocumentContext,
        next_mermaid_block_index: usize,
    ) -> Self {
        Self {
            content: &preprocessed.content,
            line_offset,
            source_line_by_clean_line: &preprocessed.source_line_by_clean_line,
            markdown_file_path,
            model_assets,
            target: context.target,
            text_runs: &[],
            paper_text: None,
            tag_depth: 0,
            container_depth: 0,
            mixed_list: false,
            syntax: context.syntax,
            heading_document: &context.headings,
            heading_number_document: &context.heading_numbers,
            line_starts: collect_line_starts(&preprocessed.content),
            html: String::new(),
            blockquote_stack: Vec::new(),
            callout_stack: Vec::new(),
            image_stack: Vec::new(),
            suppressed_link_depth: 0,
            suppressed_html_text_depth: 0,
            table_section: TableSection::Head,
            table_alignments: Vec::new(),
            table_valign: None,
            table_cell_index: 0,
            table_body_open: false,
            table_html_start: None,
            table_source_start: None,
            footnote_numbers: HashMap::new(),
            footnote_reference_ids: HashMap::new(),
            footnote_reference_render_counts: HashMap::new(),
            footnote_definition_stack: Vec::new(),
            paragraph_context: None,
            kmark_presets: Default::default(),
            kmark_scope_stack: Vec::new(),
            kmark_inline_scope_stack: Vec::new(),
            strike_depth: 0,
            underline_depth: 0,
            source_underline_depth: 0,
            paired_underline_tags: HashSet::new(),
            has_inline_styles: preprocessed.kmark_directives.iter().any(|d| d.is_inline),
            pending_kmark_params: None,
            active_kmark_single_block: None,
            pending_item_media: None,
            pending_kmark_block_style: None,
            pending_kmark_image_paragraph_style: None,
            pending_kmark_page_valign: None,
            in_code_block: false,
            active_mermaid_block: None,
            active_generated_svg_block: None,
            next_mermaid_block_index,
            definition_list_title_line: None,
        }
    }

    fn prepare_inline_events(&mut self, events: &[OwnedEvent]) {
        let mut underlines = UnderlinePairs::default();
        for owned_event in events {
            if let Some([open, close]) = underlines.observe(&owned_event.event, &owned_event.range)
            {
                self.paired_underline_tags.extend([open.start, close.start]);
            }
            match &owned_event.event {
                Event::FootnoteReference(label) => {
                    let label = label.to_string();
                    let number = self.resolve_footnote_number(&label);
                    let entry = self.footnote_reference_ids.entry(label).or_default();
                    entry.push(footnote_reference_id(number, entry.len() + 1));
                }
                Event::Start(Tag::FootnoteDefinition(label)) => {
                    self.resolve_footnote_number(label.as_ref());
                }
                _ => {}
            }
        }
    }

    fn render(mut self, events: Vec<OwnedEvent>, groups: Vec<BlockEvents>) -> HtmlRenderOutput {
        let mut groups = groups.into_iter().peekable();
        let mut ends = Vec::new();
        for (index, owned_event) in events.into_iter().enumerate() {
            if let Some(group) = groups.next_if(|g| g.events.start == index) {
                self.start_source_block(owned_event.range.start, group.start_line);
                ends.push(group.events.end);
            }
            self.push_event(owned_event);
            while ends.last() == Some(&(index + 1)) {
                self.flush_pending_kmark_toc();
                self.close_scope(ScopeOrigin::SourceBlock);
                ends.pop();
            }
        }

        self.flush_pending_kmark_toc();
        self.finish_mermaid_block();
        self.finish_generated_svg_block();
        self.close_active_kmark_single_block();
        self.close_unclosed_kmark_scopes();
        HtmlRenderOutput {
            html: self.html,
            next_mermaid_block_index: self.next_mermaid_block_index,
        }
    }

    fn push_event(&mut self, owned: OwnedEvent) {
        let OwnedEvent {
            event,
            range,
            source_line_range,
            continuation,
        } = owned;
        if matches!(event, Event::Html(_) | Event::InlineHtml(_)) {
            self.push_html_event(event, range, source_line_range);
            return;
        }

        self.flush_pending_kmark_toc();
        self.invalidate_pending_kmark_params_before_event(&event, &range);

        match event {
            Event::Start(tag) => {
                // Nested elements inherit the block's base font. Reapplying it
                // would override relative sizes in lists, quotes and tables.
                if !self.text_runs.is_empty() {
                    if self.tag_depth == 0 {
                        let line = self.resolve_range_start_line(range.clone());
                        // CommonMark may join items across standalone
                        // comments. Keep one list and style its items.
                        self.mixed_list = matches!(tag, Tag::List(_))
                            && PageTextRun::changes_between(
                                self.text_runs,
                                line,
                                self.resolve_range_end_line(range.clone()),
                            );
                        if !self.mixed_list {
                            self.paper_text = PageTextRun::at(self.text_runs, line);
                        }
                    } else if self.mixed_list && self.tag_depth == 1 && matches!(tag, Tag::Item) {
                        self.paper_text = PageTextRun::at(
                            self.text_runs,
                            self.resolve_range_start_line(range.clone()),
                        );
                    }
                }
                let container = is_markdown_container(tag.to_end());
                self.start_tag(tag, &range, continuation);
                self.container_depth += usize::from(container);
                self.paper_text = None;
                self.tag_depth += 1;
            }
            Event::End(tag_end) => {
                self.tag_depth -= 1;
                self.container_depth -= usize::from(is_markdown_container(tag_end));
                self.end_tag(tag_end, &range, continuation != Continuation::None);
            }
            Event::Text(text) => self.push_text_event(&text, &range),
            Event::Code(text) => self.push_code_event(&text, &range),
            Event::SoftBreak => self.push_soft_break_event(&range),
            Event::HardBreak => self.push_hard_break_event(&range),
            Event::Rule => {
                // A rule has no Start/End pair to consume a local directive.
                let layer = self
                    .take_pending_kmark_bundle()
                    .map(|bundle| self.resolve_kmark_bundle_layer(&bundle));
                let params = self.resolve_params_with_layers(layer.as_ref(), None);
                let decoration = KmarkRootDecoration {
                    style: params.to_single_block_root_style(),
                    page_valign: params.page.valign,
                    paper_text: None,
                };
                self.push_raw(&format!(
                    "<hr{}{} />",
                    self.source_line_attributes(&range),
                    decoration.attributes_with_optional_class(),
                ));
            }
            Event::FootnoteReference(label) => self.push_footnote_reference(label.as_ref()),
            Event::TaskListMarker(checked) => self.push_task_list_marker(checked),
            Event::InlineMath(text) => self.push_math_text(MarkdownMathDisplay::Inline, &text),
            Event::DisplayMath(text) => self.push_math_text(MarkdownMathDisplay::Block, &text),
            Event::Html(_) | Event::InlineHtml(_) => unreachable!("html handled earlier"),
        }
    }

    fn push_html_event(
        &mut self,
        event: Event<'static>,
        range: Range<usize>,
        source_line_range: Option<(usize, usize)>,
    ) {
        let is_inline_context = matches!(event, Event::InlineHtml(_));
        let html = match event {
            Event::Html(html) | Event::InlineHtml(html) => html,
            _ => return,
        };

        if let Some(comment) = source_line_range.and_then(|_| parse_kmark_comment(html.as_ref())) {
            self.apply_kmark_comment(comment, range.clone(), source_line_range, is_inline_context);
            return;
        }

        if is_inline_context && self.suppressed_html_text_depth == 0 {
            if let Some(open) = crate::underline_html_tag(&html) {
                if self.paired_underline_tags.contains(&range.start) {
                    self.set_source_underline(open);
                }
                return;
            }
        }

        if self.suppressed_html_text_depth == 0 && is_html_line_break(html.as_ref()) {
            self.flush_pending_kmark_toc();
            self.pending_kmark_params = None;
            self.ensure_callout_marker_paragraph_open();
            self.push_hard_break();
            return;
        }

        self.flush_pending_kmark_toc();
        self.pending_kmark_params = None;
        underline::update_suppression(&mut self.suppressed_html_text_depth, html.as_ref());
    }

    fn push_footnote_reference(&mut self, label: &str) {
        let number = self.resolve_footnote_number(label);

        if let Some(image_context) = self.image_stack.last_mut() {
            image_context.alt_text.push('[');
            image_context.alt_text.push_str(&number.to_string());
            image_context.alt_text.push(']');
            return;
        }

        self.ensure_callout_marker_paragraph_open();
        self.mark_paragraph_non_image_content();

        let occurrence_index = {
            let count = self
                .footnote_reference_render_counts
                .entry(label.to_owned())
                .or_insert(0);
            let current = *count;
            *count += 1;
            current
        };
        let reference_id = self
            .footnote_reference_ids
            .get(label)
            .and_then(|ids| ids.get(occurrence_index))
            .cloned()
            .unwrap_or_else(|| footnote_reference_id(number, occurrence_index + 1));

        self.push_raw(&format!(
            "<sup class=\"footnote-reference\" id=\"{}\"><a href=\"#{}\">{}</a></sup>",
            escape_html(&reference_id),
            footnote_definition_id(number),
            number,
        ));
    }

    fn start_tag(&mut self, tag: Tag<'static>, range: &Range<usize>, continuation: Continuation) {
        if self.is_collecting_image_alt_text() {
            if matches!(tag, Tag::Image { .. }) {
                self.image_stack.push(ImageContext {
                    raw_destination_url: String::new(),
                    destination_url: None,
                    title: String::new(),
                    alt_text: String::new(),
                    style: None,
                    video: KmarkVideoParams::default(),
                    model: KmarkModelParams::default(),
                    source_line_attributes: String::new(),
                });
            }
            return;
        }

        self.track_active_kmark_single_block_nested_start(&tag);
        self.start_pending_kmark_single_block(&tag, range.start);

        match tag {
            Tag::Paragraph => {
                if self.is_inside_footnote_definition() {
                    let paragraph_count = self.begin_footnote_paragraph();
                    if paragraph_count > 1 {
                        self.push_raw("<p>");
                        self.paragraph_context = Some(ParagraphContext {
                            open_tag_start: self.html.len() - "<p>".len(),
                            source_line_end: 0,
                            image_count: 0,
                            contains_non_image_content: false,
                            soft_break_ranges: Vec::new(),
                            block_decoration: KmarkRootDecoration::default(),
                            image_paragraph_decoration: KmarkRootDecoration::default(),
                        });
                    }
                    return;
                }
                let kmark_decorations = self.take_pending_kmark_paragraph_decorations();
                let paragraph_open_tag = format!("<p{}>", self.source_line_attributes(range),);
                if self.delay_callout_marker_paragraph_if_needed(paragraph_open_tag.clone(), range)
                {
                    return;
                }
                let open_tag_start = self.html.len();
                self.push_raw(&paragraph_open_tag);
                self.paragraph_context = Some(ParagraphContext {
                    open_tag_start,
                    source_line_end: self.resolve_range_end_line(range.clone()),
                    image_count: 0,
                    contains_non_image_content: false,
                    soft_break_ranges: Vec::new(),
                    block_decoration: kmark_decorations.block,
                    image_paragraph_decoration: kmark_decorations.image_paragraph,
                });
            }
            Tag::Heading {
                level,
                id,
                classes,
                attrs,
            } => {
                let decoration = self.take_pending_kmark_block_decoration();
                let source_line = self.resolve_range_start_line(range.clone());
                let mut html = format!("<{level}{}", self.source_line_attributes(range));
                if let Some(id) = id {
                    html.push_str(" id=\"");
                    html.push_str(&escape_html(&id));
                    html.push('"');
                } else if let Some(id) = self.heading_document.generated_heading_id(source_line) {
                    html.push_str(" id=\"");
                    html.push_str(&escape_html(id));
                    html.push('"');
                }
                if !classes.is_empty() || decoration.page_valign.is_some() {
                    html.push_str(" class=\"");
                    for (index, class_name) in classes.iter().enumerate() {
                        if index > 0 {
                            html.push(' ');
                        }
                        html.push_str(&escape_html(class_name));
                    }
                    let page_class_suffix = decoration.class_suffix();
                    if classes.is_empty() {
                        html.push_str(page_class_suffix.trim_start());
                    } else {
                        html.push_str(&page_class_suffix);
                    }
                    html.push('"');
                }
                html.push_str(&decoration.data_and_style_attributes());
                for (attribute, value) in attrs {
                    html.push(' ');
                    html.push_str(&escape_html(&attribute));
                    html.push_str("=\"");
                    if let Some(value) = value {
                        html.push_str(&escape_html(&value));
                    }
                    html.push('"');
                }
                html.push('>');
                self.push_raw(&html);
                if let Some(number_text) = self
                    .heading_number_document
                    .heading_number_text(source_line)
                {
                    self.push_raw("<span class=\"kmark-heading-number\">");
                    self.push_raw(&escape_html(number_text));
                    self.push_raw("</span>");
                }
            }
            Tag::BlockQuote(_) => {
                if let Some(callout_start) =
                    parse_callout_start(self.content, range, self.blockquote_stack.len())
                {
                    self.start_callout(callout_start, range);
                    self.blockquote_stack.push(BlockQuoteRenderKind::Callout);
                } else {
                    let mut html = format!("<blockquote{}", self.source_line_attributes(range));
                    html.push_str(&self.take_pending_kmark_block_attributes());
                    html.push('>');
                    self.push_raw(&html);
                    self.blockquote_stack.push(BlockQuoteRenderKind::Normal);
                }
            }
            Tag::CodeBlock(kind) => {
                if is_mermaid_code_block(&kind) {
                    self.start_mermaid_block(range);
                    return;
                }
                if is_plantuml_code_block(&kind) {
                    self.start_generated_svg_block(range, GeneratedSvgEngine::PlantUml);
                    return;
                }
                if is_dot_code_block(&kind) {
                    self.start_generated_svg_block(range, GeneratedSvgEngine::Dot);
                    return;
                }

                self.in_code_block = true;
                let mut html = format!(
                    "<pre{}{}><code",
                    self.source_line_attributes(range),
                    self.take_pending_kmark_block_attributes(),
                );
                if let Some(language) = code_block_language(&kind) {
                    html.push_str(" class=\"language-");
                    html.push_str(&escape_html(&language));
                    html.push('"');
                }
                html.push('>');
                self.push_raw(&html);
            }
            Tag::HtmlBlock => {
                self.suppressed_html_text_depth += 1;
            }
            Tag::List(Some(1)) => {
                let attributes = self.take_pending_kmark_block_attributes();
                self.push_raw(&format!("<ol{}>", attributes));
            }
            Tag::List(Some(start)) => {
                let attributes = self.take_pending_kmark_block_attributes();
                self.push_raw(&format!("<ol start=\"{start}\"{}>", attributes));
            }
            Tag::List(None) => {
                let attributes = self.take_pending_kmark_block_attributes();
                self.push_raw(&format!("<ul{}>", attributes));
            }
            Tag::Item => {
                let mut attributes = self.source_line_attributes(range);
                attributes.push_str(match continuation {
                    Continuation::None => "",
                    Continuation::Block => " class=\"kmark-li-continuation\"",
                    Continuation::TaskItem => {
                        " class=\"kmark-li-continuation kmark-task-continuation\""
                    }
                });
                let mut decoration = KmarkRootDecoration {
                    paper_text: self.paper_text.map(str::to_owned),
                    ..Default::default()
                };
                self.pending_item_media = None;
                // CommonMark can join items across a single directive. Keep
                // its text local to this item, and its media options local to
                // the first image on the attached line.
                if let Some(mut layer) = self.take_pending_kmark_layer_for_image(range.start) {
                    let mut params = layer.clone().resolved_params();
                    let line = self.resolve_offset_clean_line(range.start);
                    let media = source_line_text(self.content, &self.line_starts, line)
                        .is_some_and(starts_media_list_item);
                    if media {
                        params.block = KmarkBoxParams::default();
                    } else {
                        layer.direct.block = KmarkBoxParams::default();
                        layer.preset.block = KmarkBoxParams::default();
                    }
                    self.pending_item_media = Some((line, Box::new(layer)));
                    decoration.style = params.to_single_block_root_style();
                    if params.text != KmarkTextParams::default() {
                        self.kmark_scope_stack.push(KmarkScopeContext {
                            origin: ScopeOrigin::ListItem(self.tag_depth),
                            defaults: KmarkParams {
                                text: params.text,
                                ..Default::default()
                            },
                            container_depth: self.container_depth,
                            renders_wrapper: false,
                            ratio_grid: None,
                        });
                    }
                }
                attributes.push_str(&decoration.style_attribute());
                self.push_raw(&format!("<li{attributes}>"));
            }
            Tag::FootnoteDefinition(label) => {
                let label = label.to_string();
                let number = self.resolve_footnote_number(&label);
                self.footnote_definition_stack
                    .push(FootnoteDefinitionContext {
                        label,
                        paragraph_count: 0,
                    });
                let source_line_attributes = self.source_line_attributes(range);
                let decoration = self.take_pending_kmark_block_decoration();
                if continuation != Continuation::None {
                    self.push_raw(&format!(
                        "<div class=\"footnote-definition{}\"{}{}>",
                        decoration.class_suffix(),
                        source_line_attributes,
                        decoration.data_and_style_attributes(),
                    ));
                    return;
                }
                self.push_raw(&format!(
                    "<div class=\"footnote-definition{}\" id=\"{}\"{}{}><sup class=\"footnote-definition-label\">{}</sup>",
                    decoration.class_suffix(),
                    footnote_definition_id(number),
                    source_line_attributes,
                    decoration.data_and_style_attributes(),
                    number,
                ));
            }
            Tag::DefinitionList => {
                let attributes = self.take_pending_kmark_block_attributes();
                self.push_raw(&format!(
                    "<dl{}{}>",
                    self.source_line_attributes(range),
                    attributes,
                ));
            }
            Tag::DefinitionListTitle => {
                self.start_definition_list_title(range);
            }
            Tag::DefinitionListDefinition => {
                self.push_raw(&format!("<dd{}>", self.source_line_attributes(range)));
            }
            Tag::Table(alignments) => {
                self.table_alignments = alignments;
                self.table_section = TableSection::Head;
                self.table_cell_index = 0;
                self.table_body_open = false;
                self.table_html_start = Some(self.html.len());
                self.table_source_start = Some(range.start);
                self.start_table();
            }
            Tag::TableHead => {
                self.table_section = TableSection::Head;
                self.table_cell_index = 0;
                self.push_raw(&format!(
                    "<thead><tr{}>",
                    self.source_line_attributes(range),
                ));
            }
            Tag::TableRow => {
                self.table_cell_index = 0;
                self.push_raw(&format!("<tr{}>", self.source_line_attributes(range)));
            }
            Tag::TableCell => {
                let tag_name = match self.table_section {
                    TableSection::Head => "th",
                    TableSection::Body => "td",
                };
                let mut html = format!("<{tag_name}");
                let mut rules = Vec::new();
                // Markdown column markers override the table's inherited default.
                match self.table_alignments.get(self.table_cell_index) {
                    Some(Alignment::Left) => rules.push("text-align: left"),
                    Some(Alignment::Center) => rules.push("text-align: center"),
                    Some(Alignment::Right) => rules.push("text-align: right"),
                    _ => {}
                }
                match self.table_valign {
                    Some(KmarkValign::Top) => rules.push("vertical-align: top"),
                    Some(KmarkValign::Center) => rules.push("vertical-align: middle"),
                    Some(KmarkValign::Bottom) => rules.push("vertical-align: bottom"),
                    Some(KmarkValign::Stretch) | None => {}
                }
                if !rules.is_empty() {
                    html.push_str(" style=\"");
                    html.push_str(&rules.join(";"));
                    html.push('"');
                }
                html.push('>');
                self.table_cell_index += 1;
                self.push_raw(&html);
            }
            Tag::Emphasis if self.is_underline(range, 1) => self.set_source_underline(true),
            Tag::Strong if self.is_underline(range, 2) => self.set_source_underline(true),
            Tag::Emphasis => {
                self.push_raw(if self.active_block_text().font_style.is_some() {
                    "<em style=\"font-style:inherit\">"
                } else {
                    "<em>"
                });
            }
            Tag::Strong => {
                self.push_raw(if self.active_block_text().font_weight.is_some() {
                    "<strong style=\"font-weight:inherit\">"
                } else {
                    "<strong>"
                });
            }
            Tag::Strikethrough => {
                if self.has_inline_styles || self.active_block_text().strike.is_some() {
                    self.strike_depth += 1;
                    self.push_raw("<del style=\"text-decoration:none\">");
                } else {
                    self.push_raw("<del>");
                }
            }
            Tag::Superscript => self.push_raw("<sup>"),
            Tag::Subscript => self.push_raw("<sub>"),
            Tag::Link {
                link_type,
                dest_url,
                title,
                ..
            } => {
                let attachment = self.target == RenderTarget::Portable
                    && link_type != LinkType::Email
                    && is_local_attachment(&dest_url);
                if !attachment && !is_safe_url(&dest_url) {
                    self.suppressed_link_depth += 1;
                    return;
                }

                let href = match link_type {
                    LinkType::Email => format!("mailto:{dest_url}"),
                    _ => dest_url.to_string(),
                };
                let mut html = if attachment {
                    format!(
                        "<a data-kmark-attachment-source=\"{}\"{}",
                        escape_html(&href),
                        self.source_line_attributes(range),
                    )
                } else if href.starts_with('#') {
                    format!("<a href=\"{}\"", escape_html(&href))
                } else {
                    format!(
                        "<a href=\"{}\" target=\"_blank\" rel=\"{}\"",
                        escape_html(&href),
                        LINK_REL,
                    )
                };
                let base = self.active_block_text();
                let mut rules = String::new();
                if self.has_inline_styles || base.underline.is_some() {
                    self.underline_depth += 1;
                    rules.push_str("text-decoration:none;");
                }
                if base.color.is_some() {
                    rules.push_str("color:inherit;");
                }
                if !rules.is_empty() {
                    html.push_str(&format!(" style=\"{rules}\""));
                }
                if !title.is_empty() {
                    html.push_str(" title=\"");
                    html.push_str(&escape_html(&title));
                    html.push('"');
                }
                html.push('>');
                self.push_raw(&html);
            }
            Tag::Image {
                dest_url, title, ..
            } => {
                self.ensure_callout_marker_paragraph_open();
                self.mark_paragraph_image();
                let source_line_attributes = self.source_line_attributes(range);
                let single_layer = self.take_pending_kmark_layer_for_image(range.start);
                let resolved_params = self.take_visual_params(single_layer.as_ref(), range.start);
                let raw_destination_url = dest_url.to_string();
                let image_style = if is_model_destination_url(&raw_destination_url) {
                    resolved_params.to_model_style()
                } else {
                    resolved_params.to_image_style()
                };
                self.image_stack.push(ImageContext {
                    raw_destination_url,
                    destination_url: resolve_image_destination_url(
                        &dest_url,
                        self.markdown_file_path,
                    ),
                    title: title.to_string(),
                    alt_text: String::new(),
                    style: image_style,
                    video: resolved_params.video,
                    model: resolved_params.model,
                    source_line_attributes,
                });
            }
            Tag::MetadataBlock(kind) => {
                let attributes = self.take_pending_kmark_block_attributes();
                self.push_raw(&format!(
                    "<section data-metadata-block=\"{}\"{}>",
                    metadata_block_name(kind),
                    attributes,
                ));
            }
        }
    }

    fn end_tag(&mut self, tag_end: TagEnd, range: &Range<usize>, continuation: bool) {
        if self.is_collecting_image_alt_text() {
            if matches!(tag_end, TagEnd::Image) {
                self.finish_image();
            }
            return;
        }

        if matches!(
            tag_end,
            TagEnd::Paragraph
                | TagEnd::Heading(_)
                | TagEnd::TableCell
                | TagEnd::Item
                | TagEnd::DefinitionListTitle
                | TagEnd::DefinitionListDefinition
        ) {
            while !self.kmark_inline_scope_stack.is_empty() {
                self.close_kmark_inline_scope();
            }
        }
        let should_close_kmark_single_block = self.should_close_active_kmark_single_block(&tag_end);

        match tag_end {
            TagEnd::Paragraph => {
                if self.skip_unopened_callout_marker_paragraph() {
                    return;
                }
                if self.is_inside_footnote_definition() {
                    if self.current_footnote_paragraph_count() > 1 {
                        self.finalize_paragraph_context();
                        self.push_raw("</p>");
                    }
                } else {
                    self.update_paragraph_source_line_end(
                        self.resolve_range_end_line(range.clone()),
                    );
                    self.finalize_paragraph_context();
                    self.push_raw("</p>");
                }
                self.finish_open_callout_marker_paragraph();
            }
            TagEnd::Heading(level) => self.push_raw(&format!("</{level}>")),
            TagEnd::BlockQuote(_) => match self
                .blockquote_stack
                .pop()
                .unwrap_or(BlockQuoteRenderKind::Normal)
            {
                BlockQuoteRenderKind::Normal => self.push_raw("</blockquote>"),
                BlockQuoteRenderKind::Callout => self.finish_callout(),
            },
            TagEnd::CodeBlock => {
                if self.active_mermaid_block.is_some() {
                    self.finish_mermaid_block();
                } else if self.active_generated_svg_block.is_some() {
                    self.finish_generated_svg_block();
                } else {
                    self.in_code_block = false;
                    self.push_raw("</code></pre>");
                }
            }
            TagEnd::HtmlBlock => {
                self.suppressed_html_text_depth = self.suppressed_html_text_depth.saturating_sub(1);
            }
            TagEnd::List(true) => self.push_raw("</ol>"),
            TagEnd::List(false) => self.push_raw("</ul>"),
            TagEnd::Item => {
                self.pending_item_media = None;
                self.close_scope(ScopeOrigin::ListItem(self.tag_depth));
                self.push_raw("</li>");
            }
            TagEnd::FootnoteDefinition => self.finish_footnote_definition(continuation),
            TagEnd::DefinitionList => self.push_raw("</dl>"),
            TagEnd::DefinitionListTitle => self.finish_definition_list_title(),
            TagEnd::DefinitionListDefinition => self.push_raw("</dd>"),
            TagEnd::Table => {
                if self.table_body_open {
                    self.push_raw("</tbody>");
                }
                self.push_raw("</table>");
                self.table_alignments.clear();
                self.table_cell_index = 0;
                self.table_body_open = false;
                self.apply_table_merges();
            }
            TagEnd::TableHead => {
                self.table_section = TableSection::Body;
                self.table_cell_index = 0;
                self.table_body_open = true;
                self.push_raw("</tr></thead><tbody>");
            }
            TagEnd::TableRow => self.push_raw("</tr>"),
            TagEnd::TableCell => {
                let tag_name = match self.table_section {
                    TableSection::Head => "th",
                    TableSection::Body => "td",
                };
                self.push_raw(&format!("</{tag_name}>"));
            }
            TagEnd::Emphasis if self.is_underline(range, 1) => self.set_source_underline(false),
            TagEnd::Strong if self.is_underline(range, 2) => self.set_source_underline(false),
            TagEnd::Emphasis => self.push_raw("</em>"),
            TagEnd::Strong => self.push_raw("</strong>"),
            TagEnd::Strikethrough => {
                self.strike_depth = self.strike_depth.saturating_sub(1);
                self.push_raw("</del>");
            }
            TagEnd::Superscript => self.push_raw("</sup>"),
            TagEnd::Subscript => self.push_raw("</sub>"),
            TagEnd::Link => {
                if self.suppressed_link_depth > 0 {
                    self.suppressed_link_depth -= 1;
                } else {
                    self.underline_depth = self.underline_depth.saturating_sub(1);
                    self.push_raw("</a>");
                }
            }
            TagEnd::Image => self.finish_image(),
            TagEnd::MetadataBlock(_) => self.push_raw("</section>"),
        }

        if should_close_kmark_single_block {
            self.close_active_kmark_single_block();
        }
    }

    fn start_mermaid_block(&mut self, range: &Range<usize>) {
        let index = self.next_mermaid_block_index;
        self.next_mermaid_block_index += 1;
        let params = self.resolve_active_block_params();
        let page_valign = self
            .active_kmark_single_block
            .is_some()
            .then_some(params.page.valign)
            .flatten();
        let decoration = KmarkMermaidDecoration {
            generated_svg: KmarkGeneratedSvgDecoration {
                root: KmarkRootDecoration {
                    style: params.to_mermaid_block_root_style(),
                    page_valign,
                    paper_text: self.paper_text.map(str::to_owned),
                },
                svg_style: params.to_generated_svg_style(params.mermaid.background.is_some()),
                has_image_params: params.block.has_box_directives(),
            },
            params: params.mermaid.clone(),
        };
        self.clear_pending_kmark_render_state();
        self.active_mermaid_block = Some(ActiveMermaidBlock {
            index,
            source: String::new(),
            source_line_start: self.resolve_range_start_line(range.clone()),
            source_line_end: self.resolve_range_end_line(range.clone()),
            decoration,
        });
    }

    fn append_generated_svg_source(&mut self, text: &str) -> bool {
        if let Some(block) = self.active_mermaid_block.as_mut() {
            block.source.push_str(text);
            return true;
        }
        if let Some(block) = self.active_generated_svg_block.as_mut() {
            block.source.push_str(text);
            return true;
        }
        false
    }

    fn finish_mermaid_block(&mut self) {
        let Some(block) = self.active_mermaid_block.take() else {
            return;
        };

        self.push_raw(&format!(
            "<div id=\"kmark-mermaid-{index}\" class=\"kmark-mermaid-block{class_suffix} kmark-generated-svg-block\" data-kmark-generated-svg-engine=\"mermaid\" data-kmark-generated-svg-index=\"{index}\" data-kmark-mermaid-index=\"{index}\" data-kmark-mermaid-state=\"pending\" data-source-line-start=\"{source_line_start}\" data-source-line-end=\"{source_line_end}\"{decoration_attributes}><div class=\"kmark-mermaid-rendered kmark-generated-svg-rendered\" aria-live=\"polite\"></div><details class=\"kmark-mermaid-source kmark-generated-svg-source\" hidden><summary>source</summary><pre><code>{source}</code></pre></details></div>",
            index = block.index,
            class_suffix = block.decoration.class_suffix(),
            source_line_start = block.source_line_start,
            source_line_end = block.source_line_end,
            decoration_attributes = block.decoration.data_and_style_attributes(),
            source = escape_html(&block.source),
        ));
    }

    fn start_generated_svg_block(&mut self, range: &Range<usize>, engine: GeneratedSvgEngine) {
        let index = self.next_mermaid_block_index;
        self.next_mermaid_block_index += 1;
        let params = self.resolve_active_block_params();
        let page_valign = self
            .active_kmark_single_block
            .is_some()
            .then_some(params.page.valign)
            .flatten();
        let decoration = KmarkGeneratedSvgDecoration {
            root: KmarkRootDecoration {
                style: params.to_mermaid_block_root_style(),
                page_valign,
                paper_text: self.paper_text.map(str::to_owned),
            },
            svg_style: params.to_generated_svg_style(false),
            has_image_params: params.block.has_box_directives(),
        };
        self.clear_pending_kmark_render_state();
        self.active_generated_svg_block = Some(ActiveGeneratedSvgBlock {
            engine,
            index,
            source: String::new(),
            source_line_start: self.resolve_range_start_line(range.clone()),
            source_line_end: self.resolve_range_end_line(range.clone()),
            decoration,
        });
    }

    fn finish_generated_svg_block(&mut self) {
        let Some(block) = self.active_generated_svg_block.take() else {
            return;
        };
        let engine = block.engine.id();
        self.push_raw(&format!(
            "<div id=\"kmark-{engine}-{index}\" class=\"kmark-generated-svg-block kmark-persistent-generated-svg-block kmark-{engine}-block{class_suffix}\" data-kmark-generated-svg-engine=\"{engine}\" data-kmark-generated-svg-index=\"{index}\" data-kmark-generated-svg-state=\"pending\" data-source-line-start=\"{source_line_start}\" data-source-line-end=\"{source_line_end}\"{decoration_attributes}><div class=\"kmark-generated-svg-rendered kmark-persistent-generated-svg-rendered\" aria-live=\"polite\"></div><details class=\"kmark-generated-svg-source\" hidden><summary>source</summary><pre><code>{source}</code></pre></details></div>",
            engine = engine,
            index = block.index,
            class_suffix = block
                .decoration
                .class_suffix("kmark-persistent-generated-svg-block--image-params"),
            source_line_start = block.source_line_start,
            source_line_end = block.source_line_end,
            decoration_attributes = block.decoration.data_and_style_attributes(),
            source = escape_html(&block.source),
        ));
    }

    fn finish_footnote_definition(&mut self, continuation: bool) {
        let Some(context) = self.footnote_definition_stack.pop() else {
            self.push_raw("</div>");
            return;
        };

        if continuation {
            self.push_raw("</div>");
            return;
        }
        if let Some(reference_ids) = self.footnote_reference_ids.get(&context.label).cloned() {
            for reference_id in reference_ids {
                self.push_raw(" ");
                self.push_raw(&format!(
                    "<a href=\"#{}\" class=\"footnote-backreference\">↩</a>",
                    escape_html(&reference_id),
                ));
            }
        }

        self.push_raw("</div>");
    }

    fn start_definition_list_title(&mut self, range: &Range<usize>) {
        let source_line = self.resolve_range_start_line(range.clone());
        self.definition_list_title_line = Some(source_line);
        self.push_raw(&format!(
            "<dt{}>",
            self.source_line_attributes_from_lines(source_line, source_line),
        ));
    }

    fn split_definition_list_title(&mut self) {
        let next_line = self.definition_list_title_line.unwrap_or(0) + 1;
        self.definition_list_title_line = Some(next_line);
        self.push_raw("</dt>");
        self.push_raw(&format!(
            "<dt{}>",
            self.source_line_attributes_from_lines(next_line, next_line),
        ));
    }

    fn finish_definition_list_title(&mut self) {
        self.definition_list_title_line = None;
        self.push_raw("</dt>");
    }

    fn finish_image(&mut self) {
        let Some(image_context) = self.image_stack.pop() else {
            return;
        };

        if self.is_collecting_image_alt_text() {
            if let Some(parent_image_context) = self.image_stack.last_mut() {
                parent_image_context
                    .alt_text
                    .push_str(&image_context.alt_text);
            }
            return;
        }

        let Some(destination_url) = image_context.destination_url.as_deref() else {
            self.push_text(&image_context.alt_text);
            return;
        };

        if is_video_destination_url(destination_url) {
            self.push_video(&image_context, destination_url);
            return;
        }

        if is_model_destination_url(destination_url) {
            self.push_model(&image_context, destination_url);
            return;
        }

        let mut html = format!(
            "<img src=\"{}\" alt=\"{}\"{}",
            escape_html(destination_url),
            escape_html(&image_context.alt_text),
            image_context.source_line_attributes,
        );
        if !image_context.title.is_empty() {
            html.push_str(" title=\"");
            html.push_str(&escape_html(&image_context.title));
            html.push('"');
        }
        html.push_str(&page_fit_data_attribute(
            image_context.style.as_deref(),
            "data-kmark-page-fit",
        ));
        if let Some(style) = image_context.style {
            html.push_str(" style=\"");
            html.push_str(&escape_html(&style));
            html.push('"');
        }
        html.push_str(" />");
        self.push_raw(&html);
    }

    fn push_video(&mut self, image_context: &ImageContext, destination_url: &str) {
        let mut html = format!(
            "<video src=\"{}\" controls preload=\"metadata\"{} data-kmark-video-source=\"{}\"",
            escape_html(destination_url),
            image_context.source_line_attributes,
            escape_html(destination_url),
        );

        if !image_context.alt_text.is_empty() {
            html.push_str(" aria-label=\"");
            html.push_str(&escape_html(&image_context.alt_text));
            html.push_str("\" data-kmark-video-alt=\"");
            html.push_str(&escape_html(&image_context.alt_text));
            html.push('"');
        }
        if !image_context.title.is_empty() {
            html.push_str(" title=\"");
            html.push_str(&escape_html(&image_context.title));
            html.push('"');
        }
        html.push_str(&page_fit_data_attribute(
            image_context.style.as_deref(),
            "data-kmark-page-fit",
        ));
        if let Some(style) = &image_context.style {
            html.push_str(" style=\"");
            html.push_str(&escape_html(style));
            html.push('"');
        }
        if image_context.video.autoplay == Some(true) {
            html.push_str(" autoplay");
        }
        if image_context.video.muted == Some(true) {
            html.push_str(" muted");
        }
        if image_context.video.loop_playback == Some(true) {
            html.push_str(" loop");
        }
        let poster_url = image_context
            .video
            .poster
            .as_deref()
            .and_then(|poster| resolve_image_destination_url(poster, self.markdown_file_path));

        if let Some(poster_url) = poster_url {
            html.push_str(" poster=\"");
            html.push_str(&escape_html(&poster_url));
            html.push('"');
        } else if let Some(poster_time_seconds) = &image_context.video.poster_time_seconds {
            html.push_str(" data-kmark-video-poster-time=\"");
            html.push_str(&escape_html(poster_time_seconds));
            html.push('"');
        }

        html.push_str("></video>");
        self.push_raw(&html);
    }

    fn push_model(&mut self, image_context: &ImageContext, source_url: &str) {
        if self.target == RenderTarget::Preview
            && image_context.model.convert.as_deref() == Some("never")
            && !is_glb_model_destination_url(&image_context.raw_destination_url)
        {
            self.push_model_error(
                image_context,
                "この形式はGLB変換なしでは表示できません",
                &[format!("対象: {}", image_context.raw_destination_url)],
            );
            return;
        }

        let resolution = if self.target == RenderTarget::Portable
            || is_glb_model_destination_url(&image_context.raw_destination_url)
        {
            None
        } else {
            self.model_assets.resolve(&KmarkModelReference::new(
                &image_context.raw_destination_url,
                &image_context.model,
            ))
        };
        if let Some(error) = resolution.as_ref().and_then(|asset| asset.error.as_ref()) {
            self.push_model_error(image_context, &error.title, &error.details);
            return;
        }

        let display_url = if self.target == RenderTarget::Portable
            || source_url == "kmark-dummy:gears.glb"
        {
            Some(source_url.to_owned())
        } else {
            resolution
                .as_ref()
                .and_then(|resolution| resolution.display_destination_url.as_deref())
                .and_then(|display_destination_url| {
                    resolve_image_destination_url(display_destination_url, self.markdown_file_path)
                })
                .or_else(|| {
                    resolve_model_display_destination_url(
                        &image_context.raw_destination_url,
                        self.markdown_file_path,
                    )
                })
        };

        let Some(display_url) = display_url else {
            self.push_model_error(
                image_context,
                "3Dモデルを読み込めませんでした",
                &[format!("対象: {}", image_context.raw_destination_url)],
            );
            return;
        };

        let mut html = format!(
            "<span class=\"kmark-model-viewer\" role=\"img\"{} data-kmark-model-source=\"{}\" data-kmark-model-display-src=\"{}\" data-kmark-model-format=\"{}\"",
            image_context.source_line_attributes,
            escape_html(source_url),
            escape_html(&display_url),
            escape_html(model_destination_extension(&image_context.raw_destination_url).unwrap_or("")),
        );

        if !image_context.alt_text.is_empty() {
            html.push_str(" aria-label=\"");
            html.push_str(&escape_html(&image_context.alt_text));
            html.push_str("\" data-kmark-model-alt=\"");
            html.push_str(&escape_html(&image_context.alt_text));
            html.push('"');
        }
        if !image_context.title.is_empty() {
            html.push_str(" title=\"");
            html.push_str(&escape_html(&image_context.title));
            html.push('"');
        }
        html.push_str(&page_fit_data_attribute(
            image_context.style.as_deref(),
            "data-kmark-page-fit",
        ));
        if let Some(style) = &image_context.style {
            html.push_str(" style=\"");
            html.push_str(&escape_html(style));
            html.push('"');
        }
        push_model_data_attrs(&mut html, &image_context.model, self.markdown_file_path);
        html.push_str("><span class=\"kmark-model-canvas\" aria-hidden=\"true\"></span><span class=\"kmark-model-status\" aria-live=\"polite\">3Dモデルを読み込み中</span></span>");
        self.push_raw(&html);
    }

    fn push_model_error(&mut self, image_context: &ImageContext, title: &str, details: &[String]) {
        let mut html = format!(
            "<span class=\"kmark-model-error\" role=\"alert\"{}",
            image_context.source_line_attributes,
        );
        html.push_str(&page_fit_data_attribute(
            image_context.style.as_deref(),
            "data-kmark-page-fit",
        ));
        if let Some(style) = &image_context.style {
            html.push_str(" style=\"");
            html.push_str(&escape_html(style));
            html.push('"');
        }
        html.push('>');
        push_model_error_span(&mut html, "kmark-model-error__title", title);
        if !image_context.alt_text.is_empty() {
            push_model_error_span(
                &mut html,
                "kmark-model-error__detail",
                &format!("説明: {}", image_context.alt_text),
            );
        }
        for detail in details {
            push_model_error_span(&mut html, "kmark-model-error__detail", detail);
        }
        html.push_str("</span>");
        self.push_raw(&html);
    }

    fn push_task_list_marker(&mut self, checked: bool) {
        if let Some(image_context) = self.image_stack.last_mut() {
            image_context
                .alt_text
                .push_str(if checked { "[x]" } else { "[ ]" });
            return;
        }

        self.mark_paragraph_non_image_content();

        let markup = if checked {
            "<span class=\"markdown-task-checkbox\" data-checked=\"true\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" focusable=\"false\" aria-hidden=\"true\"><path d=\"M4.5 12.5 9.5 17.5 19.5 7.5\" /></svg></span>"
        } else {
            "<span class=\"markdown-task-checkbox\" data-checked=\"false\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" focusable=\"false\" aria-hidden=\"true\"><path d=\"M4.5 12.5 9.5 17.5 19.5 7.5\" /></svg></span>"
        };
        self.push_raw(markup);
    }

    fn push_math_text(&mut self, display: MarkdownMathDisplay, text: &str) {
        if let Some(image_context) = self.image_stack.last_mut() {
            image_context.alt_text.push_str(text);
            return;
        }

        self.ensure_callout_marker_paragraph_open();
        self.mark_paragraph_non_image_content();

        self.push_raw(&render_math_html(text, display));
    }

    fn push_text_event(&mut self, text: &str, range: &Range<usize>) {
        if self.append_generated_svg_source(text) {
            return;
        }

        if self.should_suppress_callout_marker_event(range) {
            return;
        }

        self.ensure_callout_marker_paragraph_open();
        self.push_text(text);
    }

    fn push_code_event(&mut self, text: &str, range: &Range<usize>) {
        if self.append_generated_svg_source(text) {
            return;
        }

        if self.should_suppress_callout_marker_event(range) {
            return;
        }

        self.ensure_callout_marker_paragraph_open();
        self.push_code(text);
    }

    fn push_soft_break_event(&mut self, range: &Range<usize>) {
        if self.append_generated_svg_source("\n") {
            return;
        }

        if self.should_suppress_callout_marker_soft_break(range) {
            return;
        }

        if self.definition_list_title_line.is_some() {
            self.split_definition_list_title();
            return;
        }

        self.ensure_callout_marker_paragraph_open();
        self.push_soft_break();
    }

    fn push_hard_break_event(&mut self, range: &Range<usize>) {
        if self.append_generated_svg_source("\n") {
            return;
        }

        if self.should_suppress_callout_marker_event(range) {
            return;
        }

        self.ensure_callout_marker_paragraph_open();
        self.push_hard_break();
    }

    fn push_text(&mut self, text: &str) {
        if let Some(image_context) = self.image_stack.last_mut() {
            image_context.alt_text.push_str(text);
            return;
        }

        if self.suppressed_html_text_depth > 0 {
            return;
        }

        if has_visible_markdown_text(text) {
            self.mark_paragraph_non_image_content();
        }

        let (underline, style) = self.text_run_style();
        if underline {
            self.push_raw("<u>");
        }
        if let Some(style) = style {
            self.push_raw("<span class=\"kmark-inline\" style=\"");
            self.push_raw(&escape_html(&style));
            self.push_raw("\">");
            self.push_text_with_literal_line_breaks(text);
            self.push_raw("</span>");
        } else {
            self.push_text_with_literal_line_breaks(text);
        }
        if underline {
            self.push_raw("</u>");
        }
    }

    fn push_code(&mut self, text: &str) {
        if let Some(image_context) = self.image_stack.last_mut() {
            image_context.alt_text.push_str(text);
            return;
        }

        if self.suppressed_html_text_depth > 0 {
            return;
        }

        self.mark_paragraph_non_image_content();

        self.push_raw("<code>");
        self.html.push_str(&escape_html(text));
        self.push_raw("</code>");
    }

    fn push_soft_break(&mut self) {
        if let Some(image_context) = self.image_stack.last_mut() {
            image_context.alt_text.push(' ');
            return;
        }

        const SOFT_BREAK_HTML: &str = "<br />\n";
        if let Some(context) = self.paragraph_context.as_mut() {
            let start = self.html.len();
            context
                .soft_break_ranges
                .push(start..start + SOFT_BREAK_HTML.len());
        }
        self.push_raw(SOFT_BREAK_HTML);
    }

    fn push_hard_break(&mut self) {
        if let Some(image_context) = self.image_stack.last_mut() {
            image_context.alt_text.push(' ');
            return;
        }

        self.push_raw("<br />\n");
    }

    fn push_text_with_literal_line_breaks(&mut self, text: &str) {
        // Backslash escapes in code are part of the source, even on styled runs.
        if self.in_code_block {
            self.html.push_str(&escape_html(text));
            return;
        }
        let mut remaining = text;

        while let Some(line_break_index) = remaining.find("\\n") {
            let (before_line_break, after_before) = remaining.split_at(line_break_index);
            self.html.push_str(&escape_html(before_line_break));
            self.push_hard_break();
            remaining = &after_before["\\n".len()..];
        }

        self.html.push_str(&escape_html(remaining));
    }

    fn push_raw(&mut self, html: &str) {
        if self.image_stack.is_empty() {
            self.html.push_str(html);
        }
    }

    fn is_collecting_image_alt_text(&self) -> bool {
        !self.image_stack.is_empty()
    }

    fn resolve_footnote_number(&mut self, label: &str) -> usize {
        if let Some(number) = self.footnote_numbers.get(label) {
            return *number;
        }

        let number = self.footnote_numbers.len() + 1;
        self.footnote_numbers.insert(label.to_owned(), number);
        number
    }

    fn is_inside_footnote_definition(&self) -> bool {
        !self.footnote_definition_stack.is_empty()
    }

    fn begin_footnote_paragraph(&mut self) -> usize {
        let Some(context) = self.footnote_definition_stack.last_mut() else {
            return 0;
        };
        context.paragraph_count += 1;
        context.paragraph_count
    }

    fn current_footnote_paragraph_count(&self) -> usize {
        self.footnote_definition_stack
            .last()
            .map(|context| context.paragraph_count)
            .unwrap_or(0)
    }

    fn source_line_attributes(&self, range: &Range<usize>) -> String {
        let (start_line, end_line) = resolve_source_line_range(
            self.content,
            &self.line_starts,
            self.line_offset,
            self.source_line_by_clean_line,
            range,
        );
        format!(
            " data-source-line-start=\"{}\" data-source-line-end=\"{}\"",
            start_line, end_line,
        )
    }

    fn source_line_attributes_from_lines(&self, start_line: usize, end_line: usize) -> String {
        format!(
            " data-source-line-start=\"{}\" data-source-line-end=\"{}\"",
            start_line,
            end_line.max(start_line),
        )
    }

    fn apply_table_merges(&mut self) {
        let Some(html_start) = self.table_html_start.take() else {
            return;
        };
        let Some(source_start) = self.table_source_start.take() else {
            return;
        };
        if html_start > self.html.len() {
            return;
        }

        let Some(markers) =
            collect_table_body_merge_markers(self.content, &self.line_starts, source_start)
        else {
            return;
        };
        if !markers
            .iter()
            .flatten()
            .any(|marker| !matches!(marker, TableMergeMarker::None))
        {
            return;
        }

        let table_html = self.html[html_start..].to_owned();
        let Some(merged_html) = render_table_with_body_merges(&table_html, &markers) else {
            return;
        };
        self.html.replace_range(html_start.., &merged_html);
    }

    fn start_callout(&mut self, callout_start: CalloutStart, range: &Range<usize>) {
        let kind_name = callout_start.kind.name();
        let title = if callout_start.title.trim().is_empty() {
            callout_start.kind.default_title()
        } else {
            callout_start.title.as_str()
        };
        let text = self.active_block_text();
        let decoration = self.take_callout_root_decoration();

        self.push_raw(&format!(
            "<div class=\"kmark-callout kmark-callout--{}{}\" data-callout-type=\"{}\"{}{}><div class=\"kmark-callout__title\"><span class=\"kmark-callout__icon\" aria-hidden=\"true\"></span><span class=\"kmark-callout__title-text\">{}</span></div><div class=\"kmark-callout__body\">",
            kind_name,
            decoration.class_suffix(),
            kind_name,
            self.source_line_attributes(range),
            decoration.data_and_style_attributes(),
            text.decorated_html(&escape_html(title)),
        ));
        self.callout_stack.push(ActiveCalloutContext {
            text,
            marker_line_end: callout_start.marker_line_end,
            marker_paragraph: CalloutMarkerParagraphState::Pending,
        });
    }

    fn finish_callout(&mut self) {
        self.callout_stack.pop();
        self.push_raw("</div></div>");
    }

    fn delay_callout_marker_paragraph_if_needed(
        &mut self,
        open_tag: String,
        range: &Range<usize>,
    ) -> bool {
        let source_line_end = self.resolve_range_end_line(range.clone());
        let Some(context) = self.callout_stack.last_mut() else {
            return false;
        };

        if !matches!(
            context.marker_paragraph,
            CalloutMarkerParagraphState::Pending
        ) || range.start > context.marker_line_end
        {
            return false;
        }

        context.marker_paragraph = CalloutMarkerParagraphState::Delayed {
            open_tag,
            source_line_end,
        };
        true
    }

    fn ensure_callout_marker_paragraph_open(&mut self) {
        let delayed_paragraph = {
            let Some(context) = self.callout_stack.last_mut() else {
                return;
            };

            match std::mem::replace(
                &mut context.marker_paragraph,
                CalloutMarkerParagraphState::Open,
            ) {
                CalloutMarkerParagraphState::Delayed {
                    open_tag,
                    source_line_end,
                } => Some((open_tag, source_line_end)),
                other_state => {
                    context.marker_paragraph = other_state;
                    None
                }
            }
        };

        let Some((open_tag, source_line_end)) = delayed_paragraph else {
            return;
        };

        let open_tag_start = self.html.len();
        self.push_raw(&open_tag);
        self.paragraph_context = Some(ParagraphContext {
            open_tag_start,
            source_line_end,
            image_count: 0,
            contains_non_image_content: false,
            soft_break_ranges: Vec::new(),
            block_decoration: KmarkRootDecoration::default(),
            image_paragraph_decoration: KmarkRootDecoration::default(),
        });
    }

    fn skip_unopened_callout_marker_paragraph(&mut self) -> bool {
        let Some(context) = self.callout_stack.last_mut() else {
            return false;
        };

        if matches!(
            context.marker_paragraph,
            CalloutMarkerParagraphState::Delayed { .. }
        ) {
            context.marker_paragraph = CalloutMarkerParagraphState::Done;
            return true;
        }

        false
    }

    fn finish_open_callout_marker_paragraph(&mut self) {
        let Some(context) = self.callout_stack.last_mut() else {
            return;
        };

        if matches!(context.marker_paragraph, CalloutMarkerParagraphState::Open) {
            context.marker_paragraph = CalloutMarkerParagraphState::Done;
        }
    }

    fn should_suppress_callout_marker_event(&self, range: &Range<usize>) -> bool {
        self.callout_stack.last().is_some_and(|context| {
            matches!(
                context.marker_paragraph,
                CalloutMarkerParagraphState::Delayed { .. } | CalloutMarkerParagraphState::Open
            ) && range.end <= context.marker_line_end
        })
    }

    fn should_suppress_callout_marker_soft_break(&self, range: &Range<usize>) -> bool {
        self.callout_stack.last().is_some_and(|context| {
            matches!(
                context.marker_paragraph,
                CalloutMarkerParagraphState::Delayed { .. }
            ) && range.start <= context.marker_line_end
        })
    }

    fn apply_kmark_comment(
        &mut self,
        comment: KmarkComment,
        range: Range<usize>,
        source_line_range: Option<(usize, usize)>,
        is_inline_context: bool,
    ) {
        self.discard_pending_kmark_params_if_gap_is_incompatible(range.start);

        // A TOC is a standalone target. Only comments on consecutive
        // source lines can contribute to the same target.
        let separated = self
            .pending_kmark_params
            .as_ref()
            .zip(source_line_range)
            .is_some_and(|(pending, (start, _))| start > pending.end_line + 1);
        if separated || !matches!(&comment, KmarkComment::Params(bundle) if bundle.dummy.is_none())
        {
            self.flush_pending_kmark_toc();
        }

        match comment {
            KmarkComment::Params(bundle) => {
                let (start_line, end_line) = source_line_range.unwrap_or_else(|| {
                    (
                        self.resolve_range_start_line(range.clone()),
                        self.resolve_range_end_line(range.clone()),
                    )
                });
                let clean_end_line = self.resolve_range_end_clean_line(range.clone());
                if let Some(dummy) = bundle.dummy {
                    let mut params = self.take_pending_kmark_bundle().unwrap_or_default();
                    params.merge(&bundle);
                    self.push_dummy(
                        dummy,
                        params,
                        start_line,
                        end_line,
                        is_inline_context.then_some(range.start),
                    );
                    return;
                }
                if let Some(pending) = self.pending_kmark_params.as_mut() {
                    pending.bundle.merge(&bundle);
                    pending.end_offset = range.end;
                    pending.end_line = end_line;
                    pending.clean_end_line = clean_end_line;
                } else {
                    self.pending_kmark_params = Some(PendingKmarkParams {
                        bundle,
                        start_line,
                        end_offset: range.end,
                        end_line,
                        clean_end_line,
                    });
                }
            }
            KmarkComment::Define { name, bundle } => {
                let mut final_bundle = self.take_pending_kmark_bundle().unwrap_or_default();
                final_bundle.merge(&bundle);
                if !is_inline_context {
                    let params = self.resolve_kmark_bundle_params(&final_bundle);
                    std::sync::Arc::make_mut(&mut self.kmark_presets).insert(name, params);
                }
            }
            KmarkComment::ScopeStart(bundle) => {
                let mut preceding = self.take_pending_kmark_bundle().unwrap_or_default();
                if is_inline_context {
                    preceding.merge(&bundle);
                    self.start_kmark_inline_scope(preceding);
                    return;
                }
                self.start_kmark_block_scope(preceding.scope_params(&bundle, &self.kmark_presets));
            }
            KmarkComment::ScopeEnd => {
                self.pending_kmark_params = None;
                if is_inline_context {
                    self.close_kmark_inline_scope();
                } else {
                    self.close_scope(ScopeOrigin::Directive);
                }
            }
        }
    }

    fn invalidate_pending_kmark_params_before_event(
        &mut self,
        event: &Event<'static>,
        range: &Range<usize>,
    ) {
        let Some(pending) = self.pending_kmark_params.as_ref() else {
            return;
        };

        let next_start_line = self.resolve_range_start_clean_line(range.clone());

        if next_start_line > pending.clean_end_line + 1 {
            self.pending_kmark_params = None;
            return;
        }

        if range.start < pending.end_offset {
            if is_pending_kmark_target_event(event) {
                return;
            }

            self.pending_kmark_params = None;
            return;
        }

        let gap = source_slice(self.content, pending.end_offset..range.start);

        if !gap.chars().all(char::is_whitespace) || contains_pending_kmark_break_gap(gap) {
            self.pending_kmark_params = None;
            return;
        }

        if is_pending_kmark_target_event(event) {
            return;
        }

        self.pending_kmark_params = None;
    }

    fn discard_pending_kmark_params_if_gap_is_incompatible(&mut self, next_offset: usize) {
        let Some(pending) = self.pending_kmark_params.as_ref() else {
            return;
        };

        if pending.bundle.toc.enabled == Some(true) {
            return;
        }

        let next_start_line = self.resolve_offset_clean_line(next_offset);

        if next_start_line > pending.clean_end_line + 1 {
            self.pending_kmark_params = None;
            return;
        }

        if next_offset < pending.end_offset {
            return;
        }

        let gap = source_slice(self.content, pending.end_offset..next_offset);

        if !gap.chars().all(char::is_whitespace) || contains_pending_kmark_break_gap(gap) {
            self.pending_kmark_params = None;
        }
    }

    fn take_pending_kmark_bundle(&mut self) -> Option<KmarkParamBundle> {
        self.pending_kmark_params
            .take()
            .map(|pending| pending.bundle)
    }

    fn flush_pending_kmark_toc(&mut self) -> bool {
        let should_render_toc = self
            .pending_kmark_params
            .as_ref()
            .is_some_and(|pending| pending.bundle.toc.enabled == Some(true));

        if !should_render_toc {
            return false;
        }

        let Some(pending) = self.pending_kmark_params.take() else {
            return false;
        };

        self.push_kmark_toc(&pending);
        true
    }

    /// A standalone sample owns its paragraph. Inline samples participate in
    /// the enclosing Markdown structure without opening a nested paragraph.
    fn push_dummy(
        &mut self,
        dummy: Dummy,
        bundle: KmarkParamBundle,
        start: usize,
        end: usize,
        inline_offset: Option<usize>,
    ) {
        let params = if let Some(offset) = inline_offset {
            self.ensure_callout_marker_paragraph_open();
            if let Dummy::Text(count) = dummy {
                let language = bundle.dummy_language.unwrap_or(self.syntax.dummy_language);
                let params = self.resolve_kmark_bundle_params(&bundle);
                // Text normally flows with its neighbors. Only explicit box
                // settings from the insert dialog need a local container.
                let box_style = params.block.to_box_style();
                let alignment = params.layout.to_single_block_style();
                let boxed = box_style.is_some() || alignment.is_some();
                if boxed {
                    let style = format!(
                        "display:inline-block;{}{}",
                        box_style.unwrap_or_default(),
                        alignment.unwrap_or_default()
                    );
                    self.push_raw(&format!("<span style=\"{}\">", escape_html(&style)));
                }
                self.start_kmark_inline_text(params.text);
                self.push_text(&language.excerpt(count));
                self.close_kmark_inline_scope();
                if boxed {
                    self.push_raw("</span>");
                }
                return;
            }
            self.mark_paragraph_image();
            let mut params = self.take_visual_params(None, offset);
            params.merge(&self.resolve_kmark_bundle_params(&bundle));
            params
        } else {
            self.resolve_scoped_single_block_params(&self.resolve_kmark_bundle_layer(&bundle))
        };
        let source = self.source_line_attributes_from_lines(start, end);
        if inline_offset.is_none() {
            let decoration = KmarkRootDecoration {
                paper_text: PageTextRun::at(self.text_runs, start).map(str::to_owned),
                style: if matches!(dummy, Dummy::Text(_)) {
                    params.to_single_block_root_style()
                } else if params.layout.in_ratio_grid {
                    // As with a Markdown image-only paragraph, grid_items
                    // must see the media, not an anonymous paragraph box.
                    Some("display:contents".to_owned())
                } else {
                    params.to_image_paragraph_root_style()
                },
                page_valign: params.page.valign,
            };
            self.push_raw(&format!(
                "<p{}{}>",
                decoration.attributes_with_optional_class(),
                source
            ));
        }
        let dest = match dummy {
            Dummy::Text(count) => {
                let language = bundle.dummy_language.unwrap_or(self.syntax.dummy_language);
                let text = escape_html(&language.excerpt(count));
                self.push_raw(&params.text.decorated_html(&text));
                self.push_raw("</p>");
                return;
            }
            Dummy::Image => "kmark-dummy:coast.svg",
            Dummy::Movie => "kmark-dummy:sea.webm",
            Dummy::Model => "kmark-dummy:gears.glb",
        };
        self.image_stack.push(ImageContext {
            raw_destination_url: dest.to_owned(),
            destination_url: Some(dest.to_owned()),
            title: String::new(),
            alt_text: format!("kMark {}", dummy.target()),
            style: if dummy == Dummy::Model {
                params.to_model_style()
            } else {
                params.to_image_style()
            },
            video: params.video,
            model: params.model,
            source_line_attributes: source,
        });
        self.finish_image();
        if inline_offset.is_none() {
            self.push_raw("</p>");
        }
    }

    fn push_kmark_toc(&mut self, pending: &PendingKmarkParams) {
        let config = pending.bundle.toc.to_config();
        let headings = self
            .heading_document
            .headings_after_line(pending.end_line, &config);
        let layer = self.resolve_kmark_bundle_layer(&pending.bundle);
        let resolved_params = self.resolve_scoped_single_block_params(&layer);
        let mut style = resolved_params.to_single_block_root_style();
        let number_width = headings
            .iter()
            .filter_map(|heading| {
                self.heading_number_document
                    .heading_number_text(heading.source_line)
            })
            // Heading numbers are digits/punctuation, except the chapter pattern (第N章).
            .map(|number| {
                number
                    .chars()
                    .map(|ch| if ch.is_ascii() { 1 } else { 2 })
                    .sum::<usize>()
            })
            .max();
        if let Some(width) = number_width {
            let style = style.get_or_insert_with(String::new);
            if !style.is_empty() {
                style.push(';');
            }
            style.push_str(&format!(
                "--kmark-toc-number-width:{width}ch;--kmark-toc-number-gap:0.45em"
            ));
        }
        let decoration = KmarkRootDecoration {
            style,
            page_valign: resolved_params.page.valign,
            paper_text: PageTextRun::at(self.text_runs, pending.start_line).map(str::to_owned),
        };
        let title = pending
            .bundle
            .toc
            .title
            .as_deref()
            .unwrap_or(DEFAULT_TOC_TITLE);
        let mut html = format!(
            "<nav class=\"kmark-toc{}\"{}{}>",
            decoration.class_suffix(),
            self.source_line_attributes_from_lines(pending.start_line, pending.end_line),
            decoration.data_and_style_attributes(),
        );

        if !title.is_empty() {
            html.push_str("<div class=\"kmark-toc__title\">");
            html.push_str(&resolved_params.text.decorated_html(&escape_html(title)));
            html.push_str("</div>");
        }

        if !headings.is_empty() {
            let tree = build_kmark_toc_tree(&headings);
            push_kmark_toc_node_list(
                &mut html,
                &tree,
                &config,
                &resolved_params.text,
                self.heading_number_document,
                false,
            );
        }

        html.push_str("</nav>");
        self.push_raw(&html);
    }

    fn take_pending_kmark_layer_for_image(
        &mut self,
        image_start_offset: usize,
    ) -> Option<KmarkParamLayer> {
        self.discard_pending_kmark_params_if_gap_is_incompatible(image_start_offset);
        let bundle = self.take_pending_kmark_bundle()?;
        Some(self.resolve_kmark_bundle_layer(&bundle))
    }

    fn take_visual_params(
        &mut self,
        single_layer: Option<&KmarkParamLayer>,
        image_start: usize,
    ) -> KmarkParams {
        // A paragraph, quote or list may contain several media targets. A direct
        // media setting belongs to the first target on the attached line only.
        // Explicit scopes still apply to every matching descendant.
        let image_line = self.resolve_offset_clean_line(image_start);
        let item_layer = self
            .pending_item_media
            .take()
            .filter(|(line, _)| *line == image_line);
        let targeted = self
            .active_kmark_single_block
            .as_mut()
            .is_some_and(|active| active.media_target_line.take() == Some(image_line));
        let active_layer = self
            .active_kmark_single_block
            .as_ref()
            .filter(|_| targeted)
            .map(|active_single| &active_single.layer);

        let direct = single_layer.or_else(|| item_layer.as_ref().map(|(_, layer)| layer.as_ref()));
        let mut params = self.resolve_params_with_layers(active_layer, direct);
        if let Some(active) = self.active_kmark_single_block.as_ref().filter(|_| targeted) {
            if active.end != KmarkBlockEnd::Paragraph {
                // The list, quote, heading or table already consumed this box.
                // Keep visual controls such as FOV and loop on the image.
                params.block = self.resolve_params_with_layers(None, direct).block;
            } else if params.block.has_box_directives() {
                // A local directive before a leading image belongs to that
                // image even when the paragraph continues with a caption.
                let mut paragraph = self.resolve_active_block_params();
                paragraph.block = KmarkBoxParams::default();
                if let Some(context) = self.paragraph_context.as_mut() {
                    context.block_decoration.style = paragraph.to_single_block_root_style();
                }
            }
        }
        params
    }

    fn resolve_active_block_params(&self) -> KmarkParams {
        if let Some(active_single) = self.active_kmark_single_block.as_ref() {
            self.resolve_params_with_layers(Some(&active_single.layer), None)
        } else {
            self.resolve_active_scope_block_params()
        }
    }

    fn resolve_active_scope_block_params(&self) -> KmarkParams {
        self.resolve_params_with_layers(None, None)
    }

    fn resolve_scoped_single_block_params(&self, single_layer: &KmarkParamLayer) -> KmarkParams {
        self.resolve_params_with_layers(Some(single_layer), None)
    }

    fn resolve_params_with_layers(
        &self,
        first_extra_layer: Option<&KmarkParamLayer>,
        second_extra_layer: Option<&KmarkParamLayer>,
    ) -> KmarkParams {
        let mut final_params = KmarkParams::default();

        for scope in &self.kmark_scope_stack {
            let direct = self.container_depth == scope.container_depth;
            if scope.renders_wrapper {
                final_params.layout.in_ratio_grid = direct && scope.ratio_grid.is_some();
            }
            if scope.origin == ScopeOrigin::SourceBlock
                || scope.defaults.is_layout()
                || (scope.renders_wrapper && !direct)
            {
                // The enclosing box ends here. Opening-line placement keeps
                // cascading per axis, independently of the layout's own box.
                let mut placement = final_params.block.placement;
                placement.merge(scope.defaults.block.placement);
                final_params.block = if direct {
                    scope.defaults.block.clone()
                } else {
                    KmarkBoxParams::default()
                };
                final_params.block.placement = placement;
                final_params.merge_content(&scope.defaults);
            } else {
                final_params.merge(&scope.defaults);
            }
        }
        final_params.ratio = None;
        final_params.layout.layout = None;
        final_params.layout.gap = None;
        final_params.layout.wrap = None;
        final_params.page.valign = None;
        for layer in [first_extra_layer, second_extra_layer]
            .into_iter()
            .flatten()
        {
            final_params.merge(&layer.preset);
            final_params.merge(&layer.direct);
        }
        if !final_params.layout.in_ratio_grid {
            final_params.block.placement = SlotPlacement::default();
        }
        final_params
    }

    fn take_callout_root_decoration(&mut self) -> KmarkRootDecoration {
        let params = self.resolve_active_block_params();
        let decoration = KmarkRootDecoration {
            style: params.to_single_block_root_style(),
            page_valign: params.page.valign,
            paper_text: self.paper_text.map(str::to_owned),
        };
        let should_consume_current_single_block = self
            .active_kmark_single_block
            .as_ref()
            .is_some_and(|active_single| {
                active_single.end == KmarkBlockEnd::BlockQuote
                    && active_single.nested_same_kind_count == 0
            });

        self.clear_pending_kmark_render_state();
        if should_consume_current_single_block {
            self.active_kmark_single_block = None;
        }

        decoration
    }

    fn resolve_kmark_bundle_layer(&self, bundle: &KmarkParamBundle) -> KmarkParamLayer {
        bundle.layer(&self.kmark_presets)
    }

    fn resolve_kmark_bundle_params(&self, bundle: &KmarkParamBundle) -> KmarkParams {
        self.resolve_kmark_bundle_layer(bundle).resolved_params()
    }

    fn start_pending_kmark_single_block(&mut self, tag: &Tag<'static>, start_offset: usize) {
        if self.active_kmark_single_block.is_some() {
            return;
        }

        let Some(end) = KmarkBlockEnd::from_start_tag(tag) else {
            return;
        };

        self.discard_pending_kmark_params_if_gap_is_incompatible(start_offset);

        let Some(bundle) = self
            .pending_kmark_params
            .as_ref()
            .map(|pending| pending.bundle.clone())
        else {
            return;
        };

        let layer = self.resolve_kmark_bundle_layer(&bundle);

        self.pending_kmark_params = None;
        // Tables resolve the style together with column widths after we
        // know the logical column count, before any cells are merged.
        if !matches!(end, KmarkBlockEnd::Table) {
            let resolved_params = self.resolve_scoped_single_block_params(&layer);
            self.pending_kmark_block_style = resolved_params.to_single_block_root_style();
            self.pending_kmark_image_paragraph_style =
                resolved_params.to_image_paragraph_root_style();
            self.pending_kmark_page_valign = resolved_params.page.valign;
        }
        self.active_kmark_single_block = Some(ActiveKmarkSingleBlock {
            layer,
            end,
            nested_same_kind_count: 0,
            media_target_line: Some(self.resolve_offset_clean_line(start_offset)),
        });
    }

    fn track_active_kmark_single_block_nested_start(&mut self, tag: &Tag<'static>) {
        let Some(active_single) = self.active_kmark_single_block.as_mut() else {
            return;
        };

        if KmarkBlockEnd::from_start_tag(tag).is_some_and(|end| end == active_single.end) {
            active_single.nested_same_kind_count += 1;
        }
    }

    fn should_close_active_kmark_single_block(&mut self, tag_end: &TagEnd) -> bool {
        let Some(active_single) = self.active_kmark_single_block.as_mut() else {
            return false;
        };

        if !active_single.end.matches_end(tag_end) {
            return false;
        }

        if active_single.nested_same_kind_count > 0 {
            active_single.nested_same_kind_count -= 1;
            return false;
        }

        true
    }

    fn close_active_kmark_single_block(&mut self) {
        self.active_kmark_single_block = None;
        self.clear_pending_kmark_render_state();
    }

    fn take_pending_kmark_block_decoration(&mut self) -> KmarkRootDecoration {
        if !self.has_pending_kmark_block_decoration() {
            return self.active_scope_block_decoration();
        }

        let decoration = KmarkRootDecoration {
            style: self.pending_kmark_block_style.take(),
            page_valign: self.pending_kmark_page_valign.take(),
            paper_text: self.paper_text.map(str::to_owned),
        };
        self.pending_kmark_image_paragraph_style = None;
        decoration
    }

    fn take_pending_kmark_paragraph_decorations(&mut self) -> KmarkParagraphDecorations {
        if !self.has_pending_kmark_block_decoration() {
            return KmarkParagraphDecorations {
                block: self.active_scope_block_decoration(),
                image_paragraph: KmarkRootDecoration {
                    paper_text: self.paper_text.map(str::to_owned),
                    style: None,
                    page_valign: None,
                },
            };
        }

        KmarkParagraphDecorations {
            block: KmarkRootDecoration {
                style: self.pending_kmark_block_style.take(),
                page_valign: self.pending_kmark_page_valign,
                paper_text: self.paper_text.map(str::to_owned),
            },
            image_paragraph: KmarkRootDecoration {
                style: self.pending_kmark_image_paragraph_style.take(),
                page_valign: self.pending_kmark_page_valign.take(),
                paper_text: self.paper_text.map(str::to_owned),
            },
        }
    }

    fn active_scope_block_decoration(&self) -> KmarkRootDecoration {
        let params = self.resolve_active_scope_block_params();

        KmarkRootDecoration {
            style: params.to_single_block_root_style(),
            page_valign: None,
            paper_text: self.paper_text.map(str::to_owned),
        }
    }

    fn take_pending_kmark_block_attributes(&mut self) -> String {
        self.take_pending_kmark_block_decoration()
            .attributes_with_optional_class()
    }

    fn start_table(&mut self) {
        let mut params = if self
            .active_kmark_single_block
            .as_ref()
            .is_some_and(|active| active.end == KmarkBlockEnd::Table)
        {
            self.resolve_active_block_params()
        } else {
            self.resolve_active_scope_block_params()
        };
        self.table_valign = params.layout.valign;
        let colgroup = params.table_colgroup(self.table_alignments.len());
        let decoration = KmarkRootDecoration {
            style: params.to_table_root_style(),
            page_valign: params.page.valign,
            paper_text: self.paper_text.map(str::to_owned),
        };

        let mut attributes = decoration.attributes_with_optional_class();
        if let Some(fit) = params.table.fit {
            attributes.push_str(" data-kmark-table-fit=\"");
            attributes.push_str(fit.name());
            attributes.push('"');
        }

        self.push_raw(&format!("<table{attributes}>{colgroup}"));
    }

    fn has_pending_kmark_block_decoration(&self) -> bool {
        self.pending_kmark_block_style.is_some() || self.pending_kmark_page_valign.is_some()
    }

    fn clear_pending_kmark_render_state(&mut self) {
        self.pending_kmark_block_style = None;
        self.pending_kmark_image_paragraph_style = None;
        self.pending_kmark_page_valign = None;
    }

    fn start_kmark_block_scope(&mut self, scope: KmarkScopeParams) {
        let KmarkScopeParams {
            defaults,
            outer,
            align,
            valign,
        } = scope;
        let mut root = KmarkParams {
            layout: KmarkLayoutParams {
                layout: defaults.layout.layout,
                gap: defaults.layout.gap.clone(),
                wrap: defaults.layout.wrap,
                align,
                valign,
                ..Default::default()
            },
            ratio: defaults.ratio.clone(),
            page: defaults.page.clone(),
            ..Default::default()
        };
        if defaults.is_layout() {
            let parent = self.resolve_active_scope_block_params();
            root.layout.in_ratio_grid = parent.layout.in_ratio_grid;
            root.block = parent.block;
            root.block.reset_inherited_sides(&outer);
            root.block.merge(&outer);
            if !parent.layout.in_ratio_grid {
                root.block.placement = SlotPlacement::default();
            }
        } else if defaults.page.valign.is_some() {
            root.block = defaults.block.clone();
        }

        let ratio_grid = RatioGrid::new(&root, self.html.len());
        let decoration = KmarkRootDecoration {
            style: root.to_scope_root_style(defaults.block.has_box_directives()),
            page_valign: root.page.valign,
            paper_text: None,
        };
        let renders_wrapper = !decoration.is_empty();
        if renders_wrapper {
            self.push_raw(&format!(
                "<div class=\"kmark-scope{}\"{}>",
                decoration.class_suffix(),
                decoration.data_and_style_attributes(),
            ));
        }
        self.kmark_scope_stack.push(KmarkScopeContext {
            origin: ScopeOrigin::Directive,
            defaults,
            container_depth: self.container_depth,
            renders_wrapper,
            ratio_grid,
        });
    }

    fn start_kmark_inline_scope(&mut self, bundle: KmarkParamBundle) {
        let mut params = self.resolve_kmark_bundle_params(&bundle);
        if params.text.background_color.is_none() {
            params.text.background_color = params.block.background;
        }
        self.start_kmark_inline_text(params.text);
    }

    fn start_kmark_inline_text(&mut self, text: KmarkTextParams) {
        if text.ruby.is_some() {
            self.push_raw("<ruby class=\"kmark-ruby\"");
            if let Some(style) = text.to_style() {
                self.push_raw(" style=\"");
                self.push_raw(&escape_html(&style));
                self.push_raw("\"");
            }
            self.push_raw(">");
        }
        self.kmark_inline_scope_stack.push(text);
    }

    fn close_kmark_inline_scope(&mut self) {
        if let Some(text) = self.kmark_inline_scope_stack.pop().and_then(|t| t.ruby) {
            self.push_raw("<rt>");
            self.push_raw(&escape_html(&text));
            self.push_raw("</rt></ruby>");
        }
    }

    fn active_block_text(&self) -> KmarkTextParams {
        let mut text = self
            .callout_stack
            .last()
            .map(|c| c.text.clone())
            .unwrap_or_default();
        for scope in &self.kmark_scope_stack {
            text.merge(&scope.defaults.text);
        }
        if let Some(block) = self.active_kmark_single_block.as_ref() {
            text.merge(&block.layer.preset.text);
            text.merge(&block.layer.direct.text);
        }
        text
    }

    // CSS decorations on an ancestor cannot be switched off by a child.
    // Emit them on leaf runs, preserving Markdown's structural elements and
    // preventing crossing tags when a selection intersects emphasis or links.
    fn text_run_style(&self) -> (bool, Option<String>) {
        if self.kmark_scope_stack.is_empty()
            && self.callout_stack.is_empty()
            && self.active_kmark_single_block.is_none()
            && self.kmark_inline_scope_stack.is_empty()
            && self.strike_depth == 0
            && self.underline_depth == 0
            && self.source_underline_depth == 0
        {
            return (false, None);
        }
        let base = self.active_block_text();
        let mut run = KmarkTextParams {
            underline: base
                .underline
                .or((self.underline_depth > 0).then_some(true)),
            strike: base.strike.or((self.strike_depth > 0).then_some(true)),
            background_color: base.background_color,
            ..Default::default()
        };
        for style in &self.kmark_inline_scope_stack {
            if style.ruby.is_some() {
                // Inheritable properties live on the ruby element itself.
                run = KmarkTextParams {
                    underline: style.underline.or(run.underline),
                    strike: style.strike.or(run.strike),
                    background_color: style.background_color.clone().or(run.background_color),
                    ..Default::default()
                };
            } else {
                run.merge(style);
            }
        }
        // Matched source delimiters never enclose an explicit underline:false
        // override, even if a raw <u> boundary crosses Markdown emphasis.
        let underline = self.source_underline_depth > 0 && run.underline != Some(false);
        if underline {
            run.underline = None;
        }
        let mut rules = Vec::new();
        run.push_style_rules(&mut rules);
        run.push_range_rules(&mut rules);
        (
            underline,
            (!rules.is_empty()).then(|| format!("{};", rules.join(";"))),
        )
    }

    fn close_scope(&mut self, origin: ScopeOrigin) {
        let Some(index) = self
            .kmark_scope_stack
            .iter()
            .rposition(|s| s.origin == origin)
        else {
            return;
        };
        let context = self.kmark_scope_stack.remove(index);
        if let Some(grid) = context.ratio_grid {
            grid.finish(&mut self.html);
        }
        if context.renders_wrapper {
            self.push_raw("</div>");
        }
    }

    fn close_unclosed_kmark_scopes(&mut self) {
        while !self.kmark_inline_scope_stack.is_empty() {
            self.close_kmark_inline_scope();
        }

        while let Some(scope) = self.kmark_scope_stack.last() {
            self.close_scope(scope.origin);
        }
    }

    fn is_inside_kmark_scope(&self) -> bool {
        self.kmark_scope_stack
            .iter()
            .rev()
            .find(|context| context.renders_wrapper)
            .is_some_and(|context| context.origin == ScopeOrigin::Directive)
    }

    fn mark_paragraph_image(&mut self) {
        if let Some(context) = self.paragraph_context.as_mut() {
            context.image_count += 1;
        }
    }

    fn mark_paragraph_non_image_content(&mut self) {
        if let Some(context) = self.paragraph_context.as_mut() {
            context.contains_non_image_content = true;
        }
    }

    fn finalize_paragraph_context(&mut self) {
        let Some(context) = self.paragraph_context.take() else {
            return;
        };

        let should_flatten_image_paragraph =
            self.should_flatten_kmark_scope_image_paragraph(&context);
        let decoration = if context.image_count > 0 && !context.contains_non_image_content {
            &context.image_paragraph_decoration
        } else {
            &context.block_decoration
        };

        if should_flatten_image_paragraph {
            self.remove_soft_breaks(&context.soft_break_ranges);
        }

        if !decoration.is_empty() {
            self.patch_tag_attributes(
                context.open_tag_start,
                &decoration.attributes_with_optional_class(),
            );
        }

        if should_flatten_image_paragraph {
            self.patch_tag_style(context.open_tag_start, "display:contents");
        }

        self.patch_paragraph_source_line_end(context.open_tag_start, context.source_line_end);
    }

    fn should_flatten_kmark_scope_image_paragraph(&self, context: &ParagraphContext) -> bool {
        self.is_inside_kmark_scope()
            && context.image_count == 1
            && !context.contains_non_image_content
    }

    fn remove_soft_breaks(&mut self, ranges: &[Range<usize>]) {
        for range in ranges.iter().rev() {
            if range.end <= self.html.len() {
                self.html.replace_range(range.clone(), "");
            }
        }
    }

    fn update_paragraph_source_line_end(&mut self, source_line_end: usize) {
        if let Some(context) = self.paragraph_context.as_mut() {
            context.source_line_end = source_line_end;
        }
    }

    fn patch_paragraph_source_line_end(&mut self, open_tag_start: usize, source_line_end: usize) {
        let Some(relative_tag_end_offset) = self.html[open_tag_start..].find('>') else {
            return;
        };
        let tag_end_offset = open_tag_start + relative_tag_end_offset;
        let tag_content = &self.html[open_tag_start..tag_end_offset];
        let Some(attribute_offset) = tag_content.find("data-source-line-end=\"") else {
            return;
        };
        let value_start = open_tag_start + attribute_offset + "data-source-line-end=\"".len();
        let Some(relative_value_end) = self.html[value_start..tag_end_offset].find('"') else {
            return;
        };
        let value_end = value_start + relative_value_end;
        self.html
            .replace_range(value_start..value_end, &source_line_end.to_string());
    }

    fn patch_tag_style(&mut self, open_tag_start: usize, style_rule: &str) {
        let Some(relative_tag_end_offset) = self.html[open_tag_start..].find('>') else {
            return;
        };
        let tag_end_offset = open_tag_start + relative_tag_end_offset;
        let tag_content = &self.html[open_tag_start..tag_end_offset];

        if let Some(style_offset) = tag_content.find("style=\"") {
            let value_start = open_tag_start + style_offset + "style=\"".len();
            let Some(relative_value_end) = self.html[value_start..tag_end_offset].find('"') else {
                return;
            };
            let value_end = value_start + relative_value_end;
            let prefix = if self.html[value_start..value_end].trim_end().ends_with(';') {
                ""
            } else {
                ";"
            };
            self.html
                .insert_str(value_end, &format!("{prefix}{};", escape_html(style_rule)));
            return;
        }

        self.html.insert_str(
            tag_end_offset,
            &format!(" style=\"{}\"", escape_html(style_rule)),
        );
    }

    fn patch_tag_attributes(&mut self, open_tag_start: usize, attributes: &str) {
        if attributes.is_empty() {
            return;
        }

        let Some(relative_tag_end_offset) = self.html[open_tag_start..].find('>') else {
            return;
        };
        let tag_end_offset = open_tag_start + relative_tag_end_offset;
        self.html.insert_str(tag_end_offset, attributes);
    }

    fn resolve_range_start_line(&self, range: Range<usize>) -> usize {
        resolve_source_line_number(
            &self.line_starts,
            self.source_line_by_clean_line,
            self.line_offset,
            range.start,
        )
    }

    fn resolve_range_end_line(&self, range: Range<usize>) -> usize {
        if self.content.is_empty() {
            return self.line_offset;
        }

        let end_offset = range
            .end
            .saturating_sub(1)
            .min(self.content.len().saturating_sub(1));
        resolve_source_line_number(
            &self.line_starts,
            self.source_line_by_clean_line,
            self.line_offset,
            end_offset,
        )
    }

    fn resolve_range_start_clean_line(&self, range: Range<usize>) -> usize {
        resolve_line_number(&self.line_starts, range.start)
    }

    fn resolve_range_end_clean_line(&self, range: Range<usize>) -> usize {
        if self.content.is_empty() {
            return 0;
        }

        let end_offset = range
            .end
            .saturating_sub(1)
            .min(self.content.len().saturating_sub(1));
        resolve_line_number(&self.line_starts, end_offset)
    }

    fn resolve_offset_clean_line(&self, offset: usize) -> usize {
        if self.content.is_empty() {
            return 0;
        }

        let bounded_offset = offset.min(self.content.len().saturating_sub(1));
        resolve_line_number(&self.line_starts, bounded_offset)
    }
}

impl KmarkHeadingDocument {
    fn headings_after_line<'a>(
        &'a self,
        source_line: usize,
        config: &KmarkTocConfig,
    ) -> Vec<&'a KmarkHeadingEntry> {
        self.headings
            .iter()
            .filter(|heading| {
                heading.source_line > source_line
                    && heading.level >= config.min_depth
                    && heading.level <= config.max_depth
            })
            .collect()
    }

    fn generated_heading_id(&self, source_line: usize) -> Option<&str> {
        self.generated_heading_ids
            .get(&source_line)
            .map(String::as_str)
    }
}

impl KmarkHeadingEntry {
    fn link_id(&self) -> Option<&str> {
        self.explicit_id.as_deref().or(self.generated_id.as_deref())
    }
}

impl KmarkTocParams {
    fn merge(&mut self, other: &Self) {
        if let Some(enabled) = other.enabled {
            self.enabled = Some(enabled);
        }
        if let Some(max_depth) = other.max_depth {
            self.max_depth = Some(max_depth);
        }
        if let Some(min_depth) = other.min_depth {
            self.min_depth = Some(min_depth);
        }
        if let Some(title) = &other.title {
            self.title = Some(title.clone());
        }
        if let Some(ordered) = other.ordered {
            self.ordered = Some(ordered);
        }
        if let Some(links) = other.links {
            self.links = Some(links);
        }
    }

    fn to_config(&self) -> KmarkTocConfig {
        KmarkTocConfig {
            min_depth: self.min_depth.unwrap_or(1),
            max_depth: self.max_depth.unwrap_or(6),
            ordered: self.ordered.unwrap_or(false),
            links: self.links.unwrap_or(true),
        }
    }
}

fn build_kmark_toc_tree<'a>(headings: &[&'a KmarkHeadingEntry]) -> Vec<KmarkTocRenderNode<'a>> {
    let mut roots = Vec::new();
    let mut stack: Vec<(u8, Vec<usize>)> = Vec::new();

    for heading in headings {
        while stack
            .last()
            .is_some_and(|(level, _)| *level >= heading.level)
        {
            stack.pop();
        }

        let parent_path = stack
            .last()
            .map(|(_, path)| path.clone())
            .unwrap_or_default();
        let siblings = kmark_toc_nodes_at_path_mut(&mut roots, &parent_path);
        let node_index = siblings.len();
        siblings.push(KmarkTocRenderNode {
            heading,
            children: Vec::new(),
        });

        let mut node_path = parent_path;
        node_path.push(node_index);
        stack.push((heading.level, node_path));
    }

    roots
}

fn kmark_toc_nodes_at_path_mut<'nodes, 'heading>(
    nodes: &'nodes mut Vec<KmarkTocRenderNode<'heading>>,
    path: &[usize],
) -> &'nodes mut Vec<KmarkTocRenderNode<'heading>> {
    if let Some((&index, rest)) = path.split_first() {
        return kmark_toc_nodes_at_path_mut(&mut nodes[index].children, rest);
    }

    nodes
}

fn push_kmark_toc_node_list(
    html: &mut String,
    nodes: &[KmarkTocRenderNode<'_>],
    config: &KmarkTocConfig,
    text: &KmarkTextParams,
    heading_number_document: &KmarkHeadingNumberDocument,
    nested: bool,
) {
    let tag_name = if config.ordered { "ol" } else { "ul" };
    let class_name = if nested {
        "kmark-toc__list kmark-toc__list--nested"
    } else {
        "kmark-toc__list"
    };

    html.push_str(&format!("<{tag_name} class=\"{class_name}\">"));

    for (index, node) in nodes.iter().enumerate() {
        html.push_str(&format!(
            "<li class=\"kmark-toc__item kmark-toc__item--depth-{}\" data-toc-depth=\"{}\" data-kmark-toc-source-line=\"{}\">",
            node.heading.level, node.heading.level, node.heading.source_line,
        ));
        push_kmark_toc_node_label(
            html,
            node.heading,
            config.links,
            config.ordered.then_some(index + 1),
            text,
            heading_number_document,
        );
        if !node.children.is_empty() {
            push_kmark_toc_node_list(
                html,
                &node.children,
                config,
                text,
                heading_number_document,
                true,
            );
        }
        html.push_str("</li>");
    }

    html.push_str(&format!("</{tag_name}>"));
}

fn push_kmark_toc_node_label(
    html: &mut String,
    heading: &KmarkHeadingEntry,
    links: bool,
    order: Option<usize>,
    text: &KmarkTextParams,
    heading_number_document: &KmarkHeadingNumberDocument,
) {
    let order_attr = order
        .map(|n| format!(" data-kmark-toc-order=\"{n}\""))
        .unwrap_or_default();
    let mut label = String::new();
    push_kmark_toc_node_label_content(&mut label, heading, heading_number_document);
    let label = text.decorated_html(&label);
    if links {
        if let Some(id) = heading.link_id() {
            html.push_str("<a class=\"kmark-toc__link kmark-toc__label\" href=\"#");
            html.push_str(&escape_html(id));
            html.push('"');
            html.push_str(&order_attr);
            if text.underline.is_some() {
                html.push_str(" style=\"text-decoration:none\"");
            }
            html.push('>');
            html.push_str(&label);
            html.push_str("</a>");
            return;
        }
    }

    html.push_str("<span class=\"kmark-toc__text kmark-toc__label\"");
    html.push_str(&order_attr);
    html.push('>');
    html.push_str(&label);
    html.push_str("</span>");
}

fn push_kmark_toc_node_label_content(
    html: &mut String,
    heading: &KmarkHeadingEntry,
    heading_number_document: &KmarkHeadingNumberDocument,
) {
    if let Some(number_text) = heading_number_document.heading_number_text(heading.source_line) {
        html.push_str("<span class=\"kmark-heading-number\">");
        html.push_str(&escape_html(number_text));
        html.push_str("</span>");
    }

    html.push_str("<span class=\"kmark-toc__heading\">");
    html.push_str(&escape_html(&heading.text));
    html.push_str("</span>");
}

impl KmarkParamBundle {
    /// Resolve both sides of a layout boundary independently, so each side
    /// can use its own preset. A plain formatting scope keeps its original
    /// consecutive-directive precedence.
    fn scope_params(
        &self,
        opening: &Self,
        presets: &HashMap<String, KmarkParams>,
    ) -> KmarkScopeParams {
        let mut preceding = self.layer(presets);
        let local = opening.layer(presets);
        if !preceding.is_layout() && !local.is_layout() {
            if opening.preset_use.is_some() {
                preceding.preset = local.preset;
            }
            preceding.direct.merge_direct(&local.direct);
            return KmarkScopeParams {
                defaults: preceding.resolved_params(),
                ..Default::default()
            };
        }

        let mut defaults = preceding.resolved_params();
        let outer = std::mem::take(&mut defaults.block);
        let align = defaults.layout.align.take();
        let valign = defaults.layout.valign.take();
        defaults.merge(&local.resolved_params());
        if defaults.ratio.is_some() && defaults.layout.layout.is_none() {
            defaults.layout.layout = Some(KmarkLayout::Row);
        }
        KmarkScopeParams {
            outer,
            align,
            valign,
            defaults,
        }
    }

    fn layer(&self, presets: &HashMap<String, KmarkParams>) -> KmarkParamLayer {
        let preset = self
            .preset_use
            .as_ref()
            .and_then(|name| presets.get(name))
            .cloned()
            .unwrap_or_default();
        KmarkParamLayer {
            preset,
            direct: self.params.clone(),
        }
    }

    fn merge(&mut self, other: &Self) {
        if let Some(preset_use) = &other.preset_use {
            self.preset_use = Some(preset_use.clone());
        }
        self.params.merge_direct(&other.params);
        self.dummy = other.dummy.or(self.dummy);
        self.dummy_language = other.dummy_language.or(self.dummy_language);
        self.toc.merge(&other.toc);
        self.heading_number.merge(&other.heading_number);
        self.page_directive.merge(&other.page_directive);
    }
}

impl KmarkHeadingNumberDocument {
    fn heading_number_text(&self, source_line: usize) -> Option<&str> {
        self.text_by_source_line
            .get(&source_line)
            .map(String::as_str)
    }
}

impl KmarkHeadingNumberConfig {
    fn default_config() -> Self {
        Self {
            enabled: false,
            from: 1,
            depth: 3,
            pattern: KmarkHeadingNumberPattern::Dot,
        }
    }

    fn apply(&mut self, params: &KmarkHeadingNumberParams) {
        if let Some(enabled) = params.enabled {
            self.enabled = enabled;
        }
        if let Some(from) = params.from {
            self.from = from;
        }
        if let Some(depth) = params.depth {
            self.depth = depth;
        }
        if let Some(pattern) = params.pattern {
            self.pattern = pattern;
        }
    }
}

impl KmarkHeadingNumberParams {
    fn merge(&mut self, other: &Self) {
        if let Some(enabled) = other.enabled {
            self.enabled = Some(enabled);
        }
        if let Some(from) = other.from {
            self.from = Some(from);
        }
        if let Some(depth) = other.depth {
            self.depth = Some(depth);
        }
        if let Some(pattern) = other.pattern {
            self.pattern = Some(pattern);
        }
    }
}

impl KmarkParamLayer {
    fn is_layout(&self) -> bool {
        self.direct.is_layout() || self.preset.is_layout()
    }

    fn resolved_params(mut self) -> KmarkParams {
        self.preset.merge(&self.direct);
        self.preset
    }
}

impl KmarkParams {
    fn merge(&mut self, other: &Self) {
        self.block.reset_inherited_sides(&other.block);
        self.merge_direct(other);
    }

    /// Consecutive comments form one layer. A side overrides the shorthand
    /// in that layer, independent of the order of the comments.
    fn merge_direct(&mut self, other: &Self) {
        if other.ratio.is_some() {
            self.ratio.clone_from(&other.ratio);
        }
        self.block.merge(&other.block);
        self.merge_content(other);
    }

    fn merge_content(&mut self, other: &Self) {
        self.video.merge(&other.video);
        self.model.merge(&other.model);
        self.mermaid.merge(&other.mermaid);
        self.layout.merge(&other.layout);
        self.text.merge(&other.text);
        self.table.merge(&other.table);
        self.page.merge(&other.page);
    }

    fn is_layout(&self) -> bool {
        self.ratio.is_some() || self.layout.has_layout_directives()
    }

    fn to_scope_root_style(&self, has_child_box: bool) -> Option<String> {
        let mut style = self.block.to_box_style().unwrap_or_default();
        if self.layout.has_layout_directives() || has_child_box {
            style.push_str(&self.layout.to_scope_style());
        }
        (!style.is_empty()).then_some(style)
    }

    fn to_single_block_root_style(&self) -> Option<String> {
        let mut rules = Vec::new();

        if let Some(image_style) = self.block.to_box_style() {
            rules.push(image_style);
        }
        if let Some(width_style) = self.to_text_block_width_style() {
            rules.push(width_style);
        }
        if let Some(text_style) = self.text.to_block_style() {
            rules.push(text_style);
        }
        if let Some(layout_style) = self.layout.to_single_block_style() {
            rules.push(layout_style);
        }

        (!rules.is_empty()).then(|| rules.join(""))
    }

    fn to_mermaid_block_root_style(&self) -> Option<String> {
        // The generated SVG is inside a separate block. Place its outer
        // container in the slot, and keep the engine's style on the SVG.
        let mut rules = Vec::new();
        self.block.placement.push_rules(&mut rules);
        if let Some(style) = self.layout.to_media_block_style() {
            rules.push(style);
        }
        (!rules.is_empty()).then(|| rules.join(";"))
    }

    fn to_generated_svg_style(&self, prefer_engine_background: bool) -> Option<String> {
        let mut image = self.block.clone();
        image.placement = SlotPlacement::default();
        if prefer_engine_background {
            image.background = None;
        }
        let mut style = image.to_media_style(None).unwrap_or_default();

        // Generated SVG engines emit intrinsic width/height attributes. When Kmark
        // overrides only one axis, the untouched attribute would keep the other
        // viewport axis fixed and preserveAspectRatio would add whitespace instead
        // of scaling the diagram. Explicit auto overrides that intrinsic attribute.
        match (&image.width, &image.height) {
            (None, Some(_)) => style.push_str("width:auto;"),
            (Some(_), None) => style.push_str("height:auto;"),
            _ => {}
        }

        (!style.is_empty()).then_some(style)
    }

    fn to_table_root_style(&self) -> Option<String> {
        let mut rules = Vec::new();

        if let Some(image_style) = self.block.to_box_style() {
            rules.push(image_style);
        }
        if let Some(align) = self.layout.align {
            rules.push(format!("text-align:{};", align.css_text_value()));
        }
        if let Some(text_style) = self.text.to_block_style() {
            rules.push(text_style);
        }
        if let Some(table_style) = self.table.to_style() {
            rules.push(table_style);
        }

        (!rules.is_empty()).then(|| rules.join(""))
    }

    fn to_image_style(&self) -> Option<String> {
        self.block
            .to_media_style(self.layout.media_position().as_deref())
    }

    fn to_model_style(&self) -> Option<String> {
        let mut image = self.block.clone();

        if image.height.is_none() && !self.layout.in_ratio_grid {
            image.height = Some(KmarkSizeValue::Length("360px".to_owned()));
        }

        let mut style = image.to_media_style(None);
        if image
            .width
            .as_ref()
            .is_some_and(|w| !matches!(w,KmarkSizeValue::Length(value) if value == "auto"))
        {
            style.get_or_insert_with(String::new).push_str("flex:none;");
        }
        style
    }

    fn to_text_block_width_style(&self) -> Option<String> {
        let mut rules = Vec::new();
        // A grid item fits its content through grid self-alignment. Outside
        // a grid a decorated paragraph needs an explicit fit-content width.
        let should_fit_content = !self.layout.in_ratio_grid
            && !self.block.has_explicit_width()
            && self.block.has_box_directives();

        if should_fit_content {
            // An anonymous table cell prevents align-content from moving the text.
            if self.layout.valign.is_none() {
                rules.push("display:table".to_owned());
            }
            rules.push("width:fit-content".to_owned());
            rules.push("max-width:100%".to_owned());
            rules.push("box-sizing:border-box".to_owned());
        }

        (!rules.is_empty()).then(|| format!("{};", rules.join(";")))
    }

    fn to_image_paragraph_root_style(&self) -> Option<String> {
        let mut rules = Vec::new();

        if self.block.has_page_fit_dimension() {
            rules.push("margin:0;".to_owned());
        }
        // page_valign is measured on the paragraph. The media itself
        // already owns its dimensions, spacing and decoration.
        if self.layout.has_layout_directives() {
            rules.push(self.layout.to_flex_style());
        }

        (!rules.is_empty()).then(|| rules.join(""))
    }
}

impl KmarkPageParams {
    fn merge(&mut self, other: &Self) {
        if let Some(valign) = other.valign {
            self.valign = Some(valign);
        }
    }
}

impl KmarkRootDecoration {
    fn is_empty(&self) -> bool {
        self.style.is_none() && self.page_valign.is_none() && self.paper_text.is_none()
    }

    fn class_suffix(&self) -> String {
        self.page_valign
            .map(|valign| format!(" kmark-page-valign kmark-page-valign--{}", valign.name()))
            .unwrap_or_default()
    }

    fn data_attribute(&self) -> String {
        let mut attributes = self
            .page_valign
            .map(|valign| format!(" data-page-valign=\"{}\"", valign.name()))
            .unwrap_or_default();
        attributes.push_str(&page_fit_data_attribute(
            self.style.as_deref(),
            "data-kmark-page-fit",
        ));
        attributes
    }

    fn style_attribute(&self) -> String {
        if let Some(text) = &self.paper_text {
            return format!(
                " data-kmark-paper-text=\"\" style=\"{}{}\"",
                escape_html(text),
                escape_html(self.style.as_deref().unwrap_or_default())
            );
        }
        self.style
            .as_ref()
            .map(|style| format!(" style=\"{}\"", escape_html(style)))
            .unwrap_or_default()
    }

    fn data_and_style_attributes(&self) -> String {
        format!("{}{}", self.data_attribute(), self.style_attribute())
    }

    fn attributes_with_optional_class(&self) -> String {
        let mut attributes = String::new();
        if self.page_valign.is_some() {
            attributes.push_str(" class=\"");
            attributes.push_str(self.class_suffix().trim_start());
            attributes.push('"');
        }
        attributes.push_str(&self.data_and_style_attributes());
        attributes
    }
}

impl KmarkMermaidDecoration {
    fn class_suffix(&self) -> String {
        self.generated_svg
            .class_suffix("kmark-mermaid-block--image-params")
    }

    fn data_and_style_attributes(&self) -> String {
        let mut attributes = self.generated_svg.root.data_and_style_attributes();
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-svg-style",
            self.generated_svg.svg_style.as_deref(),
        );
        attributes.push_str(&self.params.data_attributes());
        self.generated_svg.push_data_attributes(&mut attributes);
        attributes
    }
}

impl KmarkGeneratedSvgDecoration {
    fn class_suffix(&self, image_params_class: &str) -> String {
        let mut class_suffix = self.root.class_suffix();
        if self.has_image_params {
            class_suffix.push(' ');
            class_suffix.push_str(image_params_class);
        }
        class_suffix
    }

    fn data_and_style_attributes(&self) -> String {
        let mut attributes = self.root.data_and_style_attributes();
        self.push_data_attributes(&mut attributes);
        attributes
    }

    fn push_data_attributes(&self, attributes: &mut String) {
        attributes.push_str(&page_fit_data_attribute(
            self.svg_style.as_deref(),
            "data-kmark-generated-svg-page-fit",
        ));
        push_optional_data_attribute(
            attributes,
            "data-kmark-generated-svg-style",
            self.svg_style.as_deref(),
        );
    }
}

fn page_fit_data_attribute(style: Option<&str>, attribute: &str) -> String {
    let Some(style) = style else {
        return String::new();
    };
    let mode = if style.contains("var(--kmark-page-fit-contain-") {
        Some("contain")
    } else if style.contains("var(--kmark-page-fit-") {
        Some("fill")
    } else {
        None
    };
    mode.map(|mode| format!(" {attribute}=\"{mode}\""))
        .unwrap_or_default()
}

impl KmarkMermaidParams {
    fn merge(&mut self, other: &Self) {
        if let Some(font_size) = &other.font_size {
            self.font_size = Some(font_size.clone());
        }
        if let Some(gantt_font_size) = &other.gantt_font_size {
            self.gantt_font_size = Some(gantt_font_size.clone());
        }
        if let Some(gantt_section_font_size) = &other.gantt_section_font_size {
            self.gantt_section_font_size = Some(gantt_section_font_size.clone());
        }
        if let Some(gantt_auto_bar_size) = other.gantt_auto_bar_size {
            self.gantt_auto_bar_size = Some(gantt_auto_bar_size);
        }
        if let Some(gantt_bar_height) = &other.gantt_bar_height {
            self.gantt_bar_height = Some(gantt_bar_height.clone());
        }
        if let Some(gantt_bar_gap) = &other.gantt_bar_gap {
            self.gantt_bar_gap = Some(gantt_bar_gap.clone());
        }
        if let Some(gantt_text_line_height) = &other.gantt_text_line_height {
            self.gantt_text_line_height = Some(gantt_text_line_height.clone());
        }
        if let Some(gantt_bar_padding_y) = &other.gantt_bar_padding_y {
            self.gantt_bar_padding_y = Some(gantt_bar_padding_y.clone());
        }
        if let Some(gantt_min_bar_height) = &other.gantt_min_bar_height {
            self.gantt_min_bar_height = Some(gantt_min_bar_height.clone());
        }
        if let Some(gantt_max_bar_height) = &other.gantt_max_bar_height {
            self.gantt_max_bar_height = Some(gantt_max_bar_height.clone());
        }
        if let Some(theme) = &other.theme {
            self.theme = Some(theme.clone());
        }
        if let Some(background) = &other.background {
            self.background = Some(background.clone());
        }
        if let Some(init_merge) = &other.init_merge {
            self.init_merge = Some(init_merge.clone());
        }
    }

    fn data_attributes(&self) -> String {
        let mut attributes = String::new();

        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-font-size",
            self.font_size.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-font-size",
            self.gantt_font_size.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-section-font-size",
            self.gantt_section_font_size.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-auto-bar-size",
            self.gantt_auto_bar_size
                .map(|value| if value { "true" } else { "false" }),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-bar-height",
            self.gantt_bar_height.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-bar-gap",
            self.gantt_bar_gap.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-text-line-height",
            self.gantt_text_line_height.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-bar-padding-y",
            self.gantt_bar_padding_y.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-min-bar-height",
            self.gantt_min_bar_height.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-gantt-max-bar-height",
            self.gantt_max_bar_height.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-theme-preset",
            self.theme.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-background",
            self.background.as_deref(),
        );
        push_optional_data_attribute(
            &mut attributes,
            "data-kmark-mermaid-init-merge",
            self.init_merge.as_deref(),
        );

        attributes
    }
}

fn push_optional_data_attribute(output: &mut String, name: &str, value: Option<&str>) {
    if let Some(value) = value {
        output.push(' ');
        output.push_str(name);
        output.push_str("=\"");
        output.push_str(&escape_html(value));
        output.push('"');
    }
}

impl KmarkLayoutParams {
    fn merge(&mut self, other: &Self) {
        if let Some(layout) = other.layout {
            self.layout = Some(layout);
        }
        if let Some(align) = other.align {
            self.align = Some(align);
        }
        if let Some(valign) = other.valign {
            self.valign = Some(valign);
        }
        if let Some(gap) = &other.gap {
            self.gap = Some(gap.clone());
        }
        if let Some(wrap) = other.wrap {
            self.wrap = Some(wrap);
        }
    }

    fn has_layout_directives(&self) -> bool {
        self.layout.is_some() || self.gap.is_some() || self.wrap.is_some()
    }

    fn to_scope_style(&self) -> String {
        let mut style = self.to_flex_style();
        let row = self.layout == Some(KmarkLayout::Row);
        if let Some(align) = self.align {
            let property = if row {
                "justify-content"
            } else {
                "align-items"
            };
            style.push_str(&format!("{property}:{};", align.css_position()));
        }
        if let Some(valign) = self.valign {
            let property = if row {
                "align-items"
            } else {
                "justify-content"
            };
            style.push_str(&format!("{property}:{};", valign.css_position()));
        }
        style
    }

    /// A preceding alignment applies to the group of tracks, never to the
    /// position of a smaller block inside an individual track.
    fn push_grid_alignment(&self, style: &mut String) {
        if let Some(align) = self.align {
            style.push_str(&format!("justify-content:{};", align.css_position()));
        }
        if let Some(valign) = self.valign {
            style.push_str(&format!("align-content:{};", valign.css_position()));
        }
    }

    /// Position the contained pixels without moving or resizing the media box.
    fn media_position(&self) -> Option<String> {
        if self.align.is_none() && self.valign.is_none() {
            return None;
        }
        let x = self.align.unwrap_or(KmarkAlign::Center).css_text_value();
        let y = match self.valign.unwrap_or(KmarkValign::Center) {
            KmarkValign::Top => "top",
            KmarkValign::Bottom => "bottom",
            KmarkValign::Center | KmarkValign::Stretch => "center",
        };
        Some(format!("{x} {y}"))
    }

    fn to_media_block_style(&self) -> Option<String> {
        self.to_content_style(None)
    }

    fn to_single_block_style(&self) -> Option<String> {
        self.to_content_style(self.align)
    }

    fn to_content_style(&self, align: Option<KmarkAlign>) -> Option<String> {
        if self.has_layout_directives() {
            return Some(self.to_flex_style());
        }
        let mut rules = Vec::new();
        if let Some(align) = align {
            rules.push(format!("text-align:{}", align.css_text_value()));
        }
        if let Some(valign) = self.valign {
            rules.push(format!("align-content:{}", valign.css_position()));
        }
        (!rules.is_empty()).then(|| rules.join(";"))
    }

    fn to_flex_style(&self) -> String {
        let layout = self.layout.unwrap_or(KmarkLayout::Column);
        let mut style = format!("display:flex;flex-direction:{};", layout.css_direction());
        if let Some(wrap) = self.wrap {
            style.push_str(if wrap {
                "flex-wrap:wrap;"
            } else {
                "flex-wrap:nowrap;"
            });
        }
        if let Some(gap) = &self.gap {
            style.push_str(&format!("gap:{gap};"));
        }
        style
    }
}

impl KmarkLayout {
    fn css_direction(self) -> &'static str {
        match self {
            Self::Row => "row",
            Self::Column => "column",
        }
    }
}

impl KmarkTextParams {
    fn merge(&mut self, other: &Self) {
        if let Some(color) = &other.color {
            self.color = Some(color.clone());
        }
        if let Some(background_color) = &other.background_color {
            self.background_color = Some(background_color.clone());
        }
        if let Some(font_size) = &other.font_size {
            self.font_size = Some(font_size.clone());
        }
        if let Some(font_weight) = &other.font_weight {
            self.font_weight = Some(font_weight.clone());
        }
        if let Some(font_family) = &other.font_family {
            self.font_family = Some(font_family.clone());
        }
        if let Some(font_style) = &other.font_style {
            self.font_style = Some(font_style.clone());
        }
        if let Some(letter_spacing) = &other.letter_spacing {
            self.letter_spacing = Some(letter_spacing.clone());
        }
        if let Some(line_height) = &other.line_height {
            self.line_height = Some(line_height.clone());
        }
        if let Some(underline) = other.underline {
            self.underline = Some(underline);
        }
        if let Some(strike) = other.strike {
            self.strike = Some(strike);
        }
        if let Some(ruby) = &other.ruby {
            self.ruby = Some(ruby.clone());
        }
    }

    /// A relative size on the block itself would otherwise resolve against
    /// the sheet's original font. Inline children still use their parent.
    fn to_block_style(&self) -> Option<String> {
        let factor = self.font_size.as_deref().and_then(|value| {
            if let Some(percent) = value.strip_suffix('%') {
                return percent.parse::<f64>().ok().map(|n| n / 100.0);
            }
            value.strip_suffix("em")?.parse::<f64>().ok()
        });
        if let Some(factor) = factor {
            let mut local = self.clone();
            local.font_size = Some(format!("calc(var(--kmark-block-base, 1em) * {factor})"));
            return local.to_style();
        }
        self.to_style()
    }

    fn to_style(&self) -> Option<String> {
        let mut rules = Vec::new();

        self.push_style_rules(&mut rules);

        (!rules.is_empty()).then(|| format!("{};", rules.join(";")))
    }

    fn push_style_rules(&self, rules: &mut Vec<String>) {
        if let Some(color) = &self.color {
            rules.push(format!("color:{color}"));
        }
        if let Some(font_size) = &self.font_size {
            rules.push(format!("font-size:{font_size}"));
        }
        if let Some(font_weight) = &self.font_weight {
            rules.push(format!("font-weight:{font_weight}"));
        }
        if let Some(font_family) = &self.font_family {
            rules.push(format!("font-family:{font_family}"));
        }
        if let Some(font_style) = &self.font_style {
            rules.push(format!("font-style:{font_style}"));
        }
        if let Some(letter_spacing) = &self.letter_spacing {
            rules.push(format!("letter-spacing:{letter_spacing}"));
        }
        if let Some(line_height) = &self.line_height {
            rules.push(format!("line-height:{line_height}"));
        }
    }

    /// Generated labels are not traversed as ordinary Markdown text runs.
    fn decorated_html(&self, escaped: &str) -> String {
        let mut rules = Vec::new();
        self.push_range_rules(&mut rules);
        if rules.is_empty() {
            escaped.to_owned()
        } else {
            format!(
                "<span class=\"kmark-inline\" style=\"{};\">{escaped}</span>",
                escape_html(&rules.join(";"))
            )
        }
    }

    fn push_range_rules(&self, rules: &mut Vec<String>) {
        let mut text_decorations = Vec::new();
        if self.underline == Some(true) {
            text_decorations.push("underline");
        }
        if self.strike == Some(true) {
            text_decorations.push("line-through");
        }
        if !text_decorations.is_empty() {
            rules.push(format!("text-decoration:{}", text_decorations.join(" ")));
        }
        if let Some(background_color) = &self.background_color {
            rules.push(format!("background-color:{background_color}"));
        }
    }
}

impl KmarkTableParams {
    fn merge(&mut self, other: &Self) {
        if let Some(cell_padding_x) = &other.cell_padding_x {
            self.cell_padding_x = Some(cell_padding_x.clone());
        }
        if let Some(cell_padding_y) = &other.cell_padding_y {
            self.cell_padding_y = Some(cell_padding_y.clone());
        }
        if let Some(fit) = other.fit {
            self.fit = Some(fit);
        }
        if let Some(layout) = other.layout {
            self.layout = Some(layout);
        }
    }

    fn to_style(&self) -> Option<String> {
        let mut rules = Vec::new();

        if let Some(cell_padding_x) = &self.cell_padding_x {
            rules.push(format!("--kmark-table-cell-padding-x:{cell_padding_x}"));
        }
        if let Some(cell_padding_y) = &self.cell_padding_y {
            rules.push(format!("--kmark-table-cell-padding-y:{cell_padding_y}"));
        }
        if let Some(layout) = self.layout {
            rules.push(format!("table-layout:{}", layout.css_value()));
        }

        (!rules.is_empty()).then(|| format!("{};", rules.join(";")))
    }
}

impl KmarkValign {
    fn css_position(self) -> &'static str {
        match self {
            Self::Top => "start",
            Self::Center => "center",
            Self::Bottom => "end",
            Self::Stretch => "stretch",
        }
    }
}

impl KmarkAlign {
    fn css_position(self) -> &'static str {
        match self {
            Self::Left => "start",
            Self::Center => "center",
            Self::Right => "end",
        }
    }

    fn css_text_value(self) -> &'static str {
        match self {
            Self::Left => "left",
            Self::Center => "center",
            Self::Right => "right",
        }
    }
}

impl KmarkVerticalAlign {
    fn name(self) -> &'static str {
        match self {
            Self::Top => "top",
            Self::Center => "center",
            Self::Bottom => "bottom",
        }
    }
}

impl KmarkTableFit {
    fn name(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Off => "off",
            Self::Shrink => "shrink",
        }
    }
}

impl KmarkTableLayout {
    fn css_value(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Fixed => "fixed",
        }
    }
}

fn is_markdown_container(end: TagEnd) -> bool {
    matches!(
        end,
        TagEnd::BlockQuote(_) | TagEnd::List(_) | TagEnd::Table | TagEnd::DefinitionList
    )
}

impl KmarkBlockEnd {
    fn from_start_tag(tag: &Tag<'_>) -> Option<Self> {
        match tag {
            Tag::Paragraph => Some(Self::Paragraph),
            Tag::Heading { .. } => Some(Self::Heading),
            Tag::BlockQuote(_) => Some(Self::BlockQuote),
            Tag::CodeBlock(_) => Some(Self::CodeBlock),
            Tag::List(_) => Some(Self::List),
            Tag::FootnoteDefinition(_) => Some(Self::FootnoteDefinition),
            Tag::DefinitionList => Some(Self::DefinitionList),
            Tag::Table(_) => Some(Self::Table),
            Tag::MetadataBlock(_) => Some(Self::MetadataBlock),
            Tag::HtmlBlock
            | Tag::Item
            | Tag::DefinitionListTitle
            | Tag::DefinitionListDefinition
            | Tag::TableHead
            | Tag::TableRow
            | Tag::TableCell
            | Tag::Emphasis
            | Tag::Strong
            | Tag::Strikethrough
            | Tag::Superscript
            | Tag::Subscript
            | Tag::Link { .. }
            | Tag::Image { .. } => None,
        }
    }

    fn matches_end(self, tag_end: &TagEnd) -> bool {
        matches!(
            (self, tag_end),
            (Self::Paragraph, TagEnd::Paragraph)
                | (Self::Heading, TagEnd::Heading(_))
                | (Self::BlockQuote, TagEnd::BlockQuote(_))
                | (Self::CodeBlock, TagEnd::CodeBlock)
                | (Self::List, TagEnd::List(_))
                | (Self::FootnoteDefinition, TagEnd::FootnoteDefinition)
                | (Self::DefinitionList, TagEnd::DefinitionList)
                | (Self::Table, TagEnd::Table)
                | (Self::MetadataBlock, TagEnd::MetadataBlock(_))
        )
    }
}

impl CssLength {
    fn new(value: impl Into<String>) -> Self {
        Self {
            value: value.into(),
        }
    }

    pub fn as_str(&self) -> &str {
        &self.value
    }
}

impl PageStyle {
    fn default_a4() -> Self {
        Self {
            width: CssLength::new(DEFAULT_PAGE_WIDTH),
            height: CssLength::new(DEFAULT_PAGE_HEIGHT),
            margin_top: CssLength::new(DEFAULT_PAGE_MARGIN_TOP),
            margin_right: CssLength::new(DEFAULT_PAGE_MARGIN_RIGHT),
            margin_bottom: CssLength::new(DEFAULT_PAGE_MARGIN_BOTTOM),
            margin_left: CssLength::new(DEFAULT_PAGE_MARGIN_LEFT),
        }
    }
}

impl PreviewTextStyle {
    fn default_preview() -> Self {
        Self {
            font_size: CssLength::new(DEFAULT_PREVIEW_FONT_SIZE),
            font_family: DEFAULT_PREVIEW_FONT_FAMILY.to_owned(),
            heading_font_family: String::new(),
        }
    }
}

impl PageNumberConfig {
    fn default_config() -> Self {
        Self {
            position: PageNumberPosition::None,
            format: "{page}".to_owned(),
            start: 1,
            reset: false,
            count: true,
            visible: true,
            style: PageNumberStyle::Decimal,
            font_size: CssLength::new("10pt"),
            color: "#666".to_owned(),
            margin_top: CssLength::new("8mm"),
            margin_bottom: CssLength::new("8mm"),
            margin_left: CssLength::new("12mm"),
            margin_right: CssLength::new("12mm"),
        }
    }

    fn apply(&mut self, directive: &PartialPageDirective) {
        if let Some(position) = directive.page_number_position {
            self.position = position;
        }
        if let Some(display) = directive.page_number_display {
            self.visible = display;
            if display && matches!(self.position, PageNumberPosition::None) {
                self.position = PageNumberPosition::BottomCenter;
            }
        }
        if let Some(format) = &directive.page_number_format {
            self.format = format.clone();
        }
        if let Some(start) = directive.page_number_start {
            self.start = start;
        }
        if let Some(reset) = directive.page_number_reset {
            self.reset = reset;
        }
        if let Some(count) = directive.page_number_count {
            self.count = count;
        }
        if let Some(visible) = directive.page_number_visible {
            self.visible = visible;
        }
        if let Some(style) = directive.page_number_style {
            self.style = style;
        }
        if let Some(font_size) = &directive.page_number_font_size {
            self.font_size = font_size.clone();
        }
        if let Some(color) = &directive.page_number_color {
            self.color = color.clone();
        }
        if let Some(margin_top) = &directive.page_number_margin_top {
            self.margin_top = margin_top.clone();
        }
        if let Some(margin_bottom) = &directive.page_number_margin_bottom {
            self.margin_bottom = margin_bottom.clone();
        }
        if let Some(margin_left) = &directive.page_number_margin_left {
            self.margin_left = margin_left.clone();
        }
        if let Some(margin_right) = &directive.page_number_margin_right {
            self.margin_right = margin_right.clone();
        }
    }
}

impl PageChromeConfig {
    fn default_config() -> Self {
        Self {
            header: PageChromeRegionConfig::default_config(),
            footer: PageChromeRegionConfig::default_config(),
        }
    }

    fn apply(&mut self, directive: &PartialPageDirective) {
        self.header.apply(&directive.page_header);
        self.footer.apply(&directive.page_footer);
    }
}

impl PageChromeRegionConfig {
    fn default_config() -> Self {
        Self {
            enabled: false,
            left: None,
            center: None,
            right: None,
            opacity: "1".to_owned(),
            offset: None,
            border_size: None,
            border_color: None,
            border_style: None,
            font_size: None,
            font_family: None,
            font_color: None,
            padding: None,
        }
    }

    fn apply(&mut self, directive: &PartialPageChromeRegionDirective) {
        if directive.enabled == Some(false) {
            self.enabled = false;
            self.left = None;
            self.center = None;
            self.right = None;
            return;
        }

        if let Some(left) = &directive.left {
            self.left = Some(left.clone());
        }
        if let Some(center) = &directive.center {
            self.center = Some(center.clone());
        }
        if let Some(right) = &directive.right {
            self.right = Some(right.clone());
        }
        if let Some(opacity) = &directive.opacity {
            self.opacity = opacity.clone();
        }
        if let Some(offset) = &directive.offset {
            self.offset = Some(offset.clone());
        }
        if let Some(border_size) = &directive.border_size {
            self.border_size = Some(border_size.clone());
        }
        if let Some(border_color) = &directive.border_color {
            self.border_color = Some(border_color.clone());
        }
        if let Some(border_style) = &directive.border_style {
            self.border_style = Some(border_style.clone());
        }
        if let Some(font_size) = &directive.font_size {
            self.font_size = Some(font_size.clone());
        }
        if let Some(font_family) = &directive.font_family {
            self.font_family = Some(font_family.clone());
        }
        if let Some(font_color) = &directive.font_color {
            self.font_color = Some(font_color.clone());
        }
        if let Some(padding) = &directive.padding {
            self.padding = Some(padding.clone());
        }

        self.enabled = self.left.is_some() || self.center.is_some() || self.right.is_some();
    }
}

impl PageNumberPosition {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::TopLeft => "top-left",
            Self::TopCenter => "top-center",
            Self::TopRight => "top-right",
            Self::BottomLeft => "bottom-left",
            Self::BottomCenter => "bottom-center",
            Self::BottomRight => "bottom-right",
        }
    }
}

impl PageNumberStyle {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Decimal => "decimal",
            Self::LowerRoman => "lower-roman",
            Self::UpperRoman => "upper-roman",
            Self::LowerAlpha => "lower-alpha",
            Self::UpperAlpha => "upper-alpha",
        }
    }
}

impl PageGeometryBasis {
    fn default_a4() -> Self {
        Self {
            page_size: PageSizePreset::A4,
            page_orientation: PageOrientation::Portrait,
            page_width: None,
            page_height: None,
        }
    }

    fn apply(&mut self, directive: &PartialPageDirective) {
        if let Some(page_size) = directive.page_size {
            self.page_size = page_size;
            if page_size.has_landscape_default() && directive.page_orientation.is_none() {
                self.page_orientation = PageOrientation::Landscape;
            }
            if directive.page_width.is_none() || directive.page_height.is_none() {
                self.page_width = None;
                self.page_height = None;
            }
        }

        if let Some(page_orientation) = directive.page_orientation {
            self.page_orientation = page_orientation;
        }

        if let (Some(page_width), Some(page_height)) =
            (&directive.page_width, &directive.page_height)
        {
            self.page_width = Some(page_width.clone());
            self.page_height = Some(page_height.clone());
        }
    }

    fn to_page_size(&self) -> (CssLength, CssLength) {
        if let (Some(page_width), Some(page_height)) = (&self.page_width, &self.page_height) {
            return (page_width.clone(), page_height.clone());
        }

        let (portrait_width, portrait_height) = self.page_size.portrait_size();

        match self.page_orientation {
            PageOrientation::Portrait => (portrait_width, portrait_height),
            PageOrientation::Landscape => (portrait_height, portrait_width),
        }
    }
}

impl PageSizePreset {
    fn has_landscape_default(self) -> bool {
        matches!(self, Self::Ratio16x9 | Self::Ratio4x3)
    }

    fn portrait_size(self) -> (CssLength, CssLength) {
        match self {
            Self::Ratio16x9 => (CssLength::new("187mm"), CssLength::new("333mm")),
            Self::Ratio4x3 => (CssLength::new("216mm"), CssLength::new("288mm")),
            Self::Ratio1x1 => (CssLength::new("250mm"), CssLength::new("250mm")),
            Self::A3 => (CssLength::new("297mm"), CssLength::new("420mm")),
            Self::A4 | Self::Custom => (CssLength::new("210mm"), CssLength::new("297mm")),
            Self::A5 => (CssLength::new("148mm"), CssLength::new("210mm")),
            Self::B4 => (CssLength::new("250mm"), CssLength::new("353mm")),
            Self::B5 => (CssLength::new("176mm"), CssLength::new("250mm")),
            Self::Letter => (CssLength::new("8.5in"), CssLength::new("11in")),
            Self::Legal => (CssLength::new("8.5in"), CssLength::new("14in")),
        }
    }
}

impl PartialPageDirective {
    // Consolidate shorthand and individual properties in a single layer before
    // replacing the corresponding properties inherited from its parent.
    fn overlay(&mut self, other: &Self) {
        if other.page_size.is_some() {
            self.page_width = None;
            self.page_height = None;
        }
        if other.page_margin.is_some() {
            self.page_margin_top = None;
            self.page_margin_right = None;
            self.page_margin_bottom = None;
            self.page_margin_left = None;
        }
        if other.page_number_display.is_some() {
            self.page_number_visible = None;
        }
        self.merge(other);
        // Resolve show only after inheriting the current position. A later
        // hide/show pair must preserve this position.
        if self.page_number_display == Some(true)
            && matches!(
                self.page_number_position,
                None | Some(PageNumberPosition::None)
            )
        {
            self.page_number_position = Some(PageNumberPosition::BottomCenter);
        }
    }

    fn merge(&mut self, other: &Self) {
        if let Some(page_size) = other.page_size {
            self.page_size = Some(page_size);
        }
        if let Some(page_orientation) = other.page_orientation {
            self.page_orientation = Some(page_orientation);
        }
        if let Some(page_width) = &other.page_width {
            self.page_width = Some(page_width.clone());
        }
        if let Some(page_height) = &other.page_height {
            self.page_height = Some(page_height.clone());
        }
        if let Some(page_margin) = &other.page_margin {
            self.page_margin = Some(page_margin.clone());
        }
        if let Some(page_margin_top) = &other.page_margin_top {
            self.page_margin_top = Some(page_margin_top.clone());
        }
        if let Some(page_margin_right) = &other.page_margin_right {
            self.page_margin_right = Some(page_margin_right.clone());
        }
        if let Some(page_margin_bottom) = &other.page_margin_bottom {
            self.page_margin_bottom = Some(page_margin_bottom.clone());
        }
        if let Some(page_margin_left) = &other.page_margin_left {
            self.page_margin_left = Some(page_margin_left.clone());
        }
        if let Some(page_font_size) = &other.page_font_size {
            self.page_font_size = Some(page_font_size.clone());
        }
        if let Some(page_font_family) = &other.page_font_family {
            self.page_font_family = Some(page_font_family.clone());
        }
        if let Some(page_heading_font_family) = &other.page_heading_font_family {
            self.page_heading_font_family = Some(page_heading_font_family.clone());
        }
        if let Some(page_number_position) = other.page_number_position {
            self.page_number_position = Some(page_number_position);
        }
        if let Some(page_number_display) = other.page_number_display {
            self.page_number_display = Some(page_number_display);
        }
        if let Some(page_number_format) = &other.page_number_format {
            self.page_number_format = Some(page_number_format.clone());
        }
        if let Some(page_number_start) = other.page_number_start {
            self.page_number_start = Some(page_number_start);
        }
        if let Some(page_number_reset) = other.page_number_reset {
            self.page_number_reset = Some(page_number_reset);
        }
        if let Some(page_number_count) = other.page_number_count {
            self.page_number_count = Some(page_number_count);
        }
        if let Some(page_number_visible) = other.page_number_visible {
            self.page_number_visible = Some(page_number_visible);
        }
        if let Some(page_number_style) = other.page_number_style {
            self.page_number_style = Some(page_number_style);
        }
        if let Some(page_number_font_size) = &other.page_number_font_size {
            self.page_number_font_size = Some(page_number_font_size.clone());
        }
        if let Some(page_number_color) = &other.page_number_color {
            self.page_number_color = Some(page_number_color.clone());
        }
        if let Some(page_number_margin_top) = &other.page_number_margin_top {
            self.page_number_margin_top = Some(page_number_margin_top.clone());
        }
        if let Some(page_number_margin_bottom) = &other.page_number_margin_bottom {
            self.page_number_margin_bottom = Some(page_number_margin_bottom.clone());
        }
        if let Some(page_number_margin_left) = &other.page_number_margin_left {
            self.page_number_margin_left = Some(page_number_margin_left.clone());
        }
        if let Some(page_number_margin_right) = &other.page_number_margin_right {
            self.page_number_margin_right = Some(page_number_margin_right.clone());
        }
        self.page_header.merge(&other.page_header);
        self.page_footer.merge(&other.page_footer);
    }

    fn has_page_directive(&self) -> bool {
        self.page_size.is_some()
            || self.page_orientation.is_some()
            || self.page_width.is_some()
            || self.page_height.is_some()
            || self.page_margin.is_some()
            || self.page_margin_top.is_some()
            || self.page_margin_right.is_some()
            || self.page_margin_bottom.is_some()
            || self.page_margin_left.is_some()
            || self.page_font_size.is_some()
            || self.page_font_family.is_some()
            || self.page_heading_font_family.is_some()
            || self.has_page_number_directive()
            || self.has_page_chrome_directive()
    }

    fn has_page_number_directive(&self) -> bool {
        self.page_number_position.is_some()
            || self.page_number_display.is_some()
            || self.page_number_format.is_some()
            || self.page_number_start.is_some()
            || self.page_number_reset.is_some()
            || self.page_number_count.is_some()
            || self.page_number_visible.is_some()
            || self.page_number_style.is_some()
            || self.page_number_font_size.is_some()
            || self.page_number_color.is_some()
            || self.page_number_margin_top.is_some()
            || self.page_number_margin_bottom.is_some()
            || self.page_number_margin_left.is_some()
            || self.page_number_margin_right.is_some()
    }

    fn has_page_chrome_directive(&self) -> bool {
        self.page_header.has_directive() || self.page_footer.has_directive()
    }
}

impl PartialPageChromeRegionDirective {
    fn set_enabled(&mut self, enabled: bool) {
        self.enabled = Some(enabled);
        if !enabled {
            self.left = None;
            self.center = None;
            self.right = None;
        }
    }

    fn set_left(&mut self, value: String) {
        self.left = Some(value);
        self.enabled = Some(true);
    }

    fn set_center(&mut self, value: String) {
        self.center = Some(value);
        self.enabled = Some(true);
    }

    fn set_right(&mut self, value: String) {
        self.right = Some(value);
        self.enabled = Some(true);
    }

    fn set_opacity(&mut self, value: String) {
        self.opacity = Some(value);
    }

    fn set_offset(&mut self, value: CssLength) {
        self.offset = Some(value);
    }

    fn set_border_size(&mut self, value: String) {
        self.border_size = Some(value);
    }

    fn set_border_color(&mut self, value: String) {
        self.border_color = Some(value);
    }

    fn set_border_style(&mut self, value: String) {
        self.border_style = Some(value);
    }

    fn set_font_size(&mut self, value: String) {
        self.font_size = Some(value);
    }

    fn set_font_family(&mut self, value: String) {
        self.font_family = Some(value);
    }

    fn set_font_color(&mut self, value: String) {
        self.font_color = Some(value);
    }

    fn set_padding(&mut self, value: String) {
        self.padding = Some(value);
    }

    fn merge(&mut self, other: &Self) {
        if other.enabled == Some(false) {
            self.set_enabled(false);
            // Suppress the slots, but keep styling supplied alongside the
            // disable flag for the next explicit header/footer text.
        }

        if let Some(left) = &other.left {
            self.left = Some(left.clone());
        }
        if let Some(center) = &other.center {
            self.center = Some(center.clone());
        }
        if let Some(right) = &other.right {
            self.right = Some(right.clone());
        }
        if let Some(opacity) = &other.opacity {
            self.opacity = Some(opacity.clone());
        }
        if let Some(offset) = &other.offset {
            self.offset = Some(offset.clone());
        }
        if let Some(border_size) = &other.border_size {
            self.border_size = Some(border_size.clone());
        }
        if let Some(border_color) = &other.border_color {
            self.border_color = Some(border_color.clone());
        }
        if let Some(border_style) = &other.border_style {
            self.border_style = Some(border_style.clone());
        }
        if let Some(font_size) = &other.font_size {
            self.font_size = Some(font_size.clone());
        }
        if let Some(font_family) = &other.font_family {
            self.font_family = Some(font_family.clone());
        }
        if let Some(font_color) = &other.font_color {
            self.font_color = Some(font_color.clone());
        }
        if let Some(padding) = &other.padding {
            self.padding = Some(padding.clone());
        }
        if other.enabled == Some(true)
            || other.left.is_some()
            || other.center.is_some()
            || other.right.is_some()
        {
            self.enabled = Some(true);
        }
    }

    fn has_directive(&self) -> bool {
        self.enabled.is_some()
            || self.left.is_some()
            || self.center.is_some()
            || self.right.is_some()
            || self.opacity.is_some()
            || self.offset.is_some()
            || self.border_size.is_some()
            || self.border_color.is_some()
            || self.border_style.is_some()
            || self.font_size.is_some()
            || self.font_family.is_some()
            || self.font_color.is_some()
            || self.padding.is_some()
    }
}

impl DocumentPageConfig {
    fn default_config() -> Self {
        Self {
            geometry: PageGeometryBasis::default_a4(),
            default_page_style: PageStyle::default_a4(),
            default_text_style: PreviewTextStyle::default_preview(),
            page_number_config: PageNumberConfig::default_config(),
            page_chrome_config: PageChromeConfig::default_config(),
        }
    }

    fn resolve_page(&self, page_directive: &PartialPageDirective) -> Self {
        let mut geometry = self.geometry.clone();
        geometry.apply(page_directive);

        let (width, height) = geometry.to_page_size();
        let mut page_style = self.default_page_style.clone();
        page_style.width = width;
        page_style.height = height;

        if let Some(page_margin) = &page_directive.page_margin {
            page_style.margin_top = page_margin.clone();
            page_style.margin_right = page_margin.clone();
            page_style.margin_bottom = page_margin.clone();
            page_style.margin_left = page_margin.clone();
        }
        if let Some(page_margin_top) = &page_directive.page_margin_top {
            page_style.margin_top = page_margin_top.clone();
        }
        if let Some(page_margin_right) = &page_directive.page_margin_right {
            page_style.margin_right = page_margin_right.clone();
        }
        if let Some(page_margin_bottom) = &page_directive.page_margin_bottom {
            page_style.margin_bottom = page_margin_bottom.clone();
        }
        if let Some(page_margin_left) = &page_directive.page_margin_left {
            page_style.margin_left = page_margin_left.clone();
        }

        let mut text_style = self.default_text_style.clone();
        if let Some(page_font_size) = &page_directive.page_font_size {
            text_style.font_size = page_font_size.clone();
        }
        if let Some(page_font_family) = &page_directive.page_font_family {
            text_style.font_family = page_font_family.clone();
        }
        if let Some(page_heading_font_family) = &page_directive.page_heading_font_family {
            text_style.heading_font_family = page_heading_font_family.clone();
        }

        let mut page_number_config = self.page_number_config.clone();
        page_number_config.apply(page_directive);
        let mut page_chrome_config = self.page_chrome_config.clone();
        page_chrome_config.apply(page_directive);

        Self {
            geometry,
            default_page_style: page_style,
            default_text_style: text_style,
            page_number_config,
            page_chrome_config,
        }
    }
}

impl KmarkBoxParams {
    fn reset_inherited_sides(&mut self, child: &Self) {
        self.margin.reset_inherited_sides(&child.margin);
        self.padding.reset_inherited_sides(&child.padding);
    }

    fn merge(&mut self, other: &Self) {
        self.placement.merge(other.placement);
        if let Some(width) = &other.width {
            self.width = Some(width.clone());
        }
        if let Some(height) = &other.height {
            self.height = Some(height.clone());
        }
        if let Some(border_size) = &other.border_size {
            self.border_size = Some(border_size.clone());
        }
        if let Some(border_color) = &other.border_color {
            self.border_color = Some(border_color.clone());
        }
        if let Some(border_style) = &other.border_style {
            self.border_style = Some(border_style.clone());
        }
        if let Some(radius) = &other.radius {
            self.radius = Some(radius.clone());
        }
        if let Some(background) = &other.background {
            self.background = Some(background.clone());
        }
        if let Some(opacity) = &other.opacity {
            self.opacity = Some(opacity.clone());
        }
        if let Some(rotate) = &other.rotate {
            self.rotate = Some(rotate.clone());
        }
        if let Some(shadow) = &other.shadow {
            self.shadow = Some(shadow.clone());
        }
        self.margin.merge(&other.margin);
        self.padding.merge(&other.padding);
    }

    fn has_box_directives(&self) -> bool {
        self.width.is_some()
            || self.height.is_some()
            || self.border_size.is_some()
            || self.border_color.is_some()
            || self.border_style.is_some()
            || self.radius.is_some()
            || self.background.is_some()
            || self.opacity.is_some()
            || self.rotate.is_some()
            || self.shadow.is_some()
            || self.margin.is_set()
            || self.padding.is_set()
    }

    fn has_explicit_width(&self) -> bool {
        self.width.is_some()
    }

    fn has_page_fit_dimension(&self) -> bool {
        self.width.as_ref().is_some_and(KmarkSizeValue::is_page_fit)
            || self
                .height
                .as_ref()
                .is_some_and(KmarkSizeValue::is_page_fit)
    }

    fn has_page_fit_contain_dimension(&self) -> bool {
        self.width
            .as_ref()
            .is_some_and(KmarkSizeValue::is_page_fit_contain)
            || self
                .height
                .as_ref()
                .is_some_and(KmarkSizeValue::is_page_fit_contain)
    }

    fn to_media_style(&self, position: Option<&str>) -> Option<String> {
        let mut rules = Vec::new();

        self.push_size_style_rules(&mut rules);
        if self.has_page_fit_dimension() || self.margin.has_auto() {
            rules.push("display:block".to_owned());
        }
        if position.is_some() || self.has_page_fit_contain_dimension() {
            rules.push("object-fit:contain".to_owned());
        }
        if let Some(position) = position {
            rules.push(format!("object-position:{position}"));
        }
        self.push_decoration_style_rules(&mut rules);
        if self.rotate.is_some() {
            rules.push("transform-box:border-box".to_owned());
            rules.push("transform-origin:center".to_owned());
        }
        if self.radius.is_some() {
            rules.push("overflow:hidden".to_owned());
        }
        self.push_fit_box_style_rules(&mut rules);

        (!rules.is_empty()).then(|| format!("{};", rules.join(";")))
    }

    fn to_box_style(&self) -> Option<String> {
        let mut rules = Vec::new();

        self.push_box_style_rules(&mut rules);

        (!rules.is_empty()).then(|| format!("{};", rules.join(";")))
    }

    fn push_box_style_rules(&self, rules: &mut Vec<String>) {
        self.push_size_style_rules(rules);
        self.push_decoration_style_rules(rules);
        self.push_fit_box_style_rules(rules);
    }

    fn push_size_style_rules(&self, rules: &mut Vec<String>) {
        if let Some(width) = &self.width {
            width.push_width_style_rules(rules);
        }
        if let Some(height) = &self.height {
            height.push_height_style_rules(rules);
        }
    }

    fn push_decoration_style_rules(&self, rules: &mut Vec<String>) {
        self.placement.push_rules(rules);
        if let Some(border_size) = &self.border_size {
            rules.push(format!("border-width:{border_size}"));
        }
        if let Some(border_style) = self
            .border_style
            .as_deref()
            .or_else(|| self.border_size.as_ref().map(|_| "solid"))
        {
            rules.push(format!("border-style:{border_style}"));
        }
        if let Some(border_color) = &self.border_color {
            rules.push(format!("border-color:{border_color}"));
        }
        if let Some(radius) = &self.radius {
            rules.push(format!("border-radius:{radius}"));
        }
        if let Some(background) = &self.background {
            rules.push(format!("background:{background}"));
        }
        if let Some(opacity) = &self.opacity {
            rules.push(format!("opacity:{opacity}"));
        }
        if let Some(rotate) = &self.rotate {
            rules.push(format!("transform:{rotate}"));
        }
        if let Some(shadow) = &self.shadow {
            rules.push(format!("box-shadow:{shadow}"));
        }
        if !self.has_page_fit_dimension() || !self.margin.use_page_fit_default() {
            self.margin.push_rules("margin", rules);
        }
        self.padding.push_rules("padding", rules);
    }

    fn push_fit_box_style_rules(&self, rules: &mut Vec<String>) {
        if self
            .width
            .as_ref()
            .is_some_and(KmarkSizeValue::needs_box_sizing)
            || self
                .height
                .as_ref()
                .is_some_and(KmarkSizeValue::needs_box_sizing)
        {
            rules.push("box-sizing:border-box".to_owned());
        }

        if self.has_page_fit_dimension() && self.margin.use_page_fit_default() {
            rules.push("margin:0".to_owned());
        }
    }
}

impl KmarkVideoParams {
    fn merge(&mut self, other: &Self) {
        if let Some(autoplay) = other.autoplay {
            self.autoplay = Some(autoplay);
        }
        if let Some(muted) = other.muted {
            self.muted = Some(muted);
        }
        if let Some(loop_playback) = other.loop_playback {
            self.loop_playback = Some(loop_playback);
        }
        if let Some(poster) = &other.poster {
            self.poster = Some(poster.clone());
        }
        if let Some(poster_time_seconds) = &other.poster_time_seconds {
            self.poster_time_seconds = Some(poster_time_seconds.clone());
        }
    }
}

impl KmarkModelParams {
    fn merge(&mut self, other: &Self) {
        if let Some(view) = &other.view {
            self.view = Some(view.clone());
        }
        if let Some(projection) = &other.projection {
            self.projection = Some(projection.clone());
        }
        if let Some(fov) = &other.fov {
            self.fov = Some(fov.clone());
        }
        if let Some(camera_yaw) = &other.camera_yaw {
            self.camera_yaw = Some(camera_yaw.clone());
        }
        if let Some(camera_pitch) = &other.camera_pitch {
            self.camera_pitch = Some(camera_pitch.clone());
        }
        if let Some(camera_distance) = &other.camera_distance {
            self.camera_distance = Some(camera_distance.clone());
        }
        if let Some(camera_position) = &other.camera_position {
            self.camera_position = Some(camera_position.clone());
        }
        if let Some(camera_target) = &other.camera_target {
            self.camera_target = Some(camera_target.clone());
        }
        if let Some(camera_zoom) = &other.camera_zoom {
            self.camera_zoom = Some(camera_zoom.clone());
        }
        if let Some(light_preset) = &other.light_preset {
            self.light_preset = Some(light_preset.clone());
        }
        if let Some(controls) = other.controls {
            self.controls = Some(controls);
        }
        if let Some(rotate) = other.rotate {
            self.rotate = Some(rotate);
        }
        if let Some(zoom) = other.zoom {
            self.zoom = Some(zoom);
        }
        if let Some(pan) = other.pan {
            self.pan = Some(pan);
        }
        if let Some(auto_rotate) = other.auto_rotate {
            self.auto_rotate = Some(auto_rotate);
        }
        if let Some(auto_rotate_speed) = &other.auto_rotate_speed {
            self.auto_rotate_speed = Some(auto_rotate_speed.clone());
        }
        if let Some(turn_table) = other.turn_table {
            self.turn_table = Some(turn_table);
        }
        if let Some(turn_table_speed) = &other.turn_table_speed {
            self.turn_table_speed = Some(turn_table_speed.clone());
        }
        if let Some(turn_table_axis) = &other.turn_table_axis {
            self.turn_table_axis = Some(turn_table_axis.clone());
        }
        if let Some(background) = &other.background {
            self.background = Some(background.clone());
        }
        if let Some(loading) = &other.loading {
            self.loading = Some(loading.clone());
        }
        if let Some(poster) = &other.poster {
            self.poster = Some(poster.clone());
        }
        if let Some(convert) = &other.convert {
            self.convert = Some(convert.clone());
        }
        if let Some(convert_force) = other.convert_force {
            self.convert_force = Some(convert_force);
        }
        if let Some(convert_scale) = &other.convert_scale {
            self.convert_scale = Some(convert_scale.clone());
        }
        if let Some(convert_up) = &other.convert_up {
            self.convert_up = Some(convert_up.clone());
        }
        if let Some(convert_center) = other.convert_center {
            self.convert_center = Some(convert_center);
        }
        if let Some(shadow) = other.shadow {
            self.shadow = Some(shadow);
        }
        if let Some(grid) = other.grid {
            self.grid = Some(grid);
        }
        if let Some(axes) = other.axes {
            self.axes = Some(axes);
        }
    }
}

impl KmarkSizeValue {
    fn is_page_fit(&self) -> bool {
        matches!(self, Self::PageFit | Self::PageFitContain)
    }

    fn is_page_fit_contain(&self) -> bool {
        matches!(self, Self::PageFitContain)
    }

    fn needs_box_sizing(&self) -> bool {
        matches!(self, Self::Fit | Self::PageFit | Self::PageFitContain)
    }

    fn push_width_style_rules(&self, rules: &mut Vec<String>) {
        match self {
            Self::Length(width) => rules.push(format!("width:{width}")),
            Self::Fit => {
                rules.push("width:fit-content".to_owned());
                rules.push("max-width:100%".to_owned());
            }
            Self::PageFit => {
                rules.push("width:var(--kmark-page-fit-width,100%)".to_owned());
            }
            Self::PageFitContain => {
                rules.push("max-width:var(--kmark-page-fit-width,100%)".to_owned());
                rules.push("width:var(--kmark-page-fit-contain-width,auto)".to_owned());
            }
        }
    }

    fn push_height_style_rules(&self, rules: &mut Vec<String>) {
        match self {
            Self::Length(height) => rules.push(format!("height:{height}")),
            Self::Fit => rules.push("height:fit-content".to_owned()),
            Self::PageFit => {
                rules.push("height:var(--kmark-page-fit-height,auto)".to_owned());
            }
            Self::PageFitContain => {
                rules.push("max-height:var(--kmark-page-fit-height,none)".to_owned());
                rules.push("height:var(--kmark-page-fit-contain-height,auto)".to_owned());
            }
        }
    }
}

fn footnote_definition_id(number: usize) -> String {
    format!("fn-{number}")
}

fn footnote_reference_id(number: usize, occurrence: usize) -> String {
    format!("fnref-{number}-{occurrence}")
}

fn metadata_block_name(kind: MetadataBlockKind) -> &'static str {
    match kind {
        MetadataBlockKind::YamlStyle => "yaml",
        MetadataBlockKind::PlusesStyle => "pluses",
    }
}

impl CalloutKind {
    fn from_marker(value: &str) -> Option<Self> {
        match value.trim().to_ascii_lowercase().as_str() {
            "note" => Some(Self::Note),
            "tip" => Some(Self::Tip),
            "important" => Some(Self::Important),
            "warning" => Some(Self::Warning),
            "caution" => Some(Self::Caution),
            _ => None,
        }
    }

    fn name(self) -> &'static str {
        match self {
            Self::Note => "note",
            Self::Tip => "tip",
            Self::Important => "important",
            Self::Warning => "warning",
            Self::Caution => "caution",
        }
    }

    fn default_title(self) -> &'static str {
        match self {
            Self::Note => "Note",
            Self::Tip => "Tip",
            Self::Important => "Important",
            Self::Warning => "Warning",
            Self::Caution => "Caution",
        }
    }
}

fn parse_callout_start(
    content: &str,
    range: &Range<usize>,
    blockquote_depth: usize,
) -> Option<CalloutStart> {
    let line_span = first_line_span_in_range(content, range.clone())?;
    let line = &content[line_span.start..line_span.content_end];
    let quote_content = strip_blockquote_markers(line, blockquote_depth + 1)?;
    let (kind, title) = parse_callout_marker_line(quote_content.trim_start())?;

    Some(CalloutStart {
        kind,
        title,
        marker_line_end: line_span.content_end,
    })
}

fn first_line_span_in_range(content: &str, range: Range<usize>) -> Option<MarkdownLineSpan> {
    let range = normalize_source_range(content, range);

    if range.start >= range.end || range.start >= content.len() {
        return None;
    }

    let start = range.start;
    let mut end = start;
    let bounded_end = range.end.min(content.len());
    let bytes = content.as_bytes();

    while end < bounded_end && bytes[end] != b'\n' {
        end += 1;
    }

    let mut content_end = end;
    if content_end > start && bytes[content_end - 1] == b'\r' {
        content_end -= 1;
    }
    let line_end = if end < bounded_end { end + 1 } else { end };

    Some(MarkdownLineSpan {
        start,
        content_end,
        end: line_end,
    })
}

fn strip_blockquote_markers(line: &str, marker_count: usize) -> Option<&str> {
    let bytes = line.as_bytes();
    let mut offset = 0usize;

    for _ in 0..marker_count {
        while matches!(bytes.get(offset), Some(b' ' | b'\t')) {
            offset += 1;
        }

        if !matches!(bytes.get(offset), Some(b'>')) {
            return None;
        }
        offset += 1;

        if matches!(bytes.get(offset), Some(b' ' | b'\t')) {
            offset += 1;
        }
    }

    Some(&line[offset..])
}

fn parse_callout_marker_line(line: &str) -> Option<(CalloutKind, String)> {
    let rest = line.strip_prefix("[!")?;
    let type_end = rest.find(']')?;
    let kind = CalloutKind::from_marker(&rest[..type_end])?;
    let mut title = rest[type_end + 1..].trim_start();

    if title.starts_with('+') || title.starts_with('-') {
        title = title[1..].trim_start();
    }

    Some((kind, title.trim().to_owned()))
}

fn code_block_language(kind: &CodeBlockKind<'_>) -> Option<String> {
    match kind {
        CodeBlockKind::Indented => None,
        CodeBlockKind::Fenced(info) => {
            let language = info.split_whitespace().next().unwrap_or_default().trim();
            (!language.is_empty()).then_some(language.to_string())
        }
    }
}

fn is_mermaid_code_block(kind: &CodeBlockKind<'_>) -> bool {
    code_block_language(kind).is_some_and(|language| language.eq_ignore_ascii_case("mermaid"))
}

fn is_plantuml_code_block(kind: &CodeBlockKind<'_>) -> bool {
    code_block_language(kind).is_some_and(|language| language.eq_ignore_ascii_case("plantuml"))
}

fn is_dot_code_block(kind: &CodeBlockKind<'_>) -> bool {
    code_block_language(kind).is_some_and(|language| language.eq_ignore_ascii_case("dot"))
}

fn collect_line_starts(content: &str) -> Vec<usize> {
    let mut line_starts = vec![0];

    for (index, character) in content.char_indices() {
        if character == '\n' {
            line_starts.push(index + 1);
        }
    }

    line_starts
}

fn resolve_source_line_range(
    content: &str,
    line_starts: &[usize],
    line_offset: usize,
    source_line_by_clean_line: &[usize],
    range: &Range<usize>,
) -> (usize, usize) {
    let start_line = resolve_source_line_number(
        line_starts,
        source_line_by_clean_line,
        line_offset,
        range.start,
    );

    if content.is_empty() {
        return (start_line, start_line);
    }

    let end_offset = range
        .end
        .saturating_sub(1)
        .min(content.len().saturating_sub(1));
    let end_line = resolve_source_line_number(
        line_starts,
        source_line_by_clean_line,
        line_offset,
        end_offset,
    );

    (start_line, end_line.max(start_line))
}

fn resolve_source_line_number(
    line_starts: &[usize],
    source_line_by_clean_line: &[usize],
    line_offset: usize,
    offset: usize,
) -> usize {
    let clean_line = resolve_line_number(line_starts, offset);

    source_line_by_clean_line
        .get(clean_line)
        .copied()
        .unwrap_or(line_offset + clean_line)
}

fn resolve_line_number(line_starts: &[usize], offset: usize) -> usize {
    match line_starts.binary_search(&offset) {
        Ok(index) => index,
        Err(index) => index.saturating_sub(1),
    }
}

fn is_page_break_token(text: &str) -> bool {
    text.starts_with(PAGE_BREAK_TOKEN_OPEN)
        && text.ends_with(PAGE_BREAK_TOKEN_CLOSE)
        && text[PAGE_BREAK_TOKEN_OPEN.len()..text.len() - PAGE_BREAK_TOKEN_CLOSE.len()].trim()
            == "---"
}

fn is_pending_kmark_target_event(event: &Event<'static>) -> bool {
    match event {
        Event::Start(Tag::HtmlBlock) | Event::End(TagEnd::HtmlBlock) => true,
        Event::Start(Tag::Image { .. } | Tag::Item) | Event::Rule => true,
        Event::Start(tag) => KmarkBlockEnd::from_start_tag(tag).is_some(),
        _ => false,
    }
}

fn parse_kmark_page_directive_tokens(pairs: &[(String, String)]) -> Option<PartialPageDirective> {
    let mut directive = PartialPageDirective::default();

    for (key, value) in pairs {
        let value = crate::kmark_param_schema::canonical_value(key, trim_kmark_quotes(value));

        if key == "page_scope" {
            return None;
        }

        match crate::kmark_param_schema::canonical_name(key) {
            "page_size" => {
                if let Some(page_size) = parse_kmark_page_size_value(value) {
                    directive.page_size = Some(page_size);
                }
            }
            "page_direction" => {
                if let Some(page_orientation) = parse_kmark_page_orientation_value(value) {
                    directive.page_orientation = Some(page_orientation);
                }
            }
            "page_width" => {
                if let Some(page_width) = parse_kmark_page_length_value(value) {
                    directive.page_width = Some(page_width);
                }
            }
            "page_height" => {
                if let Some(page_height) = parse_kmark_page_length_value(value) {
                    directive.page_height = Some(page_height);
                }
            }
            "page_margin" => {
                if let Some(page_margin) = parse_kmark_page_length_value(value) {
                    directive.page_margin = Some(page_margin);
                }
            }
            "page_margin_top" => {
                if let Some(page_margin_top) = parse_kmark_page_length_value(value) {
                    directive.page_margin_top = Some(page_margin_top);
                }
            }
            "page_margin_right" => {
                if let Some(page_margin_right) = parse_kmark_page_length_value(value) {
                    directive.page_margin_right = Some(page_margin_right);
                }
            }
            "page_margin_bottom" => {
                if let Some(page_margin_bottom) = parse_kmark_page_length_value(value) {
                    directive.page_margin_bottom = Some(page_margin_bottom);
                }
            }
            "page_margin_left" => {
                if let Some(page_margin_left) = parse_kmark_page_length_value(value) {
                    directive.page_margin_left = Some(page_margin_left);
                }
            }
            "page_font_size" => {
                if let Some(page_font_size) = parse_kmark_page_length_value(value) {
                    directive.page_font_size = Some(page_font_size);
                }
            }
            "page_font_family" => {
                if let Some(page_font_family) = parse_kmark_font_family_value(value) {
                    directive.page_font_family = Some(page_font_family);
                }
            }
            "page_heading_font_family" => {
                if let Some(page_heading_font_family) = parse_kmark_font_family_value(value) {
                    directive.page_heading_font_family = Some(page_heading_font_family);
                }
            }
            "page_number" => {
                if let Some((position, display)) = parse_kmark_page_number_value(value) {
                    directive.page_number_position = position;
                    directive.page_number_display = display;
                }
            }
            "page_number_format" => {
                if let Some(format) = parse_kmark_page_number_format_value(value) {
                    directive.page_number_format = Some(format);
                }
            }
            "page_number_start" => {
                if let Some(start) = parse_kmark_positive_u32_value(value) {
                    directive.page_number_start = Some(start);
                }
            }
            "page_number_reset" => {
                if let Some(reset) = parse_kmark_bool_value(value) {
                    directive.page_number_reset = Some(reset);
                }
            }
            "page_number_count" => {
                if let Some(count) = parse_kmark_bool_value(value) {
                    directive.page_number_count = Some(count);
                }
            }
            "page_number_visible" => {
                if let Some(visible) = parse_kmark_bool_value(value) {
                    directive.page_number_visible = Some(visible);
                }
            }
            "page_number_style" => {
                if let Some(style) = parse_kmark_page_number_style_value(value) {
                    directive.page_number_style = Some(style);
                }
            }
            "page_number_font_size" => {
                if let Some(font_size) = parse_kmark_page_length_value(value) {
                    directive.page_number_font_size = Some(font_size);
                }
            }
            "page_number_color" => {
                if let Some(color) = parse_kmark_border_color_value(trim_kmark_quotes(value)) {
                    directive.page_number_color = Some(color);
                }
            }
            "page_number_margin_top" => {
                if let Some(margin_top) = parse_kmark_page_length_value(value) {
                    directive.page_number_margin_top = Some(margin_top);
                }
            }
            "page_number_margin_bottom" => {
                if let Some(margin_bottom) = parse_kmark_page_length_value(value) {
                    directive.page_number_margin_bottom = Some(margin_bottom);
                }
            }
            "page_number_margin_left" => {
                if let Some(margin_left) = parse_kmark_page_length_value(value) {
                    directive.page_number_margin_left = Some(margin_left);
                }
            }
            "page_number_margin_right" => {
                if let Some(margin_right) = parse_kmark_page_length_value(value) {
                    directive.page_number_margin_right = Some(margin_right);
                }
            }
            "page_header" => {
                if let Some(enabled) = parse_kmark_bool_value(value) {
                    directive.page_header.set_enabled(enabled);
                }
            }
            "page_header_left" => {
                if let Some(text) = parse_kmark_page_chrome_text_value(value) {
                    directive.page_header.set_left(text);
                }
            }
            "page_header_center" => {
                if let Some(text) = parse_kmark_page_chrome_text_value(value) {
                    directive.page_header.set_center(text);
                }
            }
            "page_header_right" => {
                if let Some(text) = parse_kmark_page_chrome_text_value(value) {
                    directive.page_header.set_right(text);
                }
            }
            "page_header_opacity" => {
                if let Some(opacity) = parse_kmark_opacity_value(value) {
                    directive.page_header.set_opacity(opacity);
                }
            }
            "page_header_offset" => {
                if let Some(offset) = parse_kmark_page_length_value(value) {
                    directive.page_header.set_offset(offset);
                }
            }
            "page_header_border_size" => {
                if let Some(border_size) = parse_kmark_border_size_value(value) {
                    directive.page_header.set_border_size(border_size);
                }
            }
            "page_header_border_color" => {
                if let Some(border_color) = parse_kmark_border_color_value(value) {
                    directive.page_header.set_border_color(border_color);
                }
            }
            "page_header_border_style" => {
                if let Some(border_style) = parse_kmark_border_style_value(value) {
                    directive.page_header.set_border_style(border_style);
                }
            }
            "page_header_font_size" => {
                if let Some(font_size) = parse_kmark_font_size_value(value) {
                    directive.page_header.set_font_size(font_size);
                }
            }
            "page_header_font_family" => {
                if let Some(font_family) = parse_kmark_font_family_value(value) {
                    directive.page_header.set_font_family(font_family);
                }
            }
            "page_header_font_color" => {
                if let Some(font_color) = parse_kmark_color_value(value) {
                    directive.page_header.set_font_color(font_color);
                }
            }
            "page_header_padding" => {
                if let Some(padding) = parse_kmark_padding_value(value) {
                    directive.page_header.set_padding(padding);
                }
            }
            "page_footer" => {
                if let Some(enabled) = parse_kmark_bool_value(value) {
                    directive.page_footer.set_enabled(enabled);
                }
            }
            "page_footer_left" => {
                if let Some(text) = parse_kmark_page_chrome_text_value(value) {
                    directive.page_footer.set_left(text);
                }
            }
            "page_footer_center" => {
                if let Some(text) = parse_kmark_page_chrome_text_value(value) {
                    directive.page_footer.set_center(text);
                }
            }
            "page_footer_right" => {
                if let Some(text) = parse_kmark_page_chrome_text_value(value) {
                    directive.page_footer.set_right(text);
                }
            }
            "page_footer_opacity" => {
                if let Some(opacity) = parse_kmark_opacity_value(value) {
                    directive.page_footer.set_opacity(opacity);
                }
            }
            "page_footer_offset" => {
                if let Some(offset) = parse_kmark_page_length_value(value) {
                    directive.page_footer.set_offset(offset);
                }
            }
            "page_footer_border_size" => {
                if let Some(border_size) = parse_kmark_border_size_value(value) {
                    directive.page_footer.set_border_size(border_size);
                }
            }
            "page_footer_border_color" => {
                if let Some(border_color) = parse_kmark_border_color_value(value) {
                    directive.page_footer.set_border_color(border_color);
                }
            }
            "page_footer_border_style" => {
                if let Some(border_style) = parse_kmark_border_style_value(value) {
                    directive.page_footer.set_border_style(border_style);
                }
            }
            "page_footer_font_size" => {
                if let Some(font_size) = parse_kmark_font_size_value(value) {
                    directive.page_footer.set_font_size(font_size);
                }
            }
            "page_footer_font_family" => {
                if let Some(font_family) = parse_kmark_font_family_value(value) {
                    directive.page_footer.set_font_family(font_family);
                }
            }
            "page_footer_font_color" => {
                if let Some(font_color) = parse_kmark_color_value(value) {
                    directive.page_footer.set_font_color(font_color);
                }
            }
            "page_footer_padding" => {
                if let Some(padding) = parse_kmark_padding_value(value) {
                    directive.page_footer.set_padding(padding);
                }
            }
            _ => {}
        }
    }

    directive.has_page_directive().then_some(directive)
}

fn parse_kmark_page_size_value(value: &str) -> Option<PageSizePreset> {
    match value.trim().to_ascii_lowercase().as_str() {
        "16:9" => Some(PageSizePreset::Ratio16x9),
        "4:3" => Some(PageSizePreset::Ratio4x3),
        "1:1" => Some(PageSizePreset::Ratio1x1),
        "a3" => Some(PageSizePreset::A3),
        "a4" => Some(PageSizePreset::A4),
        "a5" => Some(PageSizePreset::A5),
        "b4" => Some(PageSizePreset::B4),
        "b5" => Some(PageSizePreset::B5),
        "letter" => Some(PageSizePreset::Letter),
        "legal" => Some(PageSizePreset::Legal),
        "custom" => Some(PageSizePreset::Custom),
        _ => None,
    }
}

fn parse_kmark_page_orientation_value(value: &str) -> Option<PageOrientation> {
    match value.trim().to_ascii_lowercase().as_str() {
        "vertical" => Some(PageOrientation::Portrait),
        "horizontal" => Some(PageOrientation::Landscape),
        _ => None,
    }
}

fn parse_kmark_page_length_value(value: &str) -> Option<CssLength> {
    parse_css_physical_length_value(trim_kmark_quotes(value)).map(CssLength::new)
}

fn parse_kmark_page_number_value(
    value: &str,
) -> Option<(Option<PageNumberPosition>, Option<bool>)> {
    match trim_kmark_quotes(value) {
        "show" => Some((None, Some(true))),
        "hide" => Some((None, Some(false))),
        value => parse_kmark_page_number_position_value(value).map(|position| {
            (
                Some(position),
                Some(!matches!(position, PageNumberPosition::None)),
            )
        }),
    }
}

fn parse_kmark_page_number_position_value(value: &str) -> Option<PageNumberPosition> {
    match trim_kmark_quotes(value) {
        "none" => Some(PageNumberPosition::None),
        "top-left" => Some(PageNumberPosition::TopLeft),
        "top-center" => Some(PageNumberPosition::TopCenter),
        "top-right" => Some(PageNumberPosition::TopRight),
        "bottom-left" => Some(PageNumberPosition::BottomLeft),
        "bottom-center" => Some(PageNumberPosition::BottomCenter),
        "bottom-right" => Some(PageNumberPosition::BottomRight),
        _ => None,
    }
}

fn parse_kmark_page_number_format_value(value: &str) -> Option<String> {
    let format = trim_kmark_quotes(value);

    (!format.is_empty()).then(|| format.replace("\\\"", "\"").replace("\\'", "'"))
}

fn parse_kmark_page_chrome_text_value(value: &str) -> Option<String> {
    let text = trim_kmark_quotes(value);

    text.chars()
        .all(|character| !character.is_control())
        .then(|| text.replace("\\\"", "\"").replace("\\'", "'"))
}

fn parse_kmark_positive_u32_value(value: &str) -> Option<u32> {
    let number = trim_kmark_quotes(value).parse::<u32>().ok()?;

    (number > 0).then_some(number)
}

fn parse_kmark_bool_value(value: &str) -> Option<bool> {
    match trim_kmark_quotes(value) {
        "true" => Some(true),
        "false" => Some(false),
        _ => None,
    }
}

fn parse_kmark_page_number_style_value(value: &str) -> Option<PageNumberStyle> {
    match trim_kmark_quotes(value) {
        "decimal" => Some(PageNumberStyle::Decimal),
        "lower-roman" => Some(PageNumberStyle::LowerRoman),
        "upper-roman" => Some(PageNumberStyle::UpperRoman),
        "lower-alpha" => Some(PageNumberStyle::LowerAlpha),
        "upper-alpha" => Some(PageNumberStyle::UpperAlpha),
        _ => None,
    }
}

/// Shared with the formatting index. The argument slice always points
/// into the original comment so byte ranges survive nested comments.
fn kmark_scope_body(body: &str) -> (&str, bool, bool) {
    let config = &DEFAULT_KMARK_SCOPE_SYNTAX_CONFIG;
    let masked = if body.starts_with("//")
        || body.starts_with("/*")
        || body.starts_with(config.close_scope_token)
    {
        Cow::Owned(crate::kmark_syntax::mask_comments(body))
    } else {
        Cow::Borrowed(body)
    };
    let remainder = masked.trim();
    if remainder.starts_with(config.open_scope_token) {
        let start = body.len() - masked.trim_start().len() + config.open_scope_token.len();
        (&body[start..], true, false)
    } else {
        (body, false, remainder == config.close_scope_token)
    }
}

fn parse_kmark_comment(html: &str) -> Option<KmarkComment> {
    let (body, opens, closes) = kmark_scope_body(parse_kmark_comment_body(html)?);
    if closes {
        return Some(KmarkComment::ScopeEnd);
    }
    if opens {
        return Some(KmarkComment::ScopeStart(parse_kmark_param_bundle(
            body.trim(),
        )));
    }

    let (define_name, bundle) = parse_kmark_param_bundle_parts(body);

    if let Some(name) = define_name {
        return Some(KmarkComment::Define { name, bundle });
    }

    Some(KmarkComment::Params(bundle))
}

fn parse_kmark_directive_remainder<'a>(
    body: &'a str,
    config: &KmarkScopeSyntaxConfig,
) -> Option<&'a str> {
    let trimmed = body.trim();

    if config.allow_bare_close && trimmed == config.close_scope_token {
        return Some(trimmed);
    }

    strip_named_kmark_prefix(trimmed, config).map(str::trim)
}

fn strip_named_kmark_prefix<'a>(body: &'a str, config: &KmarkScopeSyntaxConfig) -> Option<&'a str> {
    for directive_name in config.directive_names {
        let Some(remainder) = body.strip_prefix(directive_name) else {
            continue;
        };

        if remainder
            .chars()
            .next()
            .is_some_and(is_kmark_directive_name_character)
        {
            continue;
        }

        return Some(remainder);
    }

    None
}

fn is_kmark_directive_name_character(character: char) -> bool {
    character.is_ascii_alphanumeric() || matches!(character, '_' | '-')
}

fn normalize_kmark_preset_name(value: &str) -> Option<String> {
    let trimmed = value.trim().trim_matches('"');

    (!trimmed.is_empty()
        && trimmed
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '_' | '-')))
    .then(|| trimmed.to_owned())
}

pub(crate) fn split_kmark_param_pairs(input: &str) -> Vec<(String, String)> {
    crate::kmark_syntax::pairs(input)
}

pub(crate) fn trim_kmark_quotes(value: &str) -> &str {
    let trimmed = value.trim();

    if trimmed.len() >= 2 {
        let mut chars = trimmed.chars();
        let Some(first) = chars.next() else {
            return trimmed;
        };
        let Some(last) = trimmed.chars().last() else {
            return trimmed;
        };

        if matches!(first, '"' | '\'') && first == last {
            return &trimmed[first.len_utf8()..trimmed.len() - last.len_utf8()];
        }
    }

    trimmed
}

fn parse_kmark_param_bundle(input: &str) -> KmarkParamBundle {
    parse_kmark_param_bundle_parts(input).1
}

fn parse_kmark_param_bundle_parts(input: &str) -> (Option<String>, KmarkParamBundle) {
    kmark_bundle_from_pairs(split_kmark_param_pairs(input))
}

fn kmark_bundle_from_pairs(pairs: Vec<(String, String)>) -> (Option<String>, KmarkParamBundle) {
    let mut define_name = None;
    let mut bundle = KmarkParamBundle {
        page_directive: parse_kmark_page_directive_tokens(&pairs).unwrap_or_default(),
        ..Default::default()
    };

    for (key, value) in pairs {
        let value = trim_kmark_quotes(&value);
        match crate::kmark_param_schema::canonical_name(&key) {
            "define" => {
                if let Some(preset_name) = normalize_kmark_preset_name(value) {
                    define_name = Some(preset_name);
                }
            }
            "use" => {
                if let Some(preset_name) = normalize_kmark_preset_name(value) {
                    bundle.preset_use = Some(preset_name);
                }
            }
            "dummy_text_lang" => {
                if let Some(lang) = DummyLanguage::parse(value) {
                    bundle.dummy_language = Some(lang);
                }
            }
            "dummy_text" | "dummy_image" | "dummy_movie" | "dummy_3d" => {
                if let Some(dummy) = Dummy::from_field(&key, value) {
                    bundle.dummy = Some(dummy);
                }
            }
            "toc" => {
                if let Some(enabled) = parse_kmark_bool_value(value) {
                    bundle.toc.enabled = Some(enabled);
                }
            }
            "toc_depth" => {
                if let Some(depth) = parse_kmark_toc_depth_value(value) {
                    bundle.toc.max_depth = Some(depth);
                }
            }
            "toc_min_depth" => {
                if let Some(depth) = parse_kmark_toc_depth_value(value) {
                    bundle.toc.min_depth = Some(depth);
                }
            }
            "toc_title" => {
                if let Some(title) = parse_kmark_toc_title_value(value) {
                    bundle.toc.title = Some(title);
                }
            }
            "toc_ordered" => {
                if let Some(ordered) = parse_kmark_bool_value(value) {
                    bundle.toc.ordered = Some(ordered);
                }
            }
            "toc_links" => {
                if let Some(links) = parse_kmark_bool_value(value) {
                    bundle.toc.links = Some(links);
                }
            }
            "heading_number" => {
                if let Some(enabled) = parse_kmark_bool_value(value) {
                    bundle.heading_number.enabled = Some(enabled);
                }
            }
            "heading_number_from" => {
                if let Some(from) = parse_kmark_heading_number_level_value(value) {
                    bundle.heading_number.from = Some(from);
                }
            }
            "heading_number_depth" => {
                if let Some(depth) = parse_kmark_heading_number_level_value(value) {
                    bundle.heading_number.depth = Some(depth);
                }
            }
            "heading_number_pattern" => {
                if let Some(pattern) = parse_kmark_heading_number_pattern_value(value) {
                    bundle.heading_number.pattern = Some(pattern);
                }
            }
            "w" | "width" => {
                if let Some(width) = parse_kmark_size_value(value) {
                    bundle.params.block.width = Some(width);
                }
            }
            "h" | "height" => {
                if let Some(height) = parse_kmark_size_value(value) {
                    bundle.params.block.height = Some(height);
                }
            }
            "border_size" => {
                if let Some(border_size) = parse_kmark_border_size_value(value) {
                    bundle.params.block.border_size = Some(border_size);
                }
            }
            "border_color" => {
                if let Some(border_color) = parse_kmark_border_color_value(value) {
                    bundle.params.block.border_color = Some(border_color);
                }
            }
            "border_style" => {
                if let Some(border_style) = parse_kmark_border_style_value(value) {
                    bundle.params.block.border_style = Some(border_style);
                }
            }
            "radius" => {
                if let Some(radius) = parse_kmark_radius_value(value) {
                    bundle.params.block.radius = Some(radius);
                }
            }
            "bg" | "background" | "block_background" => {
                if let Some(background) = parse_kmark_background_value(value) {
                    bundle.params.block.background = Some(background);
                }
            }
            "background_color" | "text_background" => {
                if let Some(background_color) = parse_kmark_color_value(value) {
                    bundle.params.text.background_color = Some(background_color);
                }
            }
            "opacity" => {
                if let Some(opacity) = parse_kmark_opacity_value(value) {
                    bundle.params.block.opacity = Some(opacity);
                }
            }
            "rotate" => {
                if let Some(rotate) = parse_kmark_rotate_value(value) {
                    bundle.params.block.rotate = Some(rotate);
                }
            }
            "shadow" => {
                if let Some(shadow) = parse_kmark_shadow_value(value) {
                    bundle.params.block.shadow = Some(shadow);
                }
            }
            "margin" => {
                if let Some(margin) = parse_kmark_margin_value(value) {
                    bundle.params.block.margin.shorthand = Some(margin);
                }
            }
            "padding" => {
                if let Some(padding) = parse_kmark_padding_value(value) {
                    bundle.params.block.padding.shorthand = Some(padding);
                }
            }
            key if key.starts_with("margin_") || key.starts_with("padding_") => {
                if let Some((field, index)) = crate::kmark_param_schema::spacing_side(key) {
                    let margin = field == "margin";
                    if let Some(value) = parse_css_length_value(value, margin) {
                        let block = &mut bundle.params.block;
                        let spacing = if margin {
                            &mut block.margin
                        } else {
                            &mut block.padding
                        };
                        spacing.set(index, value);
                    }
                }
            }
            "video_autoplay" => {
                if let Some(autoplay) = parse_kmark_bool_value(value) {
                    bundle.params.video.autoplay = Some(autoplay);
                }
            }
            "video_muted" => {
                if let Some(muted) = parse_kmark_bool_value(value) {
                    bundle.params.video.muted = Some(muted);
                }
            }
            "video_loop" => {
                if let Some(loop_playback) = parse_kmark_bool_value(value) {
                    bundle.params.video.loop_playback = Some(loop_playback);
                }
            }
            "video_poster" => {
                if let Some(poster) = parse_kmark_video_poster_value(value) {
                    bundle.params.video.poster = Some(poster);
                }
            }
            "video_poster_time" => {
                if let Some(poster_time_seconds) = parse_kmark_video_poster_time_value(value) {
                    bundle.params.video.poster_time_seconds = Some(poster_time_seconds);
                }
            }
            "3d_view" => {
                if let Some(view) = parse_kmark_model_view_value(value) {
                    bundle.params.model.view = Some(view);
                }
            }
            "3d_projection" => {
                if let Some(projection) = parse_kmark_model_projection_value(value) {
                    bundle.params.model.projection = Some(projection);
                }
            }
            "3d_fov" => {
                if let Some(fov) = parse_kmark_model_number_value(value, 25.0, 60.0) {
                    bundle.params.model.fov = Some(fov);
                }
            }
            "3d_camera_yaw" => {
                if let Some(camera_yaw) = parse_kmark_model_angle_value(value) {
                    bundle.params.model.camera_yaw = Some(camera_yaw);
                }
            }
            "3d_camera_pitch" => {
                if let Some(camera_pitch) = parse_kmark_model_angle_value(value) {
                    bundle.params.model.camera_pitch = Some(camera_pitch);
                }
            }
            "3d_camera_distance" => {
                if let Some(camera_distance) = parse_kmark_model_positive_number_value(value) {
                    bundle.params.model.camera_distance = Some(camera_distance);
                }
            }
            "3d_camera_position" => {
                if let Some(camera_position) = parse_kmark_model_vector_value(value) {
                    bundle.params.model.camera_position = Some(camera_position);
                }
            }
            "3d_camera_target" => {
                if let Some(camera_target) = parse_kmark_model_vector_value(value) {
                    bundle.params.model.camera_target = Some(camera_target);
                }
            }
            "3d_camera_zoom" => {
                if let Some(camera_zoom) = parse_kmark_model_positive_number_value(value) {
                    bundle.params.model.camera_zoom = Some(camera_zoom);
                }
            }
            "3d_light_preset" => {
                if let Some(light_preset) = parse_kmark_model_light_preset_value(value) {
                    bundle.params.model.light_preset = Some(light_preset);
                }
            }
            "3d_controls" => {
                if let Some(controls) = parse_kmark_bool_value(value) {
                    bundle.params.model.controls = Some(controls);
                }
            }
            "3d_rotate" => {
                if let Some(rotate) = parse_kmark_bool_value(value) {
                    bundle.params.model.rotate = Some(rotate);
                }
            }
            "3d_zoom" => {
                if let Some(zoom) = parse_kmark_bool_value(value) {
                    bundle.params.model.zoom = Some(zoom);
                }
            }
            "3d_pan" => {
                if let Some(pan) = parse_kmark_bool_value(value) {
                    bundle.params.model.pan = Some(pan);
                }
            }
            "3d_auto_rotate" => {
                if let Some(auto_rotate) = parse_kmark_bool_value(value) {
                    bundle.params.model.auto_rotate = Some(auto_rotate);
                }
            }
            "3d_auto_rotate_speed" => {
                if let Some(auto_rotate_speed) = parse_kmark_model_positive_number_value(value) {
                    bundle.params.model.auto_rotate_speed = Some(auto_rotate_speed);
                }
            }
            "3d_turn_table" => {
                if let Some(turn_table) = parse_kmark_bool_value(value) {
                    bundle.params.model.turn_table = Some(turn_table);
                }
            }
            "3d_turn_table_speed" => {
                if let Some(turn_table_speed) = parse_kmark_model_positive_number_value(value) {
                    bundle.params.model.turn_table_speed = Some(turn_table_speed);
                }
            }
            "3d_turn_table_axis" => {
                if let Some(turn_table_axis) = parse_kmark_model_turn_table_axis_value(value) {
                    bundle.params.model.turn_table_axis = Some(turn_table_axis);
                }
            }
            "3d_bg" | "3d_background" => {
                if let Some(background) = parse_kmark_model_background_value(value) {
                    bundle.params.model.background = Some(background);
                }
            }
            "3d_loading" => {
                if let Some(loading) = parse_kmark_model_loading_value(value) {
                    bundle.params.model.loading = Some(loading);
                }
            }
            "3d_poster" => {
                if let Some(poster) = parse_kmark_video_poster_value(value) {
                    bundle.params.model.poster = Some(poster);
                }
            }
            "3d_convert" => {
                if let Some(convert) = parse_kmark_model_convert_value(value) {
                    bundle.params.model.convert = Some(convert);
                }
            }
            "3d_convert_force" => {
                if let Some(convert_force) = parse_kmark_bool_value(value) {
                    bundle.params.model.convert_force = Some(convert_force);
                }
            }
            "3d_convert_scale" => {
                if let Some(convert_scale) = parse_kmark_model_positive_number_value(value)
                    .filter(|s| s.parse::<f32>().is_ok_and(|n| n.is_finite() && n > 0.0))
                {
                    bundle.params.model.convert_scale = Some(convert_scale);
                }
            }
            "3d_convert_up" => {
                if let Some(convert_up) = parse_kmark_model_convert_up_value(value) {
                    bundle.params.model.convert_up = Some(convert_up);
                }
            }
            "3d_convert_center" => {
                if let Some(convert_center) = parse_kmark_bool_value(value) {
                    bundle.params.model.convert_center = Some(convert_center);
                }
            }
            "3d_shadow" => {
                if let Some(shadow) = parse_kmark_bool_value(value) {
                    bundle.params.model.shadow = Some(shadow);
                }
            }
            "3d_grid" => {
                if let Some(grid) = parse_kmark_bool_value(value) {
                    bundle.params.model.grid = Some(grid);
                }
            }
            "3d_axes" => {
                if let Some(axes) = parse_kmark_bool_value(value) {
                    bundle.params.model.axes = Some(axes);
                }
            }
            "mermaid_font_size" => {
                if let Some(font_size) = parse_kmark_mermaid_font_size_value(value) {
                    bundle.params.mermaid.font_size = Some(font_size);
                }
            }
            "mermaid_gantt_font_size" => {
                if let Some(font_size) = parse_kmark_mermaid_font_size_value(value) {
                    bundle.params.mermaid.gantt_font_size = Some(font_size);
                }
            }
            "mermaid_gantt_section_font_size" => {
                if let Some(font_size) = parse_kmark_mermaid_font_size_value(value) {
                    bundle.params.mermaid.gantt_section_font_size = Some(font_size);
                }
            }
            "mermaid_gantt_auto_bar_size" => {
                if let Some(auto_bar_size) = parse_kmark_bool_value(value) {
                    bundle.params.mermaid.gantt_auto_bar_size = Some(auto_bar_size);
                }
            }
            "mermaid_gantt_bar_height" => {
                if let Some(bar_height) = parse_kmark_mermaid_auto_or_positive_number_value(value) {
                    bundle.params.mermaid.gantt_bar_height = Some(bar_height);
                }
            }
            "mermaid_gantt_bar_gap" => {
                if let Some(bar_gap) = parse_kmark_mermaid_auto_or_non_negative_number_value(value)
                {
                    bundle.params.mermaid.gantt_bar_gap = Some(bar_gap);
                }
            }
            "mermaid_gantt_text_line_height" => {
                if let Some(line_height) = parse_kmark_mermaid_positive_number_value(value) {
                    bundle.params.mermaid.gantt_text_line_height = Some(line_height);
                }
            }
            "mermaid_gantt_bar_padding_y" => {
                if let Some(padding_y) = parse_kmark_mermaid_non_negative_number_value(value) {
                    bundle.params.mermaid.gantt_bar_padding_y = Some(padding_y);
                }
            }
            "mermaid_gantt_min_bar_height" => {
                if let Some(min_bar_height) = parse_kmark_mermaid_positive_number_value(value) {
                    bundle.params.mermaid.gantt_min_bar_height = Some(min_bar_height);
                }
            }
            "mermaid_gantt_max_bar_height" => {
                if let Some(max_bar_height) = parse_kmark_mermaid_positive_number_value(value) {
                    bundle.params.mermaid.gantt_max_bar_height = Some(max_bar_height);
                }
            }
            "mermaid_theme" => {
                if let Some(theme) = parse_kmark_mermaid_theme_value(value) {
                    bundle.params.mermaid.theme = Some(theme);
                }
            }
            "mermaid_background" => {
                if let Some(background) = parse_kmark_mermaid_background_value(value) {
                    bundle.params.mermaid.background = Some(background);
                }
            }
            "mermaid_init_merge" => {
                if let Some(init_merge) = parse_kmark_mermaid_init_merge_value(value) {
                    bundle.params.mermaid.init_merge = Some(init_merge);
                }
            }
            "color" => {
                if let Some(color) = parse_kmark_color_value(value) {
                    bundle.params.text.color = Some(color);
                }
            }
            "font_size" => {
                if let Some(font_size) = parse_kmark_font_size_value(value) {
                    bundle.params.text.font_size = Some(font_size);
                }
            }
            "font_weight" => {
                if let Some(font_weight) = parse_kmark_font_weight_value(value) {
                    bundle.params.text.font_weight = Some(font_weight);
                }
            }
            "font_family" => {
                if let Some(font_family) = parse_kmark_font_family_value(value) {
                    bundle.params.text.font_family = Some(font_family);
                }
            }
            "font_style" => {
                if let Some(font_style) = parse_kmark_font_style_value(value) {
                    bundle.params.text.font_style = Some(font_style);
                }
            }
            "underline" => {
                if let Some(underline) = parse_kmark_bool_value(value) {
                    bundle.params.text.underline = Some(underline);
                }
            }
            "strike" => {
                if let Some(strike) = parse_kmark_bool_value(value) {
                    bundle.params.text.strike = Some(strike);
                }
            }
            "ruby" => {
                if let Some(ruby) = parse_kmark_ruby_value(value) {
                    bundle.params.text.ruby = Some(ruby);
                }
            }
            "letter_spacing" => {
                if let Some(letter_spacing) = parse_kmark_letter_spacing_value(value) {
                    bundle.params.text.letter_spacing = Some(letter_spacing);
                }
            }
            "line_height" => {
                if let Some(line_height) = parse_kmark_line_height_value(value) {
                    bundle.params.text.line_height = Some(line_height);
                }
            }
            "table_cell_padding" => {
                if let Some((cell_padding_y, cell_padding_x)) =
                    parse_kmark_table_cell_padding_value(value)
                {
                    bundle.params.table.cell_padding_y = Some(cell_padding_y);
                    bundle.params.table.cell_padding_x = Some(cell_padding_x);
                }
            }
            "table_cell_padding_x" => {
                if let Some(cell_padding_x) = parse_kmark_table_cell_padding_axis_value(value) {
                    bundle.params.table.cell_padding_x = Some(cell_padding_x);
                }
            }
            "table_cell_padding_y" => {
                if let Some(cell_padding_y) = parse_kmark_table_cell_padding_axis_value(value) {
                    bundle.params.table.cell_padding_y = Some(cell_padding_y);
                }
            }
            "table_fit" => {
                if let Some(fit) = parse_kmark_table_fit_value(value) {
                    bundle.params.table.fit = Some(fit);
                }
            }
            "table_layout" => {
                if let Some(layout) = parse_kmark_table_layout_value(value) {
                    bundle.params.table.layout = Some(layout);
                }
            }
            "ratio" => {
                if let Some(ratio) = Ratio::parse(value) {
                    bundle.params.ratio = Some(ratio);
                }
            }
            "layout" => {
                if let Some(layout) = parse_kmark_layout_value(value) {
                    bundle.params.layout.layout = Some(layout);
                }
            }
            "layout_align" => {
                if let Some(align) = parse_kmark_align_value(value) {
                    bundle.params.block.placement.align = Some(align);
                }
            }
            "layout_valign" => {
                if let Some(valign) = parse_kmark_vertical_align_value(value) {
                    bundle.params.block.placement.valign = Some(valign);
                }
            }
            "align" => {
                if let Some(align) = parse_kmark_align_value(value) {
                    bundle.params.layout.align = Some(align);
                }
            }
            "valign" => {
                if let Some(valign) = parse_kmark_valign_value(value) {
                    bundle.params.layout.valign = Some(valign);
                }
            }
            "page_valign" => {
                if let Some(valign) = parse_kmark_vertical_align_value(value) {
                    bundle.params.page.valign = Some(valign);
                }
            }
            "gap" => {
                if let Some(gap) = parse_kmark_gap_value(value) {
                    bundle.params.layout.gap = Some(gap);
                }
            }
            "wrap" => {
                if let Some(wrap) = parse_kmark_wrap_value(value) {
                    bundle.params.layout.wrap = Some(wrap);
                }
            }
            _ => {}
        }
    }

    (define_name, bundle)
}

fn parse_kmark_layout_value(value: &str) -> Option<KmarkLayout> {
    match value.trim() {
        "row" => Some(KmarkLayout::Row),
        "column" | "col" => Some(KmarkLayout::Column),
        _ => None,
    }
}

fn parse_kmark_align_value(value: &str) -> Option<KmarkAlign> {
    match value.trim() {
        "left" => Some(KmarkAlign::Left),
        "center" => Some(KmarkAlign::Center),
        "right" => Some(KmarkAlign::Right),
        _ => None,
    }
}

fn parse_kmark_valign_value(value: &str) -> Option<KmarkValign> {
    match value.trim() {
        "top" => Some(KmarkValign::Top),
        "center" => Some(KmarkValign::Center),
        "bottom" => Some(KmarkValign::Bottom),
        "stretch" => Some(KmarkValign::Stretch),
        _ => None,
    }
}

fn parse_kmark_vertical_align_value(value: &str) -> Option<KmarkVerticalAlign> {
    match value.trim() {
        "top" => Some(KmarkVerticalAlign::Top),
        "center" => Some(KmarkVerticalAlign::Center),
        "bottom" => Some(KmarkVerticalAlign::Bottom),
        _ => None,
    }
}

fn parse_kmark_gap_value(value: &str) -> Option<String> {
    parse_css_length_value(value, false)
}

fn parse_kmark_wrap_value(value: &str) -> Option<bool> {
    match value.trim() {
        "true" => Some(true),
        "false" => Some(false),
        _ => None,
    }
}

fn parse_kmark_toc_depth_value(value: &str) -> Option<u8> {
    let depth = trim_kmark_quotes(value).trim().parse::<u8>().ok()?;

    (1..=6).contains(&depth).then_some(depth)
}

fn parse_kmark_heading_number_level_value(value: &str) -> Option<u8> {
    let level = trim_kmark_quotes(value).trim().parse::<u8>().ok()?;

    (1..=HEADING_NUMBER_MAX_LEVEL)
        .contains(&level)
        .then_some(level)
}

fn parse_kmark_heading_number_pattern_value(value: &str) -> Option<KmarkHeadingNumberPattern> {
    match trim_kmark_quotes(value).trim() {
        "dot" => Some(KmarkHeadingNumberPattern::Dot),
        "dot_trailing" => Some(KmarkHeadingNumberPattern::DotTrailing),
        "hyphen" => Some(KmarkHeadingNumberPattern::Hyphen),
        "chapter" => Some(KmarkHeadingNumberPattern::Chapter),
        _ => None,
    }
}

fn parse_kmark_toc_title_value(value: &str) -> Option<String> {
    let title = trim_kmark_quotes(value);

    title
        .chars()
        .all(|character| !character.is_control())
        .then(|| title.replace("\\\"", "\"").replace("\\'", "'"))
}

fn parse_kmark_size_value(value: &str) -> Option<KmarkSizeValue> {
    match trim_kmark_quotes(value).trim() {
        "fit" => Some(KmarkSizeValue::Fit),
        "page_fit" => Some(KmarkSizeValue::PageFit),
        "page_fit_contain" => Some(KmarkSizeValue::PageFitContain),
        value => parse_css_length_value(value, true).map(KmarkSizeValue::Length),
    }
}

fn parse_kmark_border_size_value(value: &str) -> Option<String> {
    parse_css_length_value(value, false)
}

fn parse_kmark_radius_value(value: &str) -> Option<String> {
    parse_css_length_value(value, false)
}

fn parse_kmark_background_value(value: &str) -> Option<String> {
    parse_kmark_color_value(value)
}

fn parse_kmark_opacity_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let opacity = trimmed.parse::<f64>().ok()?;

    (0.0..=1.0).contains(&opacity).then(|| trimmed.to_owned())
}

fn parse_kmark_rotate_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if trimmed.parse::<f64>().is_ok_and(f64::is_finite) {
        return Some(format!("rotate({trimmed}deg)"));
    }

    for unit in ["deg", "rad", "turn"] {
        if let Some(number) = trimmed.strip_suffix(unit) {
            return number
                .parse::<f64>()
                .is_ok_and(f64::is_finite)
                .then(|| format!("rotate({trimmed})"));
        }
    }

    None
}

fn parse_kmark_shadow_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    match trimmed {
        "true" | "md" => return Some("0 2px 8px #0003".to_owned()),
        "sm" => return Some("0 1px 3px #0002".to_owned()),
        "lg" => return Some("0 4px 16px #0004".to_owned()),
        "false" | "none" => return Some("none".to_owned()),
        _ => {}
    }

    parse_css_box_shadow_value(trimmed)
}

fn parse_kmark_margin_value(value: &str) -> Option<String> {
    parse_css_box_spacing_value(value, true)
}

fn parse_kmark_padding_value(value: &str) -> Option<String> {
    parse_css_box_spacing_value(value, false)
}

fn parse_kmark_video_poster_value(value: &str) -> Option<String> {
    let poster = trim_kmark_quotes(value).trim();

    (!poster.is_empty() && !is_unsafe_image_url(poster)).then(|| poster.to_owned())
}

fn parse_kmark_video_poster_time_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let normalized = trimmed
        .strip_suffix('s')
        .or_else(|| trimmed.strip_suffix('S'))
        .unwrap_or(trimmed)
        .trim();

    if normalized.is_empty() {
        return None;
    }

    let seconds = if normalized.contains(':') {
        parse_colon_video_time_seconds(normalized)?
    } else {
        normalized.parse::<f64>().ok()?
    };

    (seconds.is_finite() && seconds >= 0.0).then(|| seconds.to_string())
}

fn parse_kmark_model_view_value(value: &str) -> Option<String> {
    match trim_kmark_quotes(value).trim() {
        "front" | "back" | "left" | "right" | "top" | "bottom" | "iso" => {
            Some(trim_kmark_quotes(value).trim().to_owned())
        }
        _ => None,
    }
}

fn parse_kmark_model_projection_value(value: &str) -> Option<String> {
    match trim_kmark_quotes(value).trim() {
        "perspective" | "orthographic" => Some(trim_kmark_quotes(value).trim().to_owned()),
        _ => None,
    }
}

fn parse_kmark_model_light_preset_value(value: &str) -> Option<String> {
    match trim_kmark_quotes(value).trim() {
        "default" | "studio" | "flat" | "product" | "none" => {
            Some(trim_kmark_quotes(value).trim().to_owned())
        }
        _ => None,
    }
}

fn parse_kmark_model_loading_value(value: &str) -> Option<String> {
    match trim_kmark_quotes(value).trim() {
        "lazy" | "eager" => Some(trim_kmark_quotes(value).trim().to_owned()),
        _ => None,
    }
}

fn parse_kmark_model_convert_value(value: &str) -> Option<String> {
    match trim_kmark_quotes(value).trim() {
        "auto" | "never" | "force" => Some(trim_kmark_quotes(value).trim().to_owned()),
        _ => None,
    }
}

fn parse_kmark_model_convert_up_value(value: &str) -> Option<String> {
    match trim_kmark_quotes(value).trim() {
        "auto" | "x" | "y" | "z" | "-x" | "-y" | "-z" => {
            Some(trim_kmark_quotes(value).trim().to_owned())
        }
        _ => None,
    }
}

fn parse_kmark_model_turn_table_axis_value(value: &str) -> Option<String> {
    match trim_kmark_quotes(value).trim() {
        "x" | "y" | "z" | "-x" | "-y" | "-z" => Some(trim_kmark_quotes(value).trim().to_owned()),
        _ => None,
    }
}

fn parse_kmark_model_background_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if trimmed == "transparent" {
        return Some(trimmed.to_owned());
    }

    parse_kmark_color_value(value)
}

fn parse_kmark_model_angle_value(value: &str) -> Option<String> {
    parse_kmark_model_finite_number_value(value)
}

fn parse_kmark_model_positive_number_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let number = trimmed.parse::<f64>().ok()?;

    (number.is_finite() && number > 0.0).then(|| trimmed.to_owned())
}

fn parse_kmark_model_number_value(value: &str, minimum: f64, maximum: f64) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let number = trimmed.parse::<f64>().ok()?;

    (number.is_finite() && (minimum..=maximum).contains(&number)).then(|| trimmed.to_owned())
}

fn parse_kmark_model_finite_number_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let number = trimmed.parse::<f64>().ok()?;

    number.is_finite().then(|| trimmed.to_owned())
}

fn parse_kmark_model_vector_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let parts = trimmed.split(',').collect::<Vec<_>>();

    if parts.len() != 3 {
        return None;
    }

    let mut values = Vec::with_capacity(3);
    for part in parts {
        let value = part.trim();
        let number = value.parse::<f64>().ok()?;
        if !number.is_finite() {
            return None;
        }
        values.push(value.to_owned());
    }

    Some(values.join(","))
}

fn parse_colon_video_time_seconds(value: &str) -> Option<f64> {
    let parts = value.split(':').collect::<Vec<_>>();

    match parts.as_slice() {
        [minutes, seconds] => {
            let minutes = parse_non_negative_integer_time_part(minutes)?;
            let seconds = parse_non_negative_float_time_part(seconds)?;
            Some(minutes as f64 * 60.0 + seconds)
        }
        [hours, minutes, seconds] => {
            let hours = parse_non_negative_integer_time_part(hours)?;
            let minutes = parse_non_negative_integer_time_part(minutes)?;
            let seconds = parse_non_negative_float_time_part(seconds)?;
            Some(hours as f64 * 3600.0 + minutes as f64 * 60.0 + seconds)
        }
        _ => None,
    }
}

fn parse_non_negative_integer_time_part(value: &str) -> Option<u64> {
    let trimmed = value.trim();

    (!trimmed.is_empty() && trimmed.chars().all(|character| character.is_ascii_digit()))
        .then(|| trimmed.parse::<u64>().ok())
        .flatten()
}

fn parse_non_negative_float_time_part(value: &str) -> Option<f64> {
    let seconds = value.trim().parse::<f64>().ok()?;

    (seconds.is_finite() && seconds >= 0.0).then_some(seconds)
}

fn parse_kmark_font_size_value(value: &str) -> Option<String> {
    parse_css_length_value(value, false)
}

fn parse_kmark_mermaid_font_size_value(value: &str) -> Option<String> {
    parse_css_length_value(value, false)
}

fn parse_kmark_mermaid_positive_number_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let number = trimmed.parse::<f64>().ok()?;

    (number.is_finite() && number > 0.0).then(|| trimmed.to_owned())
}

fn parse_kmark_mermaid_non_negative_number_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let number = trimmed.parse::<f64>().ok()?;

    (number.is_finite() && number >= 0.0).then(|| trimmed.to_owned())
}

fn parse_kmark_mermaid_auto_or_positive_number_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if trimmed == "auto" {
        return Some(trimmed.to_owned());
    }

    parse_kmark_mermaid_positive_number_value(trimmed)
}

fn parse_kmark_mermaid_auto_or_non_negative_number_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if trimmed == "auto" {
        return Some(trimmed.to_owned());
    }

    parse_kmark_mermaid_non_negative_number_value(trimmed)
}

fn parse_kmark_mermaid_theme_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    (!trimmed.is_empty()
        && trimmed.len() <= 64
        && trimmed
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '_' | '-')))
    .then(|| trimmed.to_owned())
}

fn parse_kmark_mermaid_background_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if matches!(trimmed, "paper" | "transparent" | "none") {
        return Some(trimmed.to_owned());
    }

    parse_kmark_color_value(trimmed)
}

fn parse_kmark_mermaid_init_merge_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    matches!(trimmed, "merge" | "replace" | "user-first" | "kmark-first")
        .then(|| trimmed.to_owned())
}

fn parse_kmark_font_weight_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if matches!(trimmed, "normal" | "bold" | "bolder" | "lighter") {
        return Some(trimmed.to_owned());
    }

    let weight = trimmed.parse::<u16>().ok()?;

    (matches!(weight, 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900))
        .then(|| trimmed.to_owned())
}

fn parse_kmark_font_family_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    (!trimmed.is_empty()
        && trimmed.chars().all(|character| {
            !character.is_control() && !matches!(character, '\\' | ';' | '{' | '}' | '<' | '>')
        }))
    .then(|| trimmed.to_owned())
}

fn parse_kmark_font_style_value(value: &str) -> Option<String> {
    matches!(
        trim_kmark_quotes(value).trim(),
        "normal" | "italic" | "oblique"
    )
    .then(|| trim_kmark_quotes(value).trim().to_owned())
}

fn parse_kmark_ruby_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    (!trimmed.is_empty()
        && trimmed
            .chars()
            .all(|character| !character.is_control() && !matches!(character, '<' | '>' | '`')))
    .then(|| trimmed.to_owned())
}

fn parse_kmark_letter_spacing_value(value: &str) -> Option<String> {
    parse_css_length_value(value, false)
}

fn parse_kmark_line_height_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if trimmed == "normal" {
        return Some(trimmed.to_owned());
    }

    if let Ok(number) = trimmed.parse::<f64>() {
        return (number.is_finite() && number >= 0.0).then(|| trimmed.to_owned());
    }

    parse_css_length_value(trimmed, false)
}

fn parse_kmark_table_cell_padding_value(value: &str) -> Option<(String, String)> {
    let trimmed = trim_kmark_quotes(value).trim();
    let parts = trimmed.split_whitespace().collect::<Vec<_>>();

    match parts.as_slice() {
        [padding] => {
            let padding = parse_kmark_table_cell_padding_axis_value(padding)?;
            Some((padding.clone(), padding))
        }
        [padding_y, padding_x] => Some((
            parse_kmark_table_cell_padding_axis_value(padding_y)?,
            parse_kmark_table_cell_padding_axis_value(padding_x)?,
        )),
        _ => None,
    }
}

fn parse_kmark_table_cell_padding_axis_value(value: &str) -> Option<String> {
    parse_css_length_value(value, false)
}

fn parse_kmark_table_fit_value(value: &str) -> Option<KmarkTableFit> {
    match trim_kmark_quotes(value).trim() {
        "auto" => Some(KmarkTableFit::Auto),
        "off" => Some(KmarkTableFit::Off),
        "shrink" => Some(KmarkTableFit::Shrink),
        _ => None,
    }
}

fn parse_kmark_table_layout_value(value: &str) -> Option<KmarkTableLayout> {
    match trim_kmark_quotes(value).trim() {
        "auto" => Some(KmarkTableLayout::Auto),
        "fixed" => Some(KmarkTableLayout::Fixed),
        _ => None,
    }
}

fn parse_css_length_value(value: &str, allow_auto: bool) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if trimmed.is_empty() {
        return None;
    }
    if allow_auto && trimmed.eq_ignore_ascii_case("auto") {
        return Some("auto".to_owned());
    }

    if trimmed.chars().all(|character| character.is_ascii_digit()) {
        return Some(format!("{trimmed}px"));
    }

    let numeric_end = trimmed
        .find(|character: char| !character.is_ascii_digit() && character != '.')
        .unwrap_or(trimmed.len());

    if numeric_end == 0 || numeric_end == trimmed.len() {
        return None;
    }

    let number = &trimmed[..numeric_end];
    let unit = &trimmed[numeric_end..];

    if number.parse::<f64>().is_err() {
        return None;
    }

    matches!(
        unit,
        "px" | "%"
            | "em"
            | "rem"
            | "vw"
            | "vh"
            | "vmin"
            | "vmax"
            | "mm"
            | "cm"
            | "in"
            | "pt"
            | "pc"
    )
    .then(|| trimmed.to_owned())
}

fn parse_css_signed_length_value(value: &str, allow_unitless_zero: bool) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();

    if allow_unitless_zero && trimmed == "0" {
        return Some("0".to_owned());
    }

    let numeric_end = trimmed
        .find(|character: char| !character.is_ascii_digit() && character != '.' && character != '-')
        .unwrap_or(trimmed.len());

    if numeric_end == 0 || numeric_end == trimmed.len() {
        return None;
    }

    let number = &trimmed[..numeric_end];
    let unit = &trimmed[numeric_end..];

    if number.parse::<f64>().is_err() {
        return None;
    }

    matches!(unit, "px" | "em" | "rem" | "mm" | "cm" | "in" | "pt" | "pc")
        .then(|| trimmed.to_owned())
}

fn parse_css_box_spacing_value(value: &str, allow_auto: bool) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let parts = trimmed.split_whitespace().collect::<Vec<_>>();

    if parts.is_empty() || parts.len() > 4 {
        return None;
    }

    let parsed = parts
        .iter()
        .map(|part| parse_css_length_value(part, allow_auto))
        .collect::<Option<Vec<_>>>()?;

    Some(parsed.join(" "))
}

fn parse_css_box_shadow_value(value: &str) -> Option<String> {
    let parts = value.split_whitespace().collect::<Vec<_>>();

    if parts.len() < 2 || parts.len() > 6 {
        return None;
    }

    let mut parsed = Vec::new();
    let mut length_count = 0usize;
    let mut color_count = 0usize;

    for part in parts {
        if part == "inset" && parsed.is_empty() {
            parsed.push(part.to_owned());
            continue;
        }

        if let Some(length) = parse_css_signed_length_value(part, true) {
            length_count += 1;
            parsed.push(length);
            continue;
        }

        if let Some(color) = parse_kmark_color_value(part) {
            color_count += 1;
            if color_count > 1 {
                return None;
            }
            parsed.push(color);
            continue;
        }

        return None;
    }

    (length_count >= 2).then(|| parsed.join(" "))
}

fn parse_css_physical_length_value(value: &str) -> Option<String> {
    let trimmed = value.trim();
    let numeric_end = trimmed
        .find(|character: char| !character.is_ascii_digit() && character != '.')
        .unwrap_or(trimmed.len());

    if numeric_end == 0 || numeric_end == trimmed.len() {
        return None;
    }

    let number = &trimmed[..numeric_end];
    let unit = &trimmed[numeric_end..];
    let numeric_value = number.parse::<f64>().ok()?;

    if !numeric_value.is_finite() || numeric_value < 0.0 {
        return None;
    }

    matches!(unit, "px" | "mm" | "cm" | "in" | "pt" | "pc").then(|| trimmed.to_owned())
}

fn parse_kmark_border_color_value(value: &str) -> Option<String> {
    parse_kmark_color_value(value)
}

fn parse_kmark_color_value(value: &str) -> Option<String> {
    let trimmed = trim_kmark_quotes(value).trim();
    let lowercase = trimmed.to_ascii_lowercase();

    if trimmed.is_empty() || lowercase.contains("javascript") || lowercase.contains("script") {
        return None;
    }

    if let Some(hex) = trimmed.strip_prefix('#') {
        return (matches!(hex.len(), 3 | 4 | 6 | 8)
            && hex.chars().all(|character| character.is_ascii_hexdigit()))
        .then(|| trimmed.to_owned());
    }

    if kmark_values::valid_color_function(trimmed) {
        return Some(trimmed.to_owned());
    }

    if let Some(custom_property_color) = parse_safe_css_color_custom_property(trimmed) {
        return Some(custom_property_color);
    }

    crate::kmark_param_schema::CSS_COLOR_NAMES
        .binary_search(&lowercase.as_str())
        .is_ok()
        .then_some(lowercase)
}

fn parse_safe_css_color_custom_property(value: &str) -> Option<String> {
    let token = value.strip_prefix("var(")?.strip_suffix(')')?.trim();

    (token.starts_with("--")
        && token.len() > 2
        && token
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_')))
    .then(|| value.to_owned())
}

fn parse_kmark_border_style_value(value: &str) -> Option<String> {
    matches!(
        value.trim(),
        "solid" | "dashed" | "dotted" | "double" | "none"
    )
    .then(|| value.trim().to_owned())
}

fn contains_blank_line(text: &str) -> bool {
    let mut saw_line_break = false;
    let mut chars = text.chars().peekable();

    while let Some(character) = chars.next() {
        match character {
            '\r' => {
                if matches!(chars.peek(), Some(&'\n')) {
                    chars.next();
                }
                if saw_line_break {
                    return true;
                }
                saw_line_break = true;
            }
            '\n' => {
                if saw_line_break {
                    return true;
                }
                saw_line_break = true;
            }
            ' ' | '\t' => {}
            _ => saw_line_break = false,
        }
    }

    false
}

fn contains_pending_kmark_break_gap(text: &str) -> bool {
    contains_blank_line(text) || text.contains('\n') || text.contains('\r')
}

fn is_local_attachment(url: &str) -> bool {
    let path = url.trim();
    !path.is_empty()
        && !path.starts_with(['#', '?'])
        && !path.starts_with("//")
        && (is_windows_absolute_path(path)
            || matches!(url_scheme(path).as_deref(), None | Some("file")))
}

fn is_safe_url(url: &str) -> bool {
    let normalized = url.trim().to_ascii_lowercase();

    normalized.starts_with("https://")
        || normalized.starts_with("http://")
        || normalized.starts_with('#')
}

fn push_model_data_attrs(
    html: &mut String,
    model: &KmarkModelParams,
    markdown_file_path: Option<&str>,
) {
    push_optional_model_data_attr(html, "view", model.view.as_deref());
    push_optional_model_data_attr(html, "projection", model.projection.as_deref());
    push_optional_model_data_attr(html, "fov", model.fov.as_deref());
    push_optional_model_data_attr(html, "camera-yaw", model.camera_yaw.as_deref());
    push_optional_model_data_attr(html, "camera-pitch", model.camera_pitch.as_deref());
    push_optional_model_data_attr(html, "camera-distance", model.camera_distance.as_deref());
    push_optional_model_data_attr(html, "camera-position", model.camera_position.as_deref());
    push_optional_model_data_attr(html, "camera-target", model.camera_target.as_deref());
    push_optional_model_data_attr(html, "camera-zoom", model.camera_zoom.as_deref());
    push_optional_model_data_attr(html, "light-preset", model.light_preset.as_deref());
    push_optional_bool_model_data_attr(html, "controls", model.controls);
    push_optional_bool_model_data_attr(html, "rotate", model.rotate);
    push_optional_bool_model_data_attr(html, "zoom", model.zoom);
    push_optional_bool_model_data_attr(html, "pan", model.pan);
    push_optional_bool_model_data_attr(html, "auto-rotate", model.auto_rotate);
    push_optional_model_data_attr(
        html,
        "auto-rotate-speed",
        model.auto_rotate_speed.as_deref(),
    );
    push_optional_bool_model_data_attr(html, "turn-table", model.turn_table);
    push_optional_model_data_attr(html, "turn-table-speed", model.turn_table_speed.as_deref());
    push_optional_model_data_attr(html, "turn-table-axis", model.turn_table_axis.as_deref());
    push_optional_model_data_attr(html, "bg", model.background.as_deref());
    push_optional_model_data_attr(html, "loading", model.loading.as_deref());
    push_optional_model_data_attr(html, "convert", model.convert.as_deref());
    push_optional_bool_model_data_attr(html, "convert-force", model.convert_force);
    push_optional_model_data_attr(html, "convert-scale", model.convert_scale.as_deref());
    push_optional_model_data_attr(html, "convert-up", model.convert_up.as_deref());
    push_optional_bool_model_data_attr(html, "convert-center", model.convert_center);
    push_optional_bool_model_data_attr(html, "shadow", model.shadow);
    push_optional_bool_model_data_attr(html, "grid", model.grid);
    push_optional_bool_model_data_attr(html, "axes", model.axes);

    if let Some(poster) = model
        .poster
        .as_deref()
        .and_then(|poster| resolve_image_destination_url(poster, markdown_file_path))
    {
        push_optional_model_data_attr(html, "poster", Some(&poster));
    }
}

fn push_model_error_span(html: &mut String, class_name: &str, text: &str) {
    html.push_str("<span class=\"");
    html.push_str(class_name);
    html.push_str("\">");
    html.push_str(&escape_html(text));
    html.push_str("</span>");
}

fn push_optional_model_data_attr(html: &mut String, key: &str, value: Option<&str>) {
    let Some(value) = value else {
        return;
    };

    html.push_str(" data-kmark-model-");
    html.push_str(key);
    html.push_str("=\"");
    html.push_str(&escape_html(value));
    html.push('"');
}

fn push_optional_bool_model_data_attr(html: &mut String, key: &str, value: Option<bool>) {
    if let Some(value) = value {
        push_optional_model_data_attr(html, key, Some(if value { "true" } else { "false" }));
    }
}

fn is_video_destination_url(url: &str) -> bool {
    let normalized = url.trim();
    let (path, _) = split_resource_path_and_suffix(normalized);
    let Some((_, extension)) = path.rsplit_once('.') else {
        return false;
    };

    matches!(
        extension.to_ascii_lowercase().as_str(),
        "mp4" | "webm" | "ogg" | "mov" | "m4v"
    )
}

fn is_model_destination_url(url: &str) -> bool {
    model_destination_extension(url).is_some()
}

fn is_glb_model_destination_url(url: &str) -> bool {
    model_destination_extension(url) == Some("glb")
}

fn model_destination_extension(url: &str) -> Option<&'static str> {
    let normalized = url.trim();
    let (path, _) = split_resource_path_and_suffix(normalized);
    let (_, extension) = path.rsplit_once('.')?;

    match extension.to_ascii_lowercase().as_str() {
        "glb" => Some("glb"),
        "gltf" => Some("gltf"),
        "obj" => Some("obj"),
        "stl" => Some("stl"),
        "fbx" => Some("fbx"),
        _ => None,
    }
}

fn resolve_model_display_destination_url(
    destination_url: &str,
    markdown_file_path: Option<&str>,
) -> Option<String> {
    if is_glb_model_destination_url(destination_url) {
        return resolve_image_destination_url(destination_url, markdown_file_path);
    }

    let converted_url = converted_model_destination_url(destination_url)?;
    resolve_image_destination_url(&converted_url, markdown_file_path)
}

fn converted_model_destination_url(destination_url: &str) -> Option<String> {
    let normalized = destination_url.trim();

    if normalized.is_empty()
        || is_remote_url(normalized)
        || is_data_url(normalized)
        || is_file_url(normalized)
    {
        return None;
    }

    let (resource_path, resource_suffix) = split_resource_path_and_suffix(normalized);
    let extension_start = resource_path.rfind('.')?;
    let stem = &resource_path[..extension_start];

    (!stem.is_empty()).then(|| format!("{stem}_converted.glb{resource_suffix}"))
}

fn resolve_image_destination_url(
    destination_url: &str,
    markdown_file_path: Option<&str>,
) -> Option<String> {
    let normalized_url = destination_url.trim();

    if normalized_url.is_empty() || is_unsafe_image_url(normalized_url) {
        return None;
    }

    if is_data_url(normalized_url) || is_file_url(normalized_url) || is_remote_url(normalized_url) {
        return Some(normalized_url.to_owned());
    }

    let (resource_path, resource_suffix) = split_resource_path_and_suffix(normalized_url);

    if resource_path.is_empty() {
        return None;
    }

    if is_windows_absolute_path(resource_path) || Path::new(resource_path).is_absolute() {
        return Some(format!(
            "{}{}",
            file_path_to_url(&resolve_existing_path_string(resource_path)),
            resource_suffix,
        ));
    }

    if let Some(markdown_file_path) = markdown_file_path {
        let resolved_path =
            resolve_relative_path_from_markdown_file(markdown_file_path, resource_path);
        return Some(format!(
            "{}{}",
            file_path_to_url(&resolved_path),
            resource_suffix
        ));
    }

    Some(normalized_url.to_owned())
}

fn split_resource_path_and_suffix(resource: &str) -> (&str, &str) {
    let suffix_start = resource.find(['?', '#']).unwrap_or(resource.len());

    (&resource[..suffix_start], &resource[suffix_start..])
}

fn resolve_relative_path_from_markdown_file(
    markdown_file_path: &str,
    relative_path: &str,
) -> String {
    let base_directory = parent_path_string(markdown_file_path);
    resolve_existing_path_string(&join_path_strings(&base_directory, relative_path))
}

fn resolve_existing_path_string(path: &str) -> String {
    std::fs::canonicalize(path)
        .map(|resolved_path| normalize_path_string(&resolved_path.to_string_lossy()))
        .unwrap_or_else(|_| normalize_path_string(path))
}

fn join_path_strings(base_directory: &str, relative_path: &str) -> String {
    let normalized_base_directory = normalize_path_string(base_directory);

    if normalized_base_directory == "." {
        return normalize_path_string(relative_path);
    }

    normalize_path_string(&format!(
        "{}/{}",
        normalized_base_directory.trim_end_matches('/'),
        relative_path,
    ))
}

fn parent_path_string(path: &str) -> String {
    let normalized_path = normalize_path_string(path);

    if normalized_path == "." || normalized_path == "/" {
        return normalized_path;
    }

    if is_windows_drive_root(&normalized_path) || is_windows_unc_root(&normalized_path) {
        return normalized_path;
    }

    let trimmed_path = normalized_path.trim_end_matches('/');
    let Some(last_separator_index) = trimmed_path.rfind('/') else {
        return ".".to_owned();
    };

    if last_separator_index == 0 {
        return "/".to_owned();
    }

    trimmed_path[..last_separator_index].to_owned()
}

fn normalize_path_string(path: &str) -> String {
    let slash_path = strip_windows_verbatim_prefix(path);
    let (root, remainder) = split_path_root(&slash_path);
    let mut normalized_segments = Vec::new();

    for segment in remainder.split('/') {
        if segment.is_empty() || segment == "." {
            continue;
        }

        if segment == ".." {
            if normalized_segments.last().is_some_and(|last| *last != "..") {
                normalized_segments.pop();
            } else if root.is_empty() {
                normalized_segments.push("..");
            }
            continue;
        }

        normalized_segments.push(segment);
    }

    let normalized_remainder = normalized_segments.join("/");

    if root.is_empty() {
        return if normalized_remainder.is_empty() {
            ".".to_owned()
        } else {
            normalized_remainder
        };
    }

    if normalized_remainder.is_empty() {
        return root;
    }

    if root.ends_with('/') {
        format!("{root}{normalized_remainder}")
    } else {
        format!("{root}/{normalized_remainder}")
    }
}

fn strip_windows_verbatim_prefix(path: &str) -> String {
    let slash_path = path.replace('\\', "/");

    if let Some(path_without_prefix) = slash_path.strip_prefix("//?/UNC/") {
        return format!("//{path_without_prefix}");
    }

    if let Some(path_without_prefix) = slash_path.strip_prefix("//?/") {
        return path_without_prefix.to_owned();
    }

    slash_path
}

fn split_path_root(path: &str) -> (String, String) {
    if let Some((root, remainder)) = split_windows_unc_root(path) {
        return (root, remainder);
    }

    if is_windows_absolute_path(path) {
        return (path[..3].to_owned(), path[3..].to_owned());
    }

    if let Some(remainder) = path.strip_prefix('/') {
        return ("/".to_owned(), remainder.to_owned());
    }

    (String::new(), path.to_owned())
}

fn split_windows_unc_root(path: &str) -> Option<(String, String)> {
    let unc_path = path.strip_prefix("//")?;
    let mut segments = unc_path.split('/');
    let server = segments.next()?;
    let share = segments.next()?;

    if server.is_empty() || share.is_empty() {
        return None;
    }

    Some((
        format!("//{server}/{share}"),
        segments.collect::<Vec<_>>().join("/"),
    ))
}

fn is_windows_drive_root(path: &str) -> bool {
    let bytes = path.as_bytes();

    bytes.len() == 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && bytes[2] == b'/'
}

fn is_windows_unc_root(path: &str) -> bool {
    matches!(
        split_windows_unc_root(path),
        Some((root, remainder)) if root == path && remainder.is_empty()
    )
}

fn file_path_to_url(path: &str) -> String {
    let normalized_path = path.replace('\\', "/");
    let encoded_path = percent_encode_url_path(&normalized_path);

    if normalized_path.starts_with("//") {
        return format!("file:{encoded_path}");
    }

    if is_windows_absolute_path(&normalized_path) {
        return format!("file:///{encoded_path}");
    }

    format!("file://{encoded_path}")
}

fn percent_encode_url_path(path: &str) -> String {
    let mut encoded = String::with_capacity(path.len());

    for byte in path.bytes() {
        let character = byte as char;

        if character.is_ascii_alphanumeric()
            || matches!(character, '-' | '.' | '_' | '~' | '/' | ':')
        {
            encoded.push(character);
        } else {
            encoded.push('%');
            encoded.push_str(&format!("{byte:02X}"));
        }
    }

    encoded
}

fn is_unsafe_image_url(url: &str) -> bool {
    matches!(url_scheme(url).as_deref(), Some("javascript" | "vbscript"))
}

fn is_remote_url(url: &str) -> bool {
    url.starts_with("//") || matches!(url_scheme(url).as_deref(), Some("http" | "https"))
}

fn is_data_url(url: &str) -> bool {
    matches!(url_scheme(url).as_deref(), Some("data"))
}

fn is_file_url(url: &str) -> bool {
    matches!(url_scheme(url).as_deref(), Some("file" | "blob"))
}

fn is_windows_absolute_path(path: &str) -> bool {
    let bytes = path.as_bytes();

    bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && matches!(bytes[2], b'\\' | b'/')
}

fn url_scheme(url: &str) -> Option<String> {
    let scheme_end = url.find(':')?;
    let prefix_end = url.find(['/', '?', '#']).unwrap_or(url.len());

    (scheme_end < prefix_end).then(|| url[..scheme_end].to_ascii_lowercase())
}

fn push_text_as_toc_heading_text(output: &mut String, text: &str) {
    let mut remaining = text;

    while let Some(line_break_index) = remaining.find("\\n") {
        let (before_line_break, after_before) = remaining.split_at(line_break_index);
        output.push_str(before_line_break);
        output.push(' ');
        remaining = &after_before["\\n".len()..];
    }

    output.push_str(remaining);
}

fn has_visible_markdown_text(text: &str) -> bool {
    let mut characters = text.chars().peekable();

    while let Some(character) = characters.next() {
        if character.is_whitespace() {
            continue;
        }

        if character == '\\' && characters.peek() == Some(&'n') {
            characters.next();
            continue;
        }

        return true;
    }

    false
}

fn is_html_line_break(html: &str) -> bool {
    let trimmed = html.trim();

    if !trimmed.starts_with('<') || !trimmed.ends_with('>') {
        return false;
    }

    let tag_body = trimmed[1..trimmed.len() - 1].trim();
    let tag_name = tag_body.strip_suffix('/').unwrap_or(tag_body).trim();

    tag_name.eq_ignore_ascii_case("br")
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TableMergeMarker {
    None,
    Left,
    Up,
}

#[derive(Debug, Clone)]
struct HtmlTableBodyRow {
    open_tag: String,
    cells: Vec<HtmlTableBodyCell>,
}

#[derive(Debug, Clone)]
struct HtmlTableBodyCell {
    open_tag: String,
    content: String,
}

#[derive(Debug, Clone, Copy)]
struct TableCellSpan {
    owner: (usize, usize),
    hidden: bool,
    rowspan: usize,
    colspan: usize,
}

#[derive(Debug, Clone, Copy)]
struct TableCellBounds {
    min_row: usize,
    max_row: usize,
    min_col: usize,
    max_col: usize,
    count: usize,
}

fn collect_table_body_merge_markers(
    content: &str,
    line_starts: &[usize],
    table_source_start: usize,
) -> Option<Vec<Vec<TableMergeMarker>>> {
    let mut line_index = resolve_line_number(line_starts, table_source_start);
    let mut table_lines = Vec::new();

    while let Some(line) = source_line_text(content, line_starts, line_index) {
        if !has_table_delimiter_pipe(line) {
            break;
        }
        table_lines.push(line);
        line_index += 1;
    }

    if table_lines.len() < 3 {
        return None;
    }

    Some(
        table_lines[2..]
            .iter()
            .map(|line| {
                split_table_cells(line)
                    .into_iter()
                    .map(|cell| match cell.as_str() {
                        "<" => TableMergeMarker::Left,
                        "^" => TableMergeMarker::Up,
                        _ => TableMergeMarker::None,
                    })
                    .collect::<Vec<_>>()
            })
            .collect::<Vec<_>>(),
    )
}

fn source_line_text<'a>(
    content: &'a str,
    line_starts: &[usize],
    line_index: usize,
) -> Option<&'a str> {
    let start = *line_starts.get(line_index)?;
    let end = line_starts
        .get(line_index + 1)
        .copied()
        .unwrap_or(content.len());
    let line = &content[start..end];
    let line = line.strip_suffix('\n').unwrap_or(line);
    let line = line.strip_suffix('\r').unwrap_or(line);

    Some(line)
}

fn render_table_with_body_merges(
    table_html: &str,
    markers: &[Vec<TableMergeMarker>],
) -> Option<String> {
    let tbody_open = "<tbody>";
    let tbody_close = "</tbody>";
    let tbody_start = table_html.find(tbody_open)? + tbody_open.len();
    let tbody_end = table_html.rfind(tbody_close)?;
    if tbody_start > tbody_end {
        return None;
    }

    let mut rows = parse_html_table_body_rows(&table_html[tbody_start..tbody_end])?;
    if rows.is_empty() {
        return None;
    }
    apply_table_body_merges(&mut rows, markers)?;

    let mut html = String::with_capacity(table_html.len());
    html.push_str(&table_html[..tbody_start]);
    for row in rows {
        html.push_str(&row.open_tag);
        for cell in row.cells {
            html.push_str(&cell.open_tag);
            html.push_str(&cell.content);
            html.push_str("</td>");
        }
        html.push_str("</tr>");
    }
    html.push_str(&table_html[tbody_end..]);

    Some(html)
}

fn parse_html_table_body_rows(body_html: &str) -> Option<Vec<HtmlTableBodyRow>> {
    let mut rows = Vec::new();
    let mut rest = body_html;

    while !rest.is_empty() {
        if rest.trim().is_empty() {
            break;
        }

        let tr_start = rest.find("<tr")?;
        if !rest[..tr_start].trim().is_empty() {
            return None;
        }

        let tr_open_end = tr_start + rest[tr_start..].find('>')?;
        let tr_content_start = tr_open_end + 1;
        let tr_close = tr_content_start + rest[tr_content_start..].find("</tr>")?;
        let row_html = &rest[tr_content_start..tr_close];

        rows.push(HtmlTableBodyRow {
            open_tag: rest[tr_start..=tr_open_end].to_owned(),
            cells: parse_html_table_body_cells(row_html)?,
        });

        rest = &rest[tr_close + "</tr>".len()..];
    }

    Some(rows)
}

fn parse_html_table_body_cells(row_html: &str) -> Option<Vec<HtmlTableBodyCell>> {
    let mut cells = Vec::new();
    let mut rest = row_html;

    while !rest.is_empty() {
        if rest.trim().is_empty() {
            break;
        }

        let td_start = rest.find("<td")?;
        if !rest[..td_start].trim().is_empty() {
            return None;
        }

        let td_open_end = td_start + rest[td_start..].find('>')?;
        let td_content_start = td_open_end + 1;
        let td_close = td_content_start + rest[td_content_start..].find("</td>")?;

        cells.push(HtmlTableBodyCell {
            open_tag: rest[td_start..=td_open_end].to_owned(),
            content: rest[td_content_start..td_close].to_owned(),
        });

        rest = &rest[td_close + "</td>".len()..];
    }

    Some(cells)
}

fn apply_table_body_merges(
    rows: &mut [HtmlTableBodyRow],
    markers: &[Vec<TableMergeMarker>],
) -> Option<()> {
    let mut spans = rows
        .iter()
        .enumerate()
        .map(|(row_index, row)| {
            (0..row.cells.len())
                .map(|column_index| TableCellSpan {
                    owner: (row_index, column_index),
                    hidden: false,
                    rowspan: 1,
                    colspan: 1,
                })
                .collect::<Vec<_>>()
        })
        .collect::<Vec<_>>();

    for row_index in 0..spans.len() {
        for column_index in 0..spans[row_index].len() {
            let marker = markers
                .get(row_index)
                .and_then(|row| row.get(column_index))
                .copied()
                .unwrap_or(TableMergeMarker::None);

            match marker {
                TableMergeMarker::None => {}
                TableMergeMarker::Left => {
                    if column_index == 0 {
                        continue;
                    }
                    let owner = spans[row_index][column_index - 1].owner;
                    spans[row_index][column_index].owner = owner;
                    spans[row_index][column_index].hidden = true;
                }
                TableMergeMarker::Up => {
                    if row_index == 0 || column_index >= spans[row_index - 1].len() {
                        continue;
                    }
                    let owner = spans[row_index - 1][column_index].owner;
                    spans[row_index][column_index].owner = owner;
                    spans[row_index][column_index].hidden = true;
                }
            }
        }
    }

    let mut bounds_by_owner: HashMap<(usize, usize), TableCellBounds> = HashMap::new();
    for (row_index, row) in spans.iter().enumerate() {
        for (column_index, span) in row.iter().enumerate() {
            bounds_by_owner
                .entry(span.owner)
                .and_modify(|bounds| {
                    bounds.min_row = bounds.min_row.min(row_index);
                    bounds.max_row = bounds.max_row.max(row_index);
                    bounds.min_col = bounds.min_col.min(column_index);
                    bounds.max_col = bounds.max_col.max(column_index);
                    bounds.count += 1;
                })
                .or_insert(TableCellBounds {
                    min_row: row_index,
                    max_row: row_index,
                    min_col: column_index,
                    max_col: column_index,
                    count: 1,
                });
        }
    }

    for (owner, bounds) in &bounds_by_owner {
        if bounds.count == 1 {
            continue;
        }

        for row_index in bounds.min_row..=bounds.max_row {
            for column_index in bounds.min_col..=bounds.max_col {
                if spans
                    .get(row_index)
                    .and_then(|row| row.get(column_index))
                    .map(|span| span.owner)
                    != Some(*owner)
                {
                    return None;
                }
            }
        }

        let owner_span = spans.get_mut(owner.0)?.get_mut(owner.1)?;
        owner_span.rowspan = bounds.max_row - bounds.min_row + 1;
        owner_span.colspan = bounds.max_col - bounds.min_col + 1;
    }

    for (row_index, row) in rows.iter_mut().enumerate() {
        let mut visible_cells = Vec::with_capacity(row.cells.len());
        for (column_index, cell) in row.cells.drain(..).enumerate() {
            let span = spans[row_index][column_index];
            if span.hidden {
                continue;
            }

            visible_cells.push(HtmlTableBodyCell {
                open_tag: table_body_cell_open_tag_with_span(
                    &cell.open_tag,
                    span.rowspan,
                    span.colspan,
                )?,
                content: cell.content,
            });
        }
        row.cells = visible_cells;
    }

    Some(())
}

fn table_body_cell_open_tag_with_span(
    open_tag: &str,
    rowspan: usize,
    colspan: usize,
) -> Option<String> {
    if rowspan <= 1 && colspan <= 1 {
        return Some(open_tag.to_owned());
    }

    let insert_position = open_tag.rfind('>')?;
    let mut tag = String::with_capacity(open_tag.len() + 28);
    tag.push_str(&open_tag[..insert_position]);
    if rowspan > 1 {
        tag.push_str(" rowspan=\"");
        tag.push_str(&rowspan.to_string());
        tag.push('"');
    }
    if colspan > 1 {
        tag.push_str(" colspan=\"");
        tag.push_str(&colspan.to_string());
        tag.push('"');
    }
    tag.push_str(&open_tag[insert_position..]);

    Some(tag)
}

fn escape_html(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());

    for character in text.chars() {
        escaped.push_str(&escape_html_character(character));
    }

    escaped
}

fn escape_html_character(character: char) -> String {
    match character {
        '&' => "&amp;".to_string(),
        '<' => "&lt;".to_string(),
        '>' => "&gt;".to_string(),
        '"' => "&quot;".to_string(),
        '\'' => "&#39;".to_string(),
        _ => character.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use std::{
        fs,
        path::PathBuf,
        time::{SystemTime, UNIX_EPOCH},
    };

    use super::{
        index_explicit_source_sections, render_markdown_preview,
        render_markdown_preview_with_file_path,
        render_markdown_preview_with_file_path_and_model_assets, resolve_image_destination_url,
        CssLength, KmarkModelAssetResolution, PageNumberPosition, PageNumberStyle,
        PreviewRenderCache, PreviewRenderChange, ESCAPED_DEFINITION_MARKER_COLON,
    };
    use crate::{EditorDocument, EditorMutationBatch, EditorTextChange, EditorTransaction};

    fn extract_toc_html(html: &str) -> &str {
        let start = html
            .find("<nav class=\"kmark-toc")
            .expect("toc start missing");
        let end = html[start..].find("</nav>").expect("toc end missing") + start + "</nav>".len();

        &html[start..end]
    }

    fn count_occurrences(text: &str, pattern: &str) -> usize {
        text.matches(pattern).count()
    }

    #[test]
    fn indexes_only_explicit_breaks_outside_fences_and_multiline_comments() {
        let source = "日本語🙂\n<!-- --- -->\nA\n```md\n<!-- --- -->\n```\nB\n<!-- comment\n<!-- --- -->\n-->\n<!-- --- -->\n終わり";
        let document = EditorDocument::from_external_text(source, 1, false);
        let sections = index_explicit_source_sections(&document);
        let content = sections
            .iter()
            .map(|section| {
                section
                    .canonical_text(&document)
                    .expect("section range must be valid")
            })
            .collect::<Vec<_>>();

        assert_eq!(sections.len(), render_markdown_preview(source).pages.len());
        assert_eq!(
            sections
                .iter()
                .map(|section| section.start_line)
                .collect::<Vec<_>>(),
            vec![0, 2, 11]
        );
        assert_eq!(
            content,
            vec![
                "日本語🙂\n",
                "A\n```md\n<!-- --- -->\n```\nB\n<!-- comment\n<!-- --- -->\n-->\n",
                "終わり",
            ]
        );
        assert_eq!(document.canonical_text_range(0..usize::MAX), None);
    }

    #[test]
    fn reindexes_sections_after_utf16_mutation() {
        let mut document = EditorDocument::from_external_text("a\nb", 1, false);
        let old_sections = index_explicit_source_sections(&document);
        assert_eq!(old_sections.len(), 1);

        document
            .apply_mutation_batch(&EditorMutationBatch {
                client_id: "section-test".to_owned(),
                batch_id: 1,
                expected_revision: 1,
                transactions: vec![EditorTransaction {
                    before_length_utf16: 3,
                    changes: vec![EditorTextChange {
                        from_utf16: 2,
                        to_utf16: 2,
                        insert: "<!-- --- -->\n".to_owned(),
                    }],
                }],
            })
            .expect("mutation must apply");

        let sections = index_explicit_source_sections(&document);
        assert_eq!(old_sections[0].canonical_text(&document), None);
        assert_eq!(sections.len(), 2);
        assert_eq!(sections[0].start_line, 0);
        assert_eq!(sections[1].start_line, 2);
        assert_eq!(
            sections[0].canonical_text(&document).as_deref(),
            Some("a\n")
        );
        assert_eq!(sections[1].canonical_text(&document).as_deref(), Some("b"));
    }

    #[test]
    fn source_section_is_independent_of_implicit_page_style_splits() {
        let source = "# Normal\n<!-- kmark page_direction:horizontal -->\n# Wide\n<!-- kmark page_direction:vertical -->\n# Back";
        let document = EditorDocument::from_external_text(source, 1, false);

        assert_eq!(index_explicit_source_sections(&document).len(), 1);
        let rendered = render_markdown_preview(source);
        assert_eq!(rendered.pages.len(), 3);
        assert_eq!(rendered.source_section_page_ranges, vec![0..3]);
    }

    #[test]
    fn keeps_empty_source_sections_for_adjacent_breaks() {
        let document = EditorDocument::from_external_text("<!-- --- -->\n<!-- --- -->\n", 1, false);
        let sections = index_explicit_source_sections(&document);

        assert_eq!(sections.len(), 3);
        assert!(sections
            .iter()
            .all(|section| section.canonical_text(&document).as_deref() == Some("")));
        assert_eq!(
            render_markdown_preview(&document.canonical_text())
                .pages
                .len(),
            1
        );
        assert_eq!(
            render_markdown_preview(&document.canonical_text()).source_section_page_ranges,
            vec![0..0, 0..0, 0..1]
        );
    }

    #[test]
    fn cached_preview_tracks_blank_line_changes_and_mixed_slots_like_a_full_render() {
        let source = "Start\n<!-- --- -->\n<!-- k { layout:row ratio:1:1 -->\n<!-- k color:red -->\n# A\nBody\n![](a.png)\n\n# B\nEnd\n<!-- } -->\n<!-- --- -->\nTail";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::new();
        let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
        for (i, (old, new, slots)) in [
            ("Body", "Text", 2),
            ("Text", "\nText", 0),
            ("\nText", "Text", 2),
        ]
        .into_iter()
        .enumerate()
        {
            let current = document.canonical_text();
            let at = current.find(old).unwrap() as u64;
            let mutation = EditorMutationBatch {
                client_id: "mixed-grid".into(),
                batch_id: i as u64 + 1,
                expected_revision: i as u64 + 1,
                transactions: vec![EditorTransaction {
                    before_length_utf16: current.len() as u64,
                    changes: vec![EditorTextChange {
                        from_utf16: at,
                        to_utf16: at + old.len() as u64,
                        insert: new.into(),
                    }],
                }],
            };
            let impact = document.single_change_impact(&mutation);
            document.apply_mutation_batch(&mutation).unwrap();
            let result = cache.update(&document, impact.as_ref(), None, &assets);
            let expected = render_markdown_preview(&document.canonical_text());
            assert_eq!(
                expected.html.matches("class=\"kmark-ratio-slot\"").count(),
                slots
            );
            match result {
                PreviewRenderChange::Patch(patch) => assert_eq!(patch.pages, expected.pages[1..2]),
                PreviewRenderChange::Full { preview, .. } => {
                    assert_ne!(i, 0, "ordinary text should be patchable");
                    assert_eq!(preview, expected);
                }
            }
            assert_eq!(cache.parts.preview, expected);
        }
    }

    #[test]
    fn patches_only_changed_source_section_and_matches_full_render() {
        let source = "# Intro\nfirst\n<!-- --- -->\n# Section\nbefore\n<!-- --- -->\n# Tail\nlast";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::new();
        let (mut cache, original) = PreviewRenderCache::new(&document, None, &assets);
        assert_eq!(original.source_section_page_ranges, vec![0..1, 1..2, 2..3]);
        let start = source.find("before").unwrap() as u64;
        let mutation = EditorMutationBatch {
            client_id: "preview-test".to_owned(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: start,
                    to_utf16: start + "before".len() as u64,
                    insert: "after".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&mutation);
        document.apply_mutation_batch(&mutation).unwrap();

        let change = cache.update(&document, impact.as_ref(), None, &assets);
        let PreviewRenderChange::Patch(patch) = change else {
            panic!("local prose edit must patch one source section");
        };
        assert_eq!(
            (patch.base_revision, patch.revision, patch.section_index),
            (1, 2, 1)
        );
        let expected = render_markdown_preview(&document.canonical_text());
        assert_eq!(patch.pages, expected.pages[1..2]);
        assert_eq!(cache.parts.preview, expected);

        let second_source = document.canonical_text();
        let second_start = second_source.find("last").unwrap() as u64;
        let second_mutation = EditorMutationBatch {
            client_id: "preview-test".to_owned(),
            batch_id: 2,
            expected_revision: 2,
            transactions: vec![EditorTransaction {
                before_length_utf16: second_source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: second_start,
                    to_utf16: second_start + 4,
                    insert: "final".to_owned(),
                }],
            }],
        };
        let second_impact = document.single_change_impact(&second_mutation);
        document.apply_mutation_batch(&second_mutation).unwrap();
        let PreviewRenderChange::Patch(second_patch) =
            cache.update(&document, second_impact.as_ref(), None, &assets)
        else {
            panic!("shifted section offset must remain patchable");
        };
        assert_eq!(second_patch.section_index, 2);
        assert_eq!(second_patch.base_revision, 2);
        assert_eq!(
            cache.parts.preview,
            render_markdown_preview(&document.canonical_text())
        );
    }

    #[test]
    fn patches_plain_body_edit_beside_unchanged_markup_but_not_link_edit() {
        let source = "<!-- kmark toc:true -->\n<!-- --- -->\n# Linked\n[guide](guide.md)\n<!-- note -->\n<!-- k { page_font_size:12pt -->\nbefore\n<!-- } -->\n<!-- --- -->\n# Tail";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::new();
        let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
        let start = source.find("before").unwrap() as u64;
        let mutation = EditorMutationBatch {
            client_id: "preview-markup-test".to_owned(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: start,
                    to_utf16: start + 6,
                    insert: "after".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&mutation);
        document.apply_mutation_batch(&mutation).unwrap();
        let PreviewRenderChange::Patch(patch) =
            cache.update(&document, impact.as_ref(), None, &assets)
        else {
            panic!("plain edit with unchanged markup must patch one section");
        };
        assert_eq!(patch.section_index, 1);
        assert_eq!(patch.pages.len(), 1);
        assert!(patch.pages[0].html.contains("--kmark-paper-size:12pt"));
        assert_eq!(
            cache.parts.preview,
            render_markdown_preview(&document.canonical_text())
        );

        let current = document.canonical_text();
        let link_start = current.find("guide.md").unwrap() as u64;
        let link_mutation = EditorMutationBatch {
            client_id: "preview-markup-test".to_owned(),
            batch_id: 2,
            expected_revision: 2,
            transactions: vec![EditorTransaction {
                before_length_utf16: current.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: link_start,
                    to_utf16: link_start + 8,
                    insert: "other.md".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&link_mutation);
        document.apply_mutation_batch(&link_mutation).unwrap();
        assert!(matches!(
            cache.update(&document, impact.as_ref(), None, &assets),
            PreviewRenderChange::Full { .. }
        ));
    }

    #[test]
    fn reference_definition_continuation_uses_full_render() {
        let source = "Note[^item]\n<!-- --- -->\n[^item]: first\n    before";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::new();
        let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
        let start = source.find("before").unwrap() as u64;
        let mutation = EditorMutationBatch {
            client_id: "preview-reference-test".to_owned(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: start,
                    to_utf16: start + 6,
                    insert: "after".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&mutation);
        document.apply_mutation_batch(&mutation).unwrap();
        let PreviewRenderChange::Full { preview, .. } =
            cache.update(&document, impact.as_ref(), None, &assets)
        else {
            panic!("reference definition continuation must refresh all sections");
        };
        assert_eq!(preview, render_markdown_preview(&document.canonical_text()));
    }

    #[test]
    fn heading_change_uses_full_render_fallback() {
        let source = "# First\n<!-- --- -->\n# Before\nbody";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::new();
        let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
        let start = source.find("Before").unwrap() as u64;
        let mutation = EditorMutationBatch {
            client_id: "preview-test".to_owned(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: start,
                    to_utf16: start + 6,
                    insert: "After".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&mutation);
        document.apply_mutation_batch(&mutation).unwrap();

        let PreviewRenderChange::Full { revision, preview } =
            cache.update(&document, impact.as_ref(), None, &assets)
        else {
            panic!("heading change must refresh document-wide context");
        };
        assert_eq!(revision, 2);
        assert_eq!(preview, render_markdown_preview(&document.canonical_text()));
    }

    #[test]
    fn patches_plain_section_even_when_another_section_has_model_assets() {
        let source = "![model](mesh.obj)\n<!-- --- -->\nbefore";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::from([(
            "mesh.obj".to_owned(),
            KmarkModelAssetResolution {
                display_destination_url: Some("mesh.glb".to_owned()),
                error: None,
            },
        )]);
        let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
        let start = source.find("before").unwrap() as u64;
        let mutation = EditorMutationBatch {
            client_id: "preview-model-test".to_owned(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: start,
                    to_utf16: start + 6,
                    insert: "after".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&mutation);
        document.apply_mutation_batch(&mutation).unwrap();

        let change = cache.update(&document, impact.as_ref(), None, &assets);
        assert!(matches!(change, PreviewRenderChange::Patch(_)));
        assert_eq!(
            cache.parts.preview,
            render_markdown_preview_with_file_path_and_model_assets(
                &document.canonical_text(),
                None,
                &assets,
            )
        );
    }

    #[test]
    fn single_section_edit_uses_full_render_without_patch_overhead() {
        let source = "before and after";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::new();
        let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
        let mutation = EditorMutationBatch {
            client_id: "preview-single-test".to_owned(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: 0,
                    to_utf16: 6,
                    insert: "updated".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&mutation);
        document.apply_mutation_batch(&mutation).unwrap();
        assert!(matches!(
            cache.update(&document, impact.as_ref(), None, &assets),
            PreviewRenderChange::Full { .. }
        ));
        assert_eq!(
            cache.parts.preview,
            render_markdown_preview(&document.canonical_text())
        );
    }

    #[test]
    fn section_patch_and_fallback_cases_match_full_renderer_with_unicode_offsets() {
        let source = "Intro🙂\n<!-- --- -->\n# Mid\nbefore\n<!-- --- -->\nTail";
        let cases = [
            ("before", "after", true),
            ("before", "after\nline", false),
            ("# Mid", "# New", false),
            ("before", "before\n<!-- --- -->", false),
            ("# Mid\nbefore\n", "", false),
        ];
        for (needle, replacement, expect_patch) in cases {
            let mut document = EditorDocument::from_external_text(source, 1, false);
            let assets = std::collections::HashMap::new();
            let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
            let byte_start = source.find(needle).unwrap();
            let from_utf16 = source[..byte_start].encode_utf16().count() as u64;
            let mutation = EditorMutationBatch {
                client_id: "preview-cases".to_owned(),
                batch_id: 1,
                expected_revision: 1,
                transactions: vec![EditorTransaction {
                    before_length_utf16: source.encode_utf16().count() as u64,
                    changes: vec![EditorTextChange {
                        from_utf16,
                        to_utf16: from_utf16 + needle.encode_utf16().count() as u64,
                        insert: replacement.to_owned(),
                    }],
                }],
            };
            let impact = document.single_change_impact(&mutation);
            document.apply_mutation_batch(&mutation).unwrap();
            let change = cache.update(&document, impact.as_ref(), None, &assets);
            assert_eq!(
                matches!(change, PreviewRenderChange::Patch(_)),
                expect_patch,
                "unexpected update kind for replacement of {needle:?} with {replacement:?}"
            );
            assert_eq!(
                cache.parts.preview,
                render_markdown_preview(&document.canonical_text())
            );
        }
    }

    #[test]
    fn renders_page_breaks_and_source_line_offsets() {
        let rendered_preview = render_markdown_preview(
            "# Title\nHello [site](https://example.com)\n<!-- --- -->\n- item",
        );

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-block\"><h1 data-source-line-start=\"0\" data-source-line-end=\"0\" id=\"title\">Title</h1><p data-source-line-start=\"1\" data-source-line-end=\"1\">Hello <a href=\"https://example.com\" target=\"_blank\" rel=\"noreferrer noopener\">site</a></p></div><ul><li data-source-line-start=\"3\" data-source-line-end=\"3\">item</li></ul>"
        );
        assert_eq!(
            rendered_preview.page_htmls,
            vec![
                "<div class=\"kmark-block\"><h1 data-source-line-start=\"0\" data-source-line-end=\"0\" id=\"title\">Title</h1><p data-source-line-start=\"1\" data-source-line-end=\"1\">Hello <a href=\"https://example.com\" target=\"_blank\" rel=\"noreferrer noopener\">site</a></p></div>",
                "<ul><li data-source-line-start=\"3\" data-source-line-end=\"3\">item</li></ul>",
            ]
        );
    }

    #[test]
    fn ignores_page_break_markers_outside_first_column_standalone_line() {
        let rendered_preview = render_markdown_preview(
            "text <!-- --- --> text\n- <!-- --- -->\n  <!-- --- -->\n> <!-- --- -->\n`<!-- --- -->`\n<!-- --- --> text\nlast",
        );

        assert_eq!(rendered_preview.page_htmls.len(), 1);
        assert!(rendered_preview.html.contains("text"));
        assert!(rendered_preview.html.contains("last"));
    }

    #[test]
    fn ignores_page_break_markers_inside_fenced_code_blocks() {
        let rendered_preview = render_markdown_preview("before\n```html\n<!-- --- -->\n```\nafter");

        assert_eq!(rendered_preview.page_htmls.len(), 1);
        assert!(rendered_preview.html.contains("&lt;!-- --- --&gt;"));
    }

    #[test]
    fn list_between_comment() {
        let rendered_preview = render_markdown_preview("- text\n<!-- note comment -->\n- text");

        assert_eq!(count_occurrences(&rendered_preview.html, "<ul"), 1);
        assert_eq!(count_occurrences(&rendered_preview.html, "<li"), 2);
        assert!(!rendered_preview.html.contains("note comment"));
        assert!(!rendered_preview.html.contains("<p></p>"));
        assert!(!rendered_preview.html.contains("<br"));
    }

    #[test]
    fn list_between_multiline_comment() {
        let rendered_preview = render_markdown_preview("- text\n<!--\nnote comment\n-->\n- text");

        assert_eq!(count_occurrences(&rendered_preview.html, "<ul"), 1);
        assert_eq!(count_occurrences(&rendered_preview.html, "<li"), 2);
        assert!(!rendered_preview.html.contains("note comment"));
    }

    #[test]
    fn paragraph_between_comment() {
        let rendered_preview = render_markdown_preview("text\n<!-- note comment -->\ntext");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"2\">text<br />\ntext</p>"
        );
        assert!(!rendered_preview.html.contains("note comment"));
    }

    #[test]
    fn heading_between_comment() {
        let rendered_preview = render_markdown_preview("# Title\n<!-- note comment -->\ntext");

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-block\"><h1 data-source-line-start=\"0\" data-source-line-end=\"0\" id=\"title\">Title</h1><p data-source-line-start=\"2\" data-source-line-end=\"2\">text</p></div>"
        );
        assert!(!rendered_preview.html.contains("note comment"));
    }

    #[test]
    fn blockquote_between_comment() {
        let rendered_preview = render_markdown_preview("> text\n<!-- note comment -->\n> text");

        assert_eq!(count_occurrences(&rendered_preview.html, "<blockquote"), 1);
        assert_eq!(
            count_occurrences(&rendered_preview.html, "</blockquote>"),
            1
        );
        assert!(rendered_preview.html.contains("text<br />\ntext"));
        assert!(!rendered_preview.html.contains("note comment"));
    }

    #[test]
    fn table_between_comment() {
        let rendered_preview =
            render_markdown_preview("| A | B |\n|---|---|\n<!-- note comment -->\n| 1 | 2 |");

        assert_eq!(count_occurrences(&rendered_preview.html, "<table"), 1);
        assert!(rendered_preview.html.contains("<td>1</td><td>2</td>"));
        assert!(!rendered_preview.html.contains("note comment"));
    }

    #[test]
    fn fenced_code_comment_keep() {
        let rendered_preview = render_markdown_preview("```html\n<!-- comment -->\n```");

        assert!(rendered_preview.html.contains("&lt;!-- comment --&gt;"));
    }

    #[test]
    fn multiline_kmark_hierarchy_matches_flat_and_single_line_forms() {
        let source = "<!-- kmark // active scope\n { page(size:A4 direction:horizontal margin:15mm(top:10mm) header:true(left:\"Header\" font(size:10pt color:#666)))\n// ignored\n font(size:12pt /* weight:bold */) color:rgb(0, 1, 2)\n-->\n# Title\n<!-- k } // end -->\nbody";
        let equivalent = "<!-- k { page_size:A4 page_direction:horizontal page_margin:15mm page_margin_top:10mm page_header:true page_header_left:\"Header\" page_header_font_size:10pt page_header_font_color:#666 font_size:12pt color:rgb(0, 1, 2) -->\n# Title\n<!-- k } -->\nbody";
        let result = render_markdown_preview(source);
        let flat = render_markdown_preview(equivalent);
        assert_eq!(result.pages.len(), 2, "{}", result.html);
        assert_eq!(result.pages[0].page_style, flat.pages[0].page_style);
        assert_eq!(
            result.pages[0].page_chrome_config,
            flat.pages[0].page_chrome_config
        );
        assert!(result.pages[0]
            .html
            .contains("data-source-line-start=\"5\""));
        assert!(result.pages[0].html.contains("font-size:12pt;"));
        assert!(result.pages[0].html.contains("color:rgb(0, 1, 2);"));
        assert!(!result.pages[0].html.contains("font-weight:bold;"));
        assert!(!result.pages[1].html.contains("font-size:12pt;"));
        assert_eq!(
            render_markdown_preview("<!-- k font(size:12pt weight:bold) -->\nbody").html,
            render_markdown_preview("<!-- k font_size:12pt font_weight:bold -->\nbody").html
        );
    }

    #[test]
    fn multiline_kmark_scope_inherits_across_pages_and_resumes_after_close() {
        let text = "start\r\n<!-- kmark {\r\n page_size:A5\r\n color:red\r\n -->\r\nA\r\n<!-- --- -->\r\nB\r\n<!-- k\r\n } -->\r\nC";
        let preview = render_markdown_preview(text);
        assert_eq!(preview.pages.len(), 4, "{}", preview.html);
        assert_eq!(preview.source_section_page_ranges, vec![0..2, 2..4]);
        for (page, line, width) in [
            (0, 0, "210mm"),
            (1, 5, "148mm"),
            (2, 7, "148mm"),
            (3, 10, "210mm"),
        ] {
            assert_eq!(preview.pages[page].page_style.width.value, width);
            let html = &preview.pages[page].html;
            assert_eq!(
                html.contains("color:red;"),
                page == 1 || page == 2,
                "{html}"
            );
            assert!(
                html.contains(&format!("data-source-line-start=\"{line}\"")),
                "{html}"
            );
        }
    }

    #[test]
    fn multiline_kmark_toc_and_adjacent_markers_share_source_spans() {
        let text = "<!-- k\ntoc:true\ntoc_links:false\n-->\n<!-- k toc_links:true -->\n\n<!-- k heading_number:true\n-->\n# Label";
        let html = render_markdown_preview(text).html;
        assert!(
            html.contains(
                "<nav class=\"kmark-toc\" data-source-line-start=\"0\" data-source-line-end=\"4\""
            ),
            "{html}"
        );
        assert!(html.contains("href=\"#label\""));
        assert!(html.contains("data-kmark-toc-source-line=\"8\""));
        assert_eq!(html.matches("class=\"kmark-heading-number\"").count(), 2);
    }

    #[test]
    fn multiline_kmark_grouped_model_conversion_matches_asset_resolution() {
        let refs = std::cell::RefCell::new(Vec::new());
        let source = "<!-- kmark define:small\n3d(convert(scale:0.5 up:y))\n-->\n# Intro\n<!-- --- -->\n<!-- k use:small\n3d(convert:force)\n-->\n![](a.obj)\n\n<!-- k\n3d(convert:never)\n-->\n![](b.obj)";
        let preview =
            super::render_markdown_preview_with_model_resolver(source, None, |_, reference| {
                refs.borrow_mut().push(reference.clone());
                Some(KmarkModelAssetResolution {
                    display_destination_url: Some("a.glb".into()),
                    error: None,
                })
            });
        let refs = refs.into_inner();
        assert_eq!(refs.len(), 1, "{refs:?}");
        assert!(refs[0].force);
        assert_eq!(refs[0].destination, "a.obj");
        assert_eq!(refs[0].options.scale, 0.5);
        assert_eq!(refs[0].options.up, super::KmarkModelUpAxis::Y);
        assert!(preview.pages[1]
            .html
            .contains("data-kmark-model-display-src=\"a.glb\""));
    }

    #[test]
    fn multiline_kmark_preset_and_model_view_apply_to_one_target() {
        let text = "<!-- k define:view\n width:90mm\n 3d_fov:42\n-->\nA\n<!-- --- -->\n<!-- k\n use:view -->\n![](a.glb)\n![](b.glb)";
        let html = render_markdown_preview(text).html;
        assert_eq!(html.matches("width:90mm").count(), 1, "{html}");
        assert_eq!(html.matches("fov=\"42\"").count(), 1, "{html}");
        assert!(html.contains("data-source-line-start=\"8\""));
    }

    #[test]
    fn multiline_kmark_requires_keyword_on_first_line_and_a_terminator() {
        for text in [
            "<!--\nkmark color:red\n-->\n# Title",
            "<!-- note\nk color:red\n-->\n# Title",
            "<!-- kmark color:red\n# Title",
            "<!-- kmark color:red\n<!-- k color:blue -->\n# Title",
        ] {
            let html = render_markdown_preview(text).html;
            assert!(
                html.contains(">Title</h1>") && !html.contains("color:red;"),
                "{text} rendered {html}"
            );
            assert_eq!(html.contains("color:blue;"), text.contains("color:blue"));
        }
    }

    #[test]
    fn multiline_kmark_only_executes_at_standalone_comment_boundary() {
        for text in [
            "$x<!-- k { color:red -->y<!-- } -->$\n\nbody",
            "$$\n<!-- k\n page_size:A5\n color:red\n-->\n$$\n\nbody",
            "A <!-- k\n page_size:A5\n color:red\n-->\n\nbody",
            "<!-- k\n page_size:A5\n color:red\n--> suffix\n\nbody",
            "    <!-- k\n    page_size:A5\n    color:red\n    -->\n\nbody",
        ] {
            let preview = render_markdown_preview(text);
            assert_eq!(preview.pages.len(), 1, "{text}");
            assert_eq!(preview.pages[0].page_style.width.value, "210mm", "{text}");
            assert!(
                !preview.html.contains("color:red;"),
                "{text}: {}",
                preview.html
            );
            assert!(
                preview.html.contains(">body</p>"),
                "{text}: {}",
                preview.html
            );
        }
    }

    #[test]
    fn multiline_kmark_does_not_run_in_code_or_between_blank_lines() {
        let text = "~~~md\n<!-- kmark\n page_size:A5\n color:blue\n-->\n~~~\n<!-- k\n color:red\n-->\n\ntext";
        let preview = render_markdown_preview(text);
        assert_eq!(preview.pages.len(), 1);
        assert_eq!(preview.pages[0].page_style.width.value, "210mm");
        assert!(preview.html.contains("&lt;!-- kmark"));
        assert!(!preview.html.contains("color:red;"));
    }

    #[test]
    fn multiline_kmark_cache_index_agrees_with_literal_and_incomplete_markers() {
        for source in [
            "$$\n<!-- --- -->\n$$\n\nA\n<!-- --- -->\nB",
            "<!-- kmark {\n/* literal\n~~~\n*/\ncolor:red\n-->\nA\n<!-- --- -->\nB",
            "<!-- kmark\n# Title\n<!-- --- -->\nB",
        ] {
            let document = EditorDocument::from_external_text(source, 1, false);
            let (cache, preview) =
                PreviewRenderCache::new(&document, None, &std::collections::HashMap::new());
            assert_eq!(preview.source_section_page_ranges.len(), 2, "{source}");
            assert_eq!(cache.sections.len(), 2, "{source}");
            assert_eq!(index_explicit_source_sections(&document), cache.sections);
            assert_eq!(
                cache.sections[1].canonical_text(&document).as_deref(),
                Some("B")
            );
        }
    }

    #[test]
    fn multiline_kmark_middle_line_change_invalidates_cached_inheritance() {
        let source = "<!-- kmark {\n color:red\n-->\nfirst\n<!-- --- -->\nsecond\n<!-- } -->";
        let mut document = EditorDocument::from_external_text(source, 1, false);
        let assets = std::collections::HashMap::new();
        let (mut cache, _) = PreviewRenderCache::new(&document, None, &assets);
        let start = source.find("red").unwrap() as u64;
        let mutation = EditorMutationBatch {
            client_id: "multiline-kmark".to_owned(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: start,
                    to_utf16: start + 3,
                    insert: "blue".to_owned(),
                }],
            }],
        };
        let impact = document.single_change_impact(&mutation);
        document.apply_mutation_batch(&mutation).unwrap();
        let PreviewRenderChange::Full { preview, .. } =
            cache.update(&document, impact.as_ref(), None, &assets)
        else {
            panic!("a changed scope must refresh subsequent pages");
        };
        assert!(preview.pages[1].html.contains("color:blue;"));
        assert_eq!(preview, render_markdown_preview(&document.canonical_text()));
    }

    #[test]
    fn consistency_table_cell_alignment_respects_explicit_overrides() {
        let html = render_markdown_preview(
            "<!-- k align:left margin:0 0 0 auto valign:center -->\n| A |\n| -: |\n| B |",
        )
        .html;
        for rule in [
            "margin:0px 0px 0px auto",
            "text-align:left",
            "vertical-align: middle",
        ] {
            assert!(html.contains(rule), "{html}");
        }
        assert!(html.contains("text-align: right"));
    }

    #[test]
    fn consistency_toc_targets_stay_separate_and_keep_their_own_format() {
        let html = render_markdown_preview("<!-- k toc:true toc_ordered:true underline:true -->\n\n<!-- k toc:true toc_ordered:true toc_links:false text_background:yellow -->\n# One\n## Nested\n# Two").html;
        assert_eq!(html.matches("<nav class=\"kmark-toc").count(), 2, "{html}");
        assert_eq!(html.matches("data-kmark-toc-order=\"1\"").count(), 4);
        assert_eq!(html.matches("data-kmark-toc-order=\"2\"").count(), 2);
        assert_eq!(html.matches("background-color:yellow").count(), 4);
        assert_eq!(html.matches("text-decoration:underline").count(), 4);
    }

    #[test]
    fn consistency_single_callout_decorations_end_with_the_callout() {
        let html =
            render_markdown_preview("<!-- k underline:true -->\n> [!NOTE] test\n> body\n\nplain")
                .html;
        assert_eq!(
            html.matches("text-decoration:underline").count(),
            2,
            "{html}"
        );
        assert!(html.contains(">plain</p>"));
    }

    #[test]
    fn consistency_quoted_aliases_match_canonical_rendering() {
        let original = render_markdown_preview("<!-- k page_size:\"16:9\" orientation:\"landscape\" -->\n<!-- k { layout:\"row\" margin:0 0 0 auto -->\n<!-- k w:\"60mm\" h:80 bg:blue -->\n![](a.png)\n<!-- } -->");
        let canonical = render_markdown_preview("<!-- k page_size:16:9 page_direction:horizontal -->\n<!-- k { layout:row margin:0 0 0 auto -->\n<!-- k width:60mm height:80 block_background:blue -->\n![](a.png)\n<!-- } -->");
        assert_eq!(original.pages, canonical.pages);
        assert!(original.html.contains("margin:0px 0px 0px auto"));
        assert_eq!(original.html.matches("display:flex").count(), 1);
    }

    #[test]
    fn large_video_timestamps_are_not_wrapped_in_integer_arithmetic() {
        for time in ["18446744073709551615:00", "18446744073709551615:59:00"] {
            assert!(
                super::parse_colon_video_time_seconds(time).is_some_and(|v| v > u64::MAX as f64)
            );
        }
    }

    #[test]
    fn ratio_grid_counts_images_and_nested_layouts_without_inheriting_sizes() {
        let html = render_markdown_preview(
            "<!-- k height:180mm -->\n<!-- k { layout:col ratio:1,2,3 gap:5mm -->\n\
             ![](a.png)\n\n![](b.png)\n\n\
             <!-- k { layout:row ratio:1,1 -->\nA\n\nB\n<!-- } -->\n<!-- } -->",
        )
        .html;
        assert!(html.contains("data-kmark-ratio=\"column\""), "{html}");
        assert!(html.contains("data-kmark-ratio=\"row\""));
        assert!(html.contains("grid-template-rows:minmax(0,1fr) minmax(0,2fr) minmax(0,3fr)"));
        assert!(html.contains("grid-template-columns:minmax(0,1fr) minmax(0,1fr)"));
        assert_eq!(html.matches("class=\"kmark-ratio-slot\"").count(), 5);
        assert_eq!(html.matches("height:180mm").count(), 1);
        assert!(html.contains("data-kmark-ratio-height=\"180mm\""));
        assert!(html.contains("gap:calc(5mm * var(--kmark-ratio-shrink,1))"));
    }

    #[test]
    fn ratio_grid_falls_back_on_count_mismatch_and_wrap_repeats_tracks() {
        let source = "<!-- k { layout:row ratio:2,1 -->\nA\n\nB\n\nC\n<!-- } -->";
        let fallback = render_markdown_preview(source).html;
        assert_eq!(
            fallback,
            render_markdown_preview(&source.replace(" ratio:2,1", "")).html
        );
        let wrapped = render_markdown_preview(&source.replace("row", "row wrap:true")).html;
        assert!(wrapped.contains("data-kmark-ratio-wrap=\"true\""));
        assert_eq!(wrapped.matches("class=\"kmark-ratio-slot\"").count(), 3);
    }

    #[test]
    fn ratio_mismatched_grid_keeps_box_without_affecting_nested_table() {
        let html = render_markdown_preview(
            "<!-- k width:240px height:10mm -->\n<!-- k { layout:row ratio:2,1 -->\n\
             | A | B |\n| - | - |\n<!-- } -->",
        )
        .html;
        assert!(
            html.contains("width:240px;height:10mm;display:flex;flex-direction:row;"),
            "{html}"
        );
        assert!(html.contains("<table><thead>"));
        assert!(!html.contains("data-kmark-ratio"));
    }

    #[test]
    fn ratio_column_distinguishes_fixed_and_mixed_tracks() {
        let source = "<!-- k { layout:column ratio:72pt,4px -->\nA & B\n\n日本語\n<!-- } -->";
        let fixed = render_markdown_preview(source).html;
        assert!(fixed.contains("data-kmark-tracks=\"72pt:4px\""), "{fixed}");
        assert_eq!(
            fixed,
            render_markdown_preview(&source.replace(',', ":")).html
        );
        assert!(fixed.contains("data-kmark-ratio-fixed=\"true\""));
        assert!(fixed.contains("data-kmark-static-height=\"100\""));
        assert!(fixed.contains("grid-auto-flow:column"));
        assert!(fixed.contains("A &amp; B"));
        assert!(
            fixed.contains("data-source-line-start=\"3\" data-source-line-end=\"3\">日本語</p>")
        );
        let mixed = render_markdown_preview(&source.replace("4px", "1")).html;
        assert!(!mixed.contains("data-kmark-ratio-fixed"));
        assert!(mixed.contains("data-kmark-static-height=\"96\""));
        assert!(mixed
            .contains("grid-template-rows:calc(72pt * var(--kmark-ratio-shrink,1)) minmax(0,1fr)"));
    }

    #[test]
    fn ratio_table_preserves_merged_cells_and_markdown_alignment_overrides_default() {
        let source = "<!-- k ratio:80px:1:3 align:left table_layout:auto -->\n\
                      | A | B | C |\n| --- | :---: | ---: |\n| a | b | < |";
        let html = render_markdown_preview(source).html;
        assert!(html.contains("table-layout:fixed"), "{html}");
        assert!(html.contains("<colgroup><col style=\"width:80px\" /><col style=\"width:25%\" /><col style=\"width:75%\" /></colgroup>"));
        assert!(html.contains("<th>A</th><th style=\"text-align: center\">B</th><th style=\"text-align: right\">C</th>"));
        assert!(html.contains("colspan=\"2\""), "{html}");
        let invalid = render_markdown_preview(&source.replace("80px:1:3", "1:2")).html;
        assert!(!invalid.contains("colgroup"));
        assert!(invalid.contains("table-layout:auto"));
    }

    #[test]
    fn ratio_scope_does_not_leak_tracks_to_tables_or_siblings() {
        let html = render_markdown_preview(
            "<!-- k define:fixed ratio:72pt,4px -->\n\
             <!-- k { layout:row ratio:1,2 -->\n\
             | A | B |\n| - | - |\n\n\
             <!-- k use:fixed -->\n| C | D |\n| - | - |\n<!-- } -->\n\
             | E | F |\n| - | - |",
        )
        .html;
        assert_eq!(html.matches("<colgroup>").count(), 1, "{html}");
        assert!(html.contains("width:100px"), "{html}");
        assert_eq!(html.matches("<table>").count(), 2);
    }

    #[test]
    fn consistency_table_fit_independent_of_css() {
        let rendered = render_markdown_preview("<!-- k { table_fit:shrink -->\n<!-- k table_fit:off -->\n| A |\n| - |\n| B |\n\n| C |\n| - |\n| D |\n<!-- } -->");
        assert!(rendered
            .html
            .starts_with("<table data-kmark-table-fit=\"off\">"));
        assert_eq!(
            rendered
                .html
                .matches("data-kmark-table-fit=\"shrink\"")
                .count(),
            1
        );
    }

    #[test]
    fn consistency_scope_closing_on_continuation_page_does_not_split_or_lose_styles() {
        let rendered = render_markdown_preview("<!-- k define:blue color:blue -->\n<!-- k { color:red -->\nA\n<!-- --- -->\nB\n<!-- } -->\n<!-- k use:blue -->\nC");
        assert_eq!(rendered.pages.len(), 2);
        let page = &rendered.pages[1].html;
        assert!(
            page.contains("color:red;\">B</p>") && page.contains("color:blue;\">C</p>"),
            "{page}"
        );
        assert!(page.contains("data-source-line-start=\"7\""));
    }

    #[test]
    fn consistency_fence_and_toc_begin_the_next_page_style() {
        for target in ["~~~\nx\n~~~", "<!-- k toc:true -->", "# title"] {
            let rendered =
                render_markdown_preview(&format!("A\n<!-- k page_size:A5 -->\n{target}"));
            assert_eq!(rendered.pages.len(), 2, "{target}");
            assert_eq!(rendered.pages[1].page_style.width.value, "148mm");
        }
    }

    #[test]
    fn consistency_nested_page_settings_and_orphan_close() {
        let rendered = render_markdown_preview("<!-- k page_width:100mm page_height:140mm page_number:top-left -->\nA\n<!-- k { page_size:A5 page_number:show -->\nB\n<!-- } -->\n<!-- } -->\nC");
        assert_eq!(rendered.pages.len(), 3);
        assert_eq!(rendered.pages[1].page_style.width.value, "148mm");
        assert_eq!(
            rendered.pages[1].page_number_config.position,
            super::PageNumberPosition::TopLeft
        );
        assert_eq!(rendered.pages[2].page_style.width.value, "100mm");
    }

    #[test]
    fn consistency_code_samples_are_literals() {
        for text in [
            r"\<!-- k { color:red -->x\<!-- } -->",
            "a \u{60}<!-- k { color:red -->x<!-- } -->\u{60} b",
            "    <!-- k { color:red -->x<!-- } -->",
            "    <!-- k page_size:A5 -->\n    abc",
        ] {
            let rendered = render_markdown_preview(text);
            assert!(rendered.html.contains("&lt;!-- k "), "{}", rendered.html);
            assert!(!rendered.html.contains("kmark-inline"));
            assert_eq!(rendered.pages[0].page_style.width.value, "210mm");
        }
    }

    #[test]
    fn consistency_toc_merges_comments_and_heading_number_applies_once() {
        let rendered = render_markdown_preview("<!-- k toc:true toc_links:false -->\n<!-- k toc_links:true -->\n\n<!-- k heading_number:true -->\n# A\n# B");
        assert!(rendered.html.contains("data-kmark-toc-source-line=\"4\""));
        assert!(rendered.html.contains("href=\"#a\""));
        assert!(rendered.html.contains("href=\"#b\""));
        assert_eq!(
            rendered
                .html
                .matches("class=\"kmark-heading-number\"")
                .count(),
            2,
            "{}",
            rendered.html
        );
    }

    #[test]
    fn consistency_neutral_run_overrides_outer_decoration() {
        let html = render_markdown_preview(
            "<!-- k underline:true -->\na<!-- k { underline:false -->b<!-- } -->c",
        )
        .html;
        assert_eq!(
            html.matches("text-decoration:underline").count(),
            2,
            "{html}"
        );
        assert!(!html.contains("display:table"));
        let html = render_markdown_preview("~~abc<!-- k { strike:false -->x<!-- } -->def~~").html;
        assert_eq!(
            html.matches("text-decoration:line-through").count(),
            2,
            "{html}"
        );
    }

    #[test]
    fn consistency_text_overrides_preserve_markdown_structure() {
        let html =
            render_markdown_preview("<!-- k font_weight:normal font_style:normal -->\n**a** *b*")
                .html;
        assert!(html.contains("<strong style=\"font-weight:inherit\">a</strong>"));
        assert!(html.contains("<em style=\"font-style:inherit\">b</em>"));
        let html = render_markdown_preview("**a<!-- k { font_weight:normal -->b<!-- } -->c**").html;
        assert!(html.contains("<strong>a<span class=\"kmark-inline\" style=\"font-weight:normal;\">b</span>c</strong>"), "{html}");
        let html = render_markdown_preview("<!-- k { color:red -->\nabc\n\nxyz").html;
        assert_eq!(html.matches("color:red;").count(), 2);
    }

    #[test]
    fn layout_boxes_are_applied_once_to_markdown_containers() {
        for (body, count) in [
            ("> First\n>\n> Second", 3),
            ("- First\n\n- Second", 3),
            ("> ![](inside.png)", 2),
        ] {
            let ratio = vec!["1"; count].join(":");
            let html = render_markdown_preview(&format!(
                "<!-- k {{ layout:row ratio:{ratio} padding:7px border_size:1px align:center -->\n{body}\n\nB\n<!-- }} -->"
            )).html;
            assert_eq!(
                html.matches("class=\"kmark-ratio-slot\"").count(),
                count,
                "{html}"
            );
            assert_eq!(html.matches("padding:7px").count(), count, "{html}");
            assert_eq!(html.matches("border-width:1px").count(), count, "{html}");
        }
    }

    #[test]
    fn layout_box_and_child_defaults_are_separate_with_or_without_tracks() {
        for tracks in ["", " ratio:1:2"] {
            let html = render_markdown_preview(&format!(
                "<!-- k padding:8mm height:120mm block_background:red -->\n\
                 <!-- k {{ layout:row{tracks} gap:12px padding:2mm block_background:blue -->\n\
                 A\n\n<!-- k padding:4mm -->\nB\n<!-- k }} -->"
            ))
            .html;
            let root = html.split_once('>').unwrap().0;
            assert!(
                root.contains("padding:8mm") && root.contains("height:120mm"),
                "{html}"
            );
            assert!(
                root.contains("background:red") && !root.contains("padding:2mm"),
                "{html}"
            );
            assert_eq!(html.matches("height:120mm").count(), 1, "{html}");
            assert_eq!(html.matches("background:blue").count(), 2, "{html}");
            assert_eq!(html.matches("padding:2mm").count(), 1, "{html}");
            assert_eq!(html.matches("padding:4mm").count(), 1, "{html}");
        }
    }

    #[test]
    fn layout_presets_are_independent_while_plain_scopes_keep_one_preset() {
        let source = "<!-- k define:frame padding:8px block_background:red -->\n\
                      <!-- k define:child padding:1px block_background:blue -->\n\n\
                      <!-- k use:frame height:120px -->\n\
                      <!-- k { use:child valign:center -->\nA\n\nB\n<!-- } -->";
        let plain = render_markdown_preview(source).html;
        assert!(!plain.contains("background:red"), "{plain}");
        assert_eq!(plain.matches("height:120px").count(), 2, "{plain}");
        assert_eq!(plain.matches("background:blue").count(), 2, "{plain}");

        let grid = render_markdown_preview(
            &source.replace("define:child", "define:child layout:row ratio:1:2"),
        )
        .html;
        let root = grid.split_once('>').unwrap().0;
        assert!(
            root.contains("background:red") && root.contains("padding:8px"),
            "{grid}"
        );
        assert_eq!(grid.matches("height:120px").count(), 1, "{grid}");
        assert_eq!(grid.matches("background:blue").count(), 2, "{grid}");
        assert_eq!(grid.matches("padding:1px").count(), 2, "{grid}");
    }

    #[test]
    fn layout_box_defaults_stop_at_nested_layout_while_text_alignment_continues() {
        let html = render_markdown_preview(
            "<!-- k { layout:col ratio:1:1 padding:7px align:center valign:center -->\n\
             <!-- k { layout:row ratio:1:1 -->\nA\n\nB\n<!-- } -->\n\nC\n<!-- } -->",
        )
        .html;
        assert_eq!(html.matches("padding:7px").count(), 2, "{html}");
        assert_eq!(html.matches("text-align:center").count(), 3, "{html}");
        assert_eq!(html.matches("align-content:center").count(), 3, "{html}");
        assert!(!html.contains("fit-content"), "{html}");
    }

    #[test]
    fn align_is_internal_in_scopes_presets_and_tables() {
        let html = render_markdown_preview(
            "<!-- k define:inner align:right -->\n<!-- k { use:inner layout:row -->\nA\n\n<!-- k align:left -->\nB\n<!-- } -->",
        )
        .html;
        assert!(html.contains("text-align:right\">A"), "{html}");
        assert!(html.contains("text-align:left\">B"), "{html}");

        let table = render_markdown_preview("<!-- k align:right -->\n| A |\n| - |\n| B |").html;
        assert!(
            table.contains("<table style=\"text-align:right;\">"),
            "{table}"
        );
        assert!(!table.contains("margin-left:auto"), "{table}");
    }

    #[test]
    fn obsolete_keys_are_ignored_without_changing_content_or_sibling_keys() {
        let render = |args: &str| {
            render_markdown_preview(&format!(
                "<!-- k {{ layout:row ratio:1:2 {args} -->\nA\n\nB\n<!-- }} -->"
            ))
            .html
        };
        let expected = render("align:left valign:stretch block_background:red");
        for args in [
            "block_align:right block_valign:top align:left valign:stretch block_background:red",
            "block(align:right valign:bottom background:red) align:left valign:stretch",
        ] {
            assert_eq!(render(args), expected);
        }
        for old in [
            "layout_ratio:1:2",
            "layout(ratio:1:2)",
            "table_ratio:1:2",
            "table(ratio:1:2)",
        ] {
            let table =
                render_markdown_preview(&format!("<!-- k {old} -->\n| A | B |\n| - | - |")).html;
            assert!(!table.contains("colgroup"), "{table}");
        }
    }

    #[test]
    fn only_the_direct_grid_items_get_the_grid_sizing_context() {
        let row = render_markdown_preview(
            "<!-- k { layout:row ratio:1:1:1 -->\n\
             <!-- k border_size:1px -->\nA\n\n\
             <!-- k width:fit -->\nB\n\n\
             <!-- k { layout:column border_size:1px -->\nC\n<!-- } -->\n<!-- } -->",
        )
        .html;
        let slots: Vec<_> = row.split("class=\"kmark-ratio-slot\"").skip(1).collect();
        assert_eq!(slots.len(), 3, "{row}");
        assert!(slots[0].contains("border-width:1px"), "{row}");
        assert!(!slots[0].contains("width:fit-content"), "{row}");
        assert!(slots[1].contains("width:fit-content"), "{row}");
        // A natural layout inside a row does not pass the outer track to its children.
        assert!(slots[2].contains("width:fit-content"), "{row}");

        let column = render_markdown_preview(
            "<!-- k { layout:col ratio:1:1 -->\n![](first.obj)\n\n\
             <!-- k height:80px -->\n![](second.obj)\n<!-- } -->",
        )
        .html;
        assert!(!column.contains("height:360px"), "{column}");
        assert!(column.contains("height:80px"), "{column}");
    }

    #[test]
    fn slot_placement_has_no_effect_without_a_split_and_retired_fields_do_not_create_one() {
        let render = |args: &str| {
            render_markdown_preview(&format!("<!-- k {{ {args} -->\nA\n\nB\n<!-- }} -->")).html
        };
        let expected = render("layout:row ratio:1:2 valign:bottom");
        assert_eq!(expected.matches("kmark-ratio-slot").count(), 2);
        assert_eq!(expected.matches("align-content:end").count(), 2);
        assert!(!expected.contains("data-kmark-block-valign"));
        assert_eq!(render("ratio:1:2 valign:bottom"), expected);
        let natural = render("layout:row valign:bottom");
        assert_eq!(render("layout:row(align:right ratio:1:2 valign:top) layout_align:center layout_valign:bottom valign:bottom"), natural);
        assert_eq!(render("layout:row layout_ratio:1:2 valign:bottom"), natural);
        assert_eq!(
            render("layout(ratio:1:2) valign:bottom"),
            render("valign:bottom")
        );
        assert_eq!(render("layout(align:center valign:bottom)"), render(""));
        assert_eq!(
            render_markdown_preview("<!-- k layout_align:right -->\nA").html,
            render_markdown_preview("<!-- k -->\nA").html
        );
    }

    #[test]
    fn slot_placement_cascades_by_axis_without_inheriting_the_layout_prelude() {
        let source = "<!-- k define:placement layout(align:center valign:bottom) -->\n\n\
            <!-- k { layout:row(align:right) ratio:1:1:1 use:placement align:left -->\nA\n\n\
            <!-- k layout_valign:top -->\nB\n\n\
            <!-- k layout_align:center -->\n<!-- k { layout:col(valign:center) ratio:1:1 -->\nC\n\n\
            <!-- k layout_align:left -->\nD\n<!-- } -->\n<!-- } -->";
        let html = render_markdown_preview(source).html;
        let slots = html
            .split("class=\"kmark-ratio-slot\"")
            .skip(1)
            .collect::<Vec<_>>();
        assert_eq!(slots.len(), 5, "{html}");
        for (i, expected) in [
            "--kmark-slot-x:end;--kmark-slot-y:end;",
            "--kmark-slot-x:end;--kmark-slot-y:start;",
            "--kmark-slot-x:center;--kmark-slot-y:end;",
            "--kmark-slot-x:end;--kmark-slot-y:center;",
            "--kmark-slot-x:start;--kmark-slot-y:center;",
        ]
        .iter()
        .enumerate()
        {
            assert!(slots[i].contains(expected), "{html}");
        }
        assert_eq!(html.matches("text-align:left").count(), 4, "{html}");
    }

    #[test]
    fn every_layout_target_gets_its_own_slot_and_box_style() {
        for target in [
            "# Title",
            "| A |\n| -: |\n| B |",
            "![](a.png)",
            "![](a.mp4)",
            "![](gear.obj)",
            "<!-- k dummy_image:true -->",
            "<!-- k dummy_movie:true -->",
            "<!-- k dummy_3d:true -->",
            "~~~mermaid\ngraph TD\n~~~",
            "~~~dot\ndigraph G {}\n~~~",
            "<!-- k toc:true -->",
        ] {
            let html = render_markdown_preview(&format!(
                "<!-- k {{ layout:row(align:right valign:center) ratio:1:1 padding:7px -->\n{target}\n\n# Next\n<!-- }} -->"
            ))
            .html;
            assert_eq!(
                html.matches("class=\"kmark-ratio-slot\"").count(),
                2,
                "{target}: {html}"
            );
            assert!(html.matches("padding:7px").count() >= 2, "{target}: {html}");
            for child in html.split("class=\"kmark-ratio-content\">").skip(1) {
                let tag = child.split_once('>').unwrap().0;
                assert!(
                    tag.contains("--kmark-slot-x:end;--kmark-slot-y:center"),
                    "{target}: {tag}"
                );
            }
        }
    }

    #[test]
    fn media_content_alignment_and_legacy_keys_are_independent() {
        for target in [
            "![](a.png)",
            "![](a.mp4)",
            "<!-- k dummy_image:true -->",
            "<!-- k dummy_movie:true -->",
        ] {
            let render = |style: &str| {
                render_markdown_preview(&format!(
                    "<!-- k width:240px height:120px {style} -->\n{target}"
                ))
                .html
            };
            for (fields, position) in [
                ("align:right", "right center"),
                ("valign:top", "center top"),
                ("align:left valign:bottom", "left bottom"),
                ("align:center valign:stretch", "center center"),
            ] {
                let html = render(fields);
                assert!(
                    html.contains(&format!("object-position:{position};")),
                    "{html}"
                );
                assert!(html.contains("object-fit:contain;"), "{html}");
                assert!(
                    !html.contains("text-align:") && !html.contains("align-content:"),
                    "{html}"
                );
            }
            for legacy in [
                "object_position:top_left",
                "object(position:top_left)",
                "pos:bottom_right",
            ] {
                assert_eq!(render(legacy), render(""), "{target} {legacy}");
            }
        }
    }

    #[test]
    fn page_placement_does_not_apply_the_same_media_box_twice() {
        for target in ["![](a.png)", "![](a.mp4)"] {
            let html = render_markdown_preview(&format!(
                "<!-- k page_valign:center width:200px height:100px align:right valign:bottom margin_top:8px padding_left:10px -->\n{target}"
            )).html;
            assert!(html.contains("data-page-valign=\"center\""), "{html}");
            for rule in [
                "width:200px",
                "height:100px",
                "margin-top:8px",
                "padding-left:10px",
                "object-position:right bottom",
            ] {
                assert_eq!(html.matches(rule).count(), 1, "{rule}: {html}");
            }
        }
    }

    #[test]
    fn box_edges_override_shorthand_and_inherit_across_scopes() {
        for field in ["margin", "padding"] {
            let source = format!(
                "<!-- k define:box {field}:1px 2px {field}_left:8px -->\n\n\
                 <!-- k {{ use:box {field}_top:9px -->\n\
                 <!-- k {field}(right:4mm bottom:6px) -->\nA\n\n\
                 <!-- k {field}_right:7px -->\n<!-- k {field}:2px -->\nB\n\n\
                 <!-- k {field}:3px(left:5px) -->\nC\n<!-- }} -->"
            );
            let html = render_markdown_preview(&source).html;
            let paragraphs: Vec<_> = html
                .split("<p ")
                .skip(1)
                .map(|s| s.split_once('>').unwrap().0)
                .collect();
            assert_eq!(paragraphs.len(), 3, "{html}");
            for edge in ["top:9px", "right:4mm", "bottom:6px", "left:8px"] {
                assert!(paragraphs[0].contains(&format!("{field}-{edge}")), "{html}");
            }
            assert!(paragraphs[1].contains(&format!("{field}:2px;")), "{html}");
            assert!(
                paragraphs[1].contains(&format!("{field}-right:7px;")),
                "{html}"
            );
            assert!(!paragraphs[1].contains(&format!("{field}-top:")), "{html}");
            assert!(!paragraphs[1].contains(&format!("{field}-left:")), "{html}");
            assert!(
                paragraphs[2].contains(&format!("{field}-left:5px;")),
                "{html}"
            );
        }
    }

    #[test]
    fn align_never_moves_media_boxes_or_accepts_the_removed_name() {
        for source in [
            "<!-- k align:right -->\n![](a.png)",
            "<!-- k align:right -->\n~~~mermaid\ngraph TD\n~~~",
            "<!-- k text_align:right -->\nA",
            "<!-- k text(align:right) -->\nA",
        ] {
            let html = render_markdown_preview(source).html;
            assert!(!html.contains("text-align:right"), "{html}");
            assert!(!html.contains("margin-left:auto"), "{html}");
            assert!(!html.contains("data-kmark-mermaid-align"), "{html}");
        }
    }

    #[test]
    fn consistency_canonical_names_and_independent_alignments() {
        let html = render_markdown_preview("<!-- k margin:0 0 0 auto align:left width:60mm block_background:blue text_background:yellow -->\nA").html;
        for expected in [
            "width:60mm",
            "background:blue",
            "background-color:yellow",
            "margin:0px 0px 0px auto",
            "text-align:left",
        ] {
            assert!(html.contains(expected), "{html}");
        }
        assert_eq!(
            render_markdown_preview("<!-- k orientation:landscape -->\nx").pages[0]
                .page_style
                .width
                .value,
            "297mm"
        );
    }

    #[test]
    fn kmark_comment_apply_and_hide() {
        let rendered_preview = render_markdown_preview("<!-- kmark align:right -->\ntext");

        assert!(rendered_preview.html.contains("style=\"text-align:right\""));
        assert!(rendered_preview.html.contains(">text</p>"));
        assert!(!rendered_preview.html.contains("<!-- kmark"));
    }

    #[test]
    fn accepts_first_column_standalone_page_break_with_trailing_space() {
        let rendered_preview = render_markdown_preview("before\n<!-- --- -->   \nafter");

        assert_eq!(rendered_preview.page_htmls.len(), 2);
        assert_eq!(
            rendered_preview.page_htmls[0],
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">before</p>"
        );
        assert_eq!(
            rendered_preview.page_htmls[1],
            "<p data-source-line-start=\"2\" data-source-line-end=\"2\">after</p>"
        );
    }

    #[test]
    fn renders_kmark_toc_from_following_headings_across_page_breaks() {
        let rendered_preview = render_markdown_preview(
            "# Before\n\n\
             <!-- kmark toc:true -->\n\n\
             ## First\n\n\
             <!-- --- -->\n\
             ### Child\n\n\
             # Later",
        );

        let toc_html = extract_toc_html(&rendered_preview.html);

        assert_eq!(rendered_preview.pages.len(), 2);
        assert!(toc_html.contains("<div class=\"kmark-toc__title\">目次</div>"));
        assert!(toc_html.contains("href=\"#first\""));
        assert!(toc_html.contains("href=\"#child\""));
        assert!(toc_html.contains("href=\"#later\""));
        assert!(toc_html.contains("<span class=\"kmark-toc__heading\">First</span></a>"));
        assert!(toc_html.contains("<span class=\"kmark-toc__heading\">Child</span></a>"));
        assert!(toc_html.contains("<span class=\"kmark-toc__heading\">Later</span></a>"));
        assert!(!toc_html.contains("Before"));
        assert!(rendered_preview.html.contains(
            "<h2 data-source-line-start=\"4\" data-source-line-end=\"4\" id=\"first\">First</h2>"
        ));
        assert!(rendered_preview.html.contains(
            "<h3 data-source-line-start=\"7\" data-source-line-end=\"7\" id=\"child\">Child</h3>"
        ));
    }

    #[test]
    fn keeps_kmark_toc_as_rendered_page_content_before_page_break() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark toc:true -->\n<!-- --- -->\n# Later");

        assert_eq!(rendered_preview.pages.len(), 2);
        assert!(rendered_preview.page_htmls[0].contains("<nav class=\"kmark-toc\""));
        assert!(rendered_preview.page_htmls[0].contains("href=\"#later\""));
        assert!(rendered_preview.page_htmls[1].contains(
            "<h1 data-source-line-start=\"2\" data-source-line-end=\"2\" id=\"later\">Later</h1>"
        ));
    }

    #[test]
    fn renders_kmark_toc_depth_title_ordered_and_link_options() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark toc:true toc_min_depth:2 toc_depth:3 toc_title:\"\" toc_ordered:true toc_links:false -->\n\
             # One\n\
             ## Two\n\
             #### Four\n\
             ### Three",
        );
        let toc_html = extract_toc_html(&rendered_preview.html);

        assert!(!toc_html.contains("kmark-toc__title"));
        assert!(toc_html.contains("<ol class=\"kmark-toc__list\">"));
        assert!(!toc_html.contains("href="));
        assert!(toc_html.contains(">Two</span>"));
        assert!(toc_html.contains(">Three</span>"));
        assert!(!toc_html.contains("One"));
        assert!(!toc_html.contains("Four"));
        assert!(rendered_preview.html.contains(
            "<h2 data-source-line-start=\"2\" data-source-line-end=\"2\" id=\"two\">Two</h2>"
        ));
    }

    #[test]
    fn applies_kmark_toc_root_decoration_without_affecting_next_block() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark toc:true w:80% align:center -->\n\
             # Title\n\n\
             Body",
        );
        let toc_html = extract_toc_html(&rendered_preview.html);

        assert!(toc_html.contains("style=\"width:80%;text-align:center\""));
        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"1\" data-source-line-end=\"1\" id=\"title\">Title</h1>"
        ));
        assert!(!rendered_preview.html.contains(
            "<h1 data-source-line-start=\"1\" data-source-line-end=\"1\" id=\"title\" style="
        ));
    }

    #[test]
    fn preserves_explicit_heading_id_in_kmark_toc() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark toc:true -->\n# Manual {#manual}\n## Auto");
        let toc_html = extract_toc_html(&rendered_preview.html);

        assert!(toc_html.contains("href=\"#manual\""));
        assert!(toc_html.contains("href=\"#auto\""));
        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"1\" data-source-line-end=\"1\" id=\"manual\">Manual</h1>"
        ));
    }

    #[test]
    fn generates_heading_link_targets_without_toc_across_page_breaks() {
        let rendered_preview = render_markdown_preview(
            "[文面](#リンク先見出し名称) [次](#重複-1)\n\n\
             ## リンク先見出し名称\n\n\
             ## 重複\n\n\
             <!-- --- -->\n\n\
             ## 重複",
        );

        assert!(rendered_preview
            .html
            .contains("<a href=\"#リンク先見出し名称\">文面</a>"));
        assert!(rendered_preview.html.contains("href=\"#重複-1\""));
        assert!(rendered_preview
            .html
            .contains("id=\"リンク先見出し名称\">リンク先見出し名称</h2>"));
        assert!(rendered_preview.page_htmls[0].contains("id=\"重複\">重複</h2>"));
        assert!(rendered_preview.page_htmls[1].contains("id=\"重複-1\">重複</h2>"));
    }

    #[test]
    fn heading_ids_use_visible_text_and_reserve_explicit_ids() {
        let rendered_preview = render_markdown_preview(
            "## *Mixed* Case!\n\n\
             ## Custom\n\n\
             ## Pinned {#custom}\n\n\
             ## 🙂\n\n\
             ## !",
        );

        assert!(rendered_preview
            .html
            .contains("id=\"mixed-case\"><em>Mixed</em> Case!</h2>"));
        assert!(rendered_preview
            .html
            .contains("id=\"custom-1\">Custom</h2>"));
        assert!(rendered_preview.html.contains("id=\"custom\">Pinned</h2>"));
        assert!(rendered_preview.html.contains("id=\"section\">🙂</h2>"));
        assert!(rendered_preview.html.contains("id=\"section-1\">!</h2>"));
    }

    #[test]
    fn toc_links_use_the_same_ids_as_duplicate_headings() {
        let rendered_preview = render_markdown_preview("<!-- kmark toc:true -->\n## Same\n## Same");
        let toc_html = extract_toc_html(&rendered_preview.html);

        assert!(toc_html.contains("href=\"#same\""));
        assert!(toc_html.contains("href=\"#same-1\""));
        assert!(rendered_preview.html.contains("id=\"same\">Same</h2>"));
        assert!(rendered_preview.html.contains("id=\"same-1\">Same</h2>"));
    }

    #[test]
    fn renders_heading_numbers_in_kmark_toc_labels() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark toc:true toc_min_depth:2 toc_depth:3 -->\n\
             <!-- kmark heading_number:true heading_number_from:2 heading_number_depth:3 heading_number_pattern:dot -->\n\
             <!-- kmark { -->\n\n\
             # Title\n\
             ## Overview\n\
             ### Detail\n\
             <!-- kmark } -->",
        );
        let toc_html = extract_toc_html(&rendered_preview.html);

        assert!(toc_html.contains("--kmark-toc-number-width:3ch"));
        assert!(toc_html.contains("><span class=\"kmark-heading-number\">1.</span><span class=\"kmark-toc__heading\">Overview</span></a>"));
        assert!(toc_html.contains("><span class=\"kmark-heading-number\">1.1</span><span class=\"kmark-toc__heading\">Detail</span></a>"));
        assert!(!toc_html.contains("Title"));
    }

    #[test]
    fn applies_unclosed_scope_page_settings_and_nested_overrides() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_size:A4 page_direction:vertical page_margin:12mm page_font_size:11pt -->\n\
             # 1\n\
             <!-- --- -->\n\
             <!-- kmark { page_direction:horizontal page_font_size:9pt page_margin:8mm -->\n\
             # 2\n\
             <!-- kmark } -->\n\
             # 3",
        );

        assert_eq!(rendered_preview.pages.len(), 3);
        assert_eq!(rendered_preview.default_page_style.width.as_str(), "210mm");
        assert_eq!(rendered_preview.default_page_style.height.as_str(), "297mm");
        assert_eq!(
            rendered_preview.default_page_style.margin_top.as_str(),
            "16mm"
        );
        assert_eq!(
            rendered_preview.default_text_style.font_size.as_str(),
            "10.5pt"
        );
        assert_eq!(rendered_preview.pages[0].page_style.width.as_str(), "210mm");
        assert_eq!(
            rendered_preview.pages[0].page_style.height.as_str(),
            "297mm"
        );
        assert_eq!(
            rendered_preview.pages[0].text_style.font_size.as_str(),
            "11pt"
        );
        assert_eq!(rendered_preview.pages[1].page_style.width.as_str(), "297mm");
        assert_eq!(
            rendered_preview.pages[1].page_style.height.as_str(),
            "210mm"
        );
        assert_eq!(
            rendered_preview.pages[1].page_style.margin_left.as_str(),
            "8mm"
        );
        assert_eq!(
            rendered_preview.pages[1].text_style.font_size.as_str(),
            "9pt"
        );
        assert_eq!(rendered_preview.pages[2].page_style.width.as_str(), "210mm");
        assert_eq!(
            rendered_preview.pages[2].page_style.height.as_str(),
            "297mm"
        );
        assert_eq!(
            rendered_preview.pages[2].text_style.font_size.as_str(),
            "11pt"
        );
    }

    #[test]
    fn keeps_scope_page_directives_out_of_block_decoration_route() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_width:297mm page_height:210mm page_margin:8mm page_font_size:10pt -->\n\
             ![](image.png)\n\
             <!-- kmark } -->",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" /></p>"
        );
        assert_eq!(rendered_preview.pages[0].page_style.width.as_str(), "297mm");
        assert_eq!(
            rendered_preview.pages[0].page_style.height.as_str(),
            "210mm"
        );
        assert_eq!(
            rendered_preview.pages[0].text_style.font_size.as_str(),
            "10pt"
        );
    }

    #[test]
    fn keeps_single_block_font_size_out_of_page_directives() {
        let rendered_preview = render_markdown_preview(
            "# Title\n\n\
             <!-- kmark color:#c00000 font_size:14pt font_weight:bold -->\n\
             社外秘 paragraph\n\n\
             <!-- kmark color:#0b3d91 font_size:18pt align:center -->\n\
             # CONFIDENTIAL heading",
        );

        assert_eq!(rendered_preview.pages.len(), 1);
        assert_eq!(
            rendered_preview.pages[0].text_style.font_size.as_str(),
            "10.5pt"
        );
        assert!(rendered_preview
            .html
            .contains("style=\"color:#c00000;font-size:14pt;font-weight:bold;\""));
        assert!(rendered_preview
            .html
            .contains("style=\"color:#0b3d91;font-size:18pt;text-align:center\""));
    }

    #[test]
    fn keeps_scope_font_size_as_text_decoration_not_page_font_size() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { color:#c00000 font_size:16pt -->\n\
             # Body\n\
             <!-- kmark } -->",
        );

        assert_eq!(rendered_preview.pages.len(), 1);
        assert_eq!(
            rendered_preview.pages[0].text_style.font_size.as_str(),
            "10.5pt"
        );
        assert!(rendered_preview.html.contains("font-size:16pt"));
    }

    #[test]
    fn lets_individual_page_margins_override_common_page_margin() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_margin:10mm page_margin_left:4mm page_margin_bottom:6mm -->\n\
             text\n\
             <!-- kmark } -->",
        );

        let page_style = &rendered_preview.pages[0].page_style;
        assert_eq!(page_style.margin_top.as_str(), "10mm");
        assert_eq!(page_style.margin_right.as_str(), "10mm");
        assert_eq!(page_style.margin_bottom.as_str(), "6mm");
        assert_eq!(page_style.margin_left.as_str(), "4mm");
    }

    #[test]
    fn accepts_page_directives_used_by_completion() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_size:A4 page_direction:horizontal page_margin:15mm page_font_size:12pt } -->\n\
             # Alias",
        );

        assert_eq!(rendered_preview.pages[0].page_style.width.as_str(), "297mm");
        assert_eq!(
            rendered_preview.pages[0].page_style.height.as_str(),
            "210mm"
        );
        assert_eq!(
            rendered_preview.pages[0].page_style.margin_top.as_str(),
            "15mm"
        );
        assert_eq!(
            rendered_preview.pages[0].text_style.font_size.as_str(),
            "12pt"
        );
    }

    #[test]
    fn accepts_page_direction() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_size:A4 page_direction:horizontal } -->\n\
             # Horizontal\n\
             <!-- --- -->\n\
             <!-- kmark page_direction:vertical -->\n\
             # Vertical",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        assert_eq!(rendered_preview.pages[0].page_style.width.as_str(), "297mm");
        assert_eq!(
            rendered_preview.pages[0].page_style.height.as_str(),
            "210mm"
        );
        assert_eq!(rendered_preview.pages[1].page_style.width.as_str(), "210mm");
        assert_eq!(
            rendered_preview.pages[1].page_style.height.as_str(),
            "297mm"
        );
    }

    #[test]
    fn applies_ratio_page_size_presets() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_size:16:9 page_margin:8mm } -->\n\
             # Wide\n\
             <!-- --- -->\n\
             <!-- kmark { page_size:4:3 } -->\n\
             # Classic\n\
             <!-- --- -->\n\
             <!-- kmark { page_size:1:1 } -->\n\
             # Square\n\
             <!-- --- -->\n\
             <!-- kmark { page_size:16:9 page_direction:vertical } -->\n\
             # Tall",
        );

        assert_eq!(rendered_preview.pages.len(), 4);
        assert_eq!(rendered_preview.pages[0].page_style.width.as_str(), "333mm");
        assert_eq!(
            rendered_preview.pages[0].page_style.height.as_str(),
            "187mm"
        );
        assert_eq!(rendered_preview.pages[1].page_style.width.as_str(), "288mm");
        assert_eq!(
            rendered_preview.pages[1].page_style.height.as_str(),
            "216mm"
        );
        assert_eq!(rendered_preview.pages[2].page_style.width.as_str(), "250mm");
        assert_eq!(
            rendered_preview.pages[2].page_style.height.as_str(),
            "250mm"
        );
        assert_eq!(rendered_preview.pages[3].page_style.width.as_str(), "187mm");
        assert_eq!(
            rendered_preview.pages[3].page_style.height.as_str(),
            "333mm"
        );
    }

    #[test]
    fn page_flow_keeps_text_changes_and_invisible_settings_on_one_sheet() {
        for setting in [
            "page_font_size:12pt",
            "page_font_family:Georgia",
            "page_heading_font_family:Georgia",
            "page_header_font_size:12pt",
            "page_footer_border_color:red",
            "page_number_font_size:14pt",
            "page_number:none",
            "page_number:hide",
            "page_number_visible:false",
            "page_number_style:upper-alpha",
            "page_number_format:Title",
            "page_number_count:false",
            "page_number_margin_bottom:3mm",
            "page_header_center:\"\"",
            "page_footer_right:Note page_footer_opacity:0",
            "page_margin_top:1.6cm",
            "page_margin_bottom:18.00mm",
            "page_width:21cm page_height:29.7cm",
        ] {
            for marker in [
                format!("<!-- k {setting} -->\nB"),
                format!("<!-- k {{ {setting} -->\nB\n<!-- }} -->"),
            ] {
                let preview = render_markdown_preview(&format!("A\n{marker}\nC"));
                assert_eq!(preview.pages.len(), 1, "{marker}");
                assert!(
                    preview.html.contains(">A</p>")
                        && preview.html.contains("B")
                        && preview.html.contains("C")
                );
            }
        }
    }

    #[test]
    fn page_flow_compares_visible_fields_and_defers_hidden_settings() {
        let source = "<!-- k page_number:bottom-center page_header_left:Title page_header_border_size:1pt -->\nA\n\
            <!-- k page_header_border_size:1.00pt page_header_font_size:10pt page_number_font_size:10.0pt page_number_color:#666666 page_number_margin_right:3mm page_number_start:7 -->\nB\n\
            <!-- k page_number:hide -->\nC\n\
            <!-- k page_number_color:red page_number_font_size:9pt page_footer_font_size:8pt -->\nD\n\
            <!-- k page_number:show page_footer_center:Footer -->\nE\n\
            <!-- k page_number_reset:true -->\nF";
        let pages = render_markdown_preview(source).pages;
        assert_eq!(pages.len(), 4);
        assert!(pages[0].html.contains(">B</p>"));
        assert_eq!(pages[0].page_number_config.start, 1);
        assert!(pages[1].html.contains(">D</p>"));
        assert_eq!(pages[2].page_number_config.color, "red");
        assert_eq!(pages[2].page_number_config.font_size.as_str(), "9pt");
        assert_eq!(
            pages[2].page_chrome_config.footer.font_size.as_deref(),
            Some("8pt")
        );
        assert!(pages[3].page_number_config.reset);
        assert_eq!(pages[3].page_number_config.start, 7);
    }

    #[test]
    fn page_flow_ignores_empty_scopes_and_coalesces_matching_neighbors() {
        for field in [
            "page_size:A5",
            "page_direction:horizontal",
            "page_margin:9mm",
            "page_font_size:12pt",
            "page_header_left:Title",
            "page_footer_right:Note",
            "page_number:show",
        ] {
            let source = format!("A\n<!-- k {{ {field} -->\n<!-- note -->\n<!-- }} -->\nB");
            assert_eq!(render_markdown_preview(&source).pages.len(), 1, "{field}");
            let source = format!(
                "<!-- k {{ {field} -->\nA\n<!-- }} -->\n<!-- k {{ {field} -->\nB\n<!-- }} -->"
            );
            assert_eq!(render_markdown_preview(&source).pages.len(), 1, "{field}");
        }
        let preview = render_markdown_preview(
            "A\n<!-- k { page_number_reset:true -->\n<!-- } -->\nB\n<!-- --- -->\nC",
        );
        assert_eq!(preview.pages.len(), 2);
        assert!(preview.pages.iter().all(|p| !p.page_number_config.reset));
    }

    #[test]
    fn page_flow_tracks_typography_inside_a_single_markdown_list() {
        let preview = render_markdown_preview(
            "- First\n<!-- k { page_font_size:18pt -->\n- Second\n<!-- } -->\n- Third",
        );
        assert_eq!(preview.pages.len(), 1);
        assert_eq!(preview.html.matches("<ul").count(), 1);
        assert_eq!(preview.html.matches("--kmark-paper-size:18pt").count(), 1);
        let item = preview.html.split("<li").nth(2).unwrap();
        assert!(item.contains("--kmark-paper-size:18pt"));
    }

    #[test]
    fn page_flow_uses_resolved_chrome_defaults_and_keeps_dormant_styles() {
        let preview = render_markdown_preview(
            "<!-- k page_header_left:Title -->\nA\n\
             <!-- k page_header_font_family:\"BIZ UDPGothic\" page_header_font_size:10.00pt -->\nB\n\
             <!-- k page_header:false page_header_font_size:16pt -->\nC\n\
             <!-- k page_header_right:Visible -->\nD"
        );
        assert_eq!(preview.pages.len(), 3);
        assert_eq!(
            preview.pages[2]
                .page_chrome_config
                .header
                .font_size
                .as_deref(),
            Some("16pt")
        );
    }

    #[test]
    fn page_flow_keeps_effective_page_changes_and_explicit_breaks() {
        for field in [
            "page_size:A5",
            "page_direction:horizontal",
            "page_margin:9mm",
            "page_header_left:Title",
            "page_footer_right:Note",
            "page_number:show",
        ] {
            let source = format!("A\n<!-- k {{ {field} -->\nB\n<!-- }} -->\nC");
            assert_eq!(render_markdown_preview(&source).pages.len(), 3, "{field}");
        }
        let source = "A\n<!-- k { page_font_size:14pt -->\nB\n<!-- --- -->\nC\n<!-- } -->\nD\n<!-- --- -->\nE";
        let preview = render_markdown_preview(source);
        assert_eq!(preview.source_section_page_ranges, [0..1, 1..2, 2..3]);
        assert_eq!(preview.pages[1].text_style.font_size.as_str(), "14pt");
        assert!(preview.pages[1]
            .html
            .contains("data-source-line-start=\"6\""));
        assert_eq!(preview.pages[2].text_style.font_size.as_str(), "10.5pt");
    }

    #[test]
    fn applies_standalone_page_font_size_to_following_pages() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_font_size:12pt -->\n\
             \n\
             # First\n\
             <!-- --- -->\n\
             # Second",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        for page in &rendered_preview.pages {
            assert_eq!(page.text_style.font_size.as_str(), "12pt");
        }
    }

    #[test]
    fn applies_standalone_page_font_families_to_following_pages() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_font_family:\"游ゴシック\" page_heading_font_family:\"Noto Serif JP\" -->\n\
             # First\n\
             <!-- --- -->\n\
             # Second",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        for page in &rendered_preview.pages {
            assert_eq!(page.text_style.font_family.as_str(), "游ゴシック");
            assert_eq!(
                page.text_style.heading_font_family.as_str(),
                "Noto Serif JP"
            );
        }
    }

    #[test]
    fn leaves_page_heading_font_family_empty_to_inherit_body_font() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark page_font_family:\"Yu Gothic\" -->\n# First");

        assert_eq!(
            rendered_preview.pages[0].text_style.font_family.as_str(),
            "Yu Gothic"
        );
        assert_eq!(
            rendered_preview.pages[0]
                .text_style
                .heading_font_family
                .as_str(),
            ""
        );
    }

    #[test]
    fn keeps_block_font_family_out_of_page_directives() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark font_family:\"Yu Gothic\" -->\nBody");

        assert_eq!(
            rendered_preview.pages[0].text_style.font_family.as_str(),
            "BIZ UDPGothic"
        );
        assert_eq!(
            rendered_preview.pages[0]
                .text_style
                .heading_font_family
                .as_str(),
            ""
        );
        assert!(rendered_preview.html.contains("font-family:Yu Gothic"));
    }

    #[test]
    fn applies_page_number_config_from_scope() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_number:bottom-right page_number_format:\"Page {page} / {total}\" page_number_reset:true page_number_start:3 page_number_style:lower-roman page_number_font_size:9pt page_number_color:#666 page_number_margin_bottom:6mm page_number_margin_right:10mm -->\n\
             # Body",
        );
        let page_number = &rendered_preview.pages[0].page_number_config;

        assert_eq!(page_number.position, PageNumberPosition::BottomRight);
        assert_eq!(page_number.format, "Page {page} / {total}");
        assert_eq!(page_number.start, 3);
        assert!(page_number.reset);
        assert!(page_number.count);
        assert!(page_number.visible);
        assert_eq!(page_number.style, PageNumberStyle::LowerRoman);
        assert_eq!(page_number.font_size.as_str(), "9pt");
        assert_eq!(page_number.color, "#666");
        assert_eq!(page_number.margin_bottom.as_str(), "6mm");
        assert_eq!(page_number.margin_right.as_str(), "10mm");
    }

    #[test]
    fn enables_page_header_from_center_text_without_explicit_flag() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark page_header_center:\"社外秘\" -->\n# Body");
        let header = &rendered_preview.pages[0].page_chrome_config.header;

        assert!(header.enabled);
        assert_eq!(header.left.as_deref(), None);
        assert_eq!(header.center.as_deref(), Some("社外秘"));
        assert_eq!(header.right.as_deref(), None);
    }

    #[test]
    fn ignores_regular_html_comments_before_page_directives_when_splitting_pages() {
        let rendered_preview = render_markdown_preview(
            "<!-- header -->\n\
             <!-- kmark page_header_right:\"Secret\" page_font_size:9pt -->\n\
             # Body",
        );

        assert_eq!(rendered_preview.pages.len(), 1);
        assert_eq!(
            rendered_preview.pages[0].html,
            "<h1 data-source-line-start=\"2\" data-source-line-end=\"2\" id=\"body\">Body</h1>"
        );
        assert_eq!(
            rendered_preview.pages[0]
                .page_chrome_config
                .header
                .right
                .as_deref(),
            Some("Secret")
        );
        assert_eq!(
            rendered_preview.pages[0].text_style.font_size.as_str(),
            "9pt"
        );
    }

    #[test]
    fn applies_page_header_and_footer_slots() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_header_left:\"HL\" page_header_center:\"HC\" page_header_right:\"HR\" page_footer_left:\"FL\" page_footer_center:\"FC\" page_footer_right:\"FR\" -->\n# Body",
        );
        let chrome = &rendered_preview.pages[0].page_chrome_config;

        assert!(chrome.header.enabled);
        assert_eq!(chrome.header.left.as_deref(), Some("HL"));
        assert_eq!(chrome.header.center.as_deref(), Some("HC"));
        assert_eq!(chrome.header.right.as_deref(), Some("HR"));
        assert!(chrome.footer.enabled);
        assert_eq!(chrome.footer.left.as_deref(), Some("FL"));
        assert_eq!(chrome.footer.center.as_deref(), Some("FC"));
        assert_eq!(chrome.footer.right.as_deref(), Some("FR"));
    }

    #[test]
    fn applies_page_chrome_opacity_and_margin_offsets() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_header_center:\"Header\" page_header_opacity:0.45 page_header_offset:5mm page_footer_right:\"Footer\" page_footer_opacity:0.7 page_footer_offset:6mm -->\n# Body",
        );
        let chrome = &rendered_preview.pages[0].page_chrome_config;

        assert_eq!(chrome.header.opacity.as_str(), "0.45");
        assert_eq!(
            chrome.header.offset.as_ref().map(CssLength::as_str),
            Some("5mm")
        );
        assert_eq!(chrome.footer.opacity.as_str(), "0.7");
        assert_eq!(
            chrome.footer.offset.as_ref().map(CssLength::as_str),
            Some("6mm")
        );
    }

    #[test]
    fn applies_page_chrome_border_and_font_styles() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_header_center:\"Header\" page_header_border_size:1px page_header_border_color:#999 page_header_border_style:dashed page_header_font_size:9pt page_header_font_family:\"Yu Gothic\" page_header_font_color:#333 page_header_padding:1mm 2mm page_footer_right:\"Footer\" page_footer_border_size:2px page_footer_border_color:red page_footer_border_style:double page_footer_font_size:8pt page_footer_font_family:\"Noto Sans\" page_footer_font_color:blue page_footer_padding:0.2em 0.6em -->\n# Body",
        );
        let chrome = &rendered_preview.pages[0].page_chrome_config;

        assert_eq!(chrome.header.border_size.as_deref(), Some("1px"));
        assert_eq!(chrome.header.border_color.as_deref(), Some("#999"));
        assert_eq!(chrome.header.border_style.as_deref(), Some("dashed"));
        assert_eq!(chrome.header.font_size.as_deref(), Some("9pt"));
        assert_eq!(chrome.header.font_family.as_deref(), Some("Yu Gothic"));
        assert_eq!(chrome.header.font_color.as_deref(), Some("#333"));
        assert_eq!(chrome.header.padding.as_deref(), Some("1mm 2mm"));
        assert_eq!(chrome.footer.border_size.as_deref(), Some("2px"));
        assert_eq!(chrome.footer.border_color.as_deref(), Some("red"));
        assert_eq!(chrome.footer.border_style.as_deref(), Some("double"));
        assert_eq!(chrome.footer.font_size.as_deref(), Some("8pt"));
        assert_eq!(chrome.footer.font_family.as_deref(), Some("Noto Sans"));
        assert_eq!(chrome.footer.font_color.as_deref(), Some("blue"));
        assert_eq!(chrome.footer.padding.as_deref(), Some("0.2em 0.6em"));
    }

    #[test]
    fn ignores_invalid_page_chrome_opacity_and_margin_offsets() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_header_center:\"Header\" page_header_opacity:2 page_header_offset:auto page_footer_right:\"Footer\" page_footer_opacity:-1 page_footer_offset:none -->\n# Body",
        );
        let chrome = &rendered_preview.pages[0].page_chrome_config;

        assert_eq!(chrome.header.opacity.as_str(), "1");
        assert_eq!(chrome.header.offset.as_ref().map(CssLength::as_str), None);
        assert_eq!(chrome.footer.opacity.as_str(), "1");
        assert_eq!(chrome.footer.offset.as_ref().map(CssLength::as_str), None);
    }

    #[test]
    fn limits_page_chrome_to_kmark_scope() {
        let rendered_preview = render_markdown_preview(
            "# Before\n\
             <!-- --- -->\n\
             <!-- kmark page_header_center:\"Scoped\" -->\n\
             <!-- kmark page_footer_right:\"Internal\" -->\n\
             <!-- kmark { -->\n\
             # Inside\n\
             <!-- kmark } -->\n\
             <!-- --- -->\n\
             # After",
        );

        assert_eq!(rendered_preview.pages.len(), 3);
        assert!(!rendered_preview.pages[0].page_chrome_config.header.enabled);
        assert_eq!(
            rendered_preview.pages[1]
                .page_chrome_config
                .header
                .center
                .as_deref(),
            Some("Scoped")
        );
        assert_eq!(
            rendered_preview.pages[1]
                .page_chrome_config
                .footer
                .right
                .as_deref(),
            Some("Internal")
        );
        assert!(!rendered_preview.pages[2].page_chrome_config.header.enabled);
        assert!(!rendered_preview.pages[2].page_chrome_config.footer.enabled);
    }

    #[test]
    fn restores_outer_page_header_after_nested_scope() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_header_center:\"共通\" -->\n\
             <!-- kmark { -->\n\
             # Outer\n\
             <!-- --- -->\n\
             <!-- kmark page_header_center:\"補足\" -->\n\
             <!-- kmark { -->\n\
             # Inner\n\
             <!-- kmark } -->\n\
             <!-- --- -->\n\
             # Outer Again\n\
             <!-- kmark } -->",
        );

        assert_eq!(rendered_preview.pages.len(), 3);
        assert_eq!(
            rendered_preview.pages[0]
                .page_chrome_config
                .header
                .center
                .as_deref(),
            Some("共通")
        );
        assert_eq!(
            rendered_preview.pages[1]
                .page_chrome_config
                .header
                .center
                .as_deref(),
            Some("補足")
        );
        assert_eq!(
            rendered_preview.pages[2]
                .page_chrome_config
                .header
                .center
                .as_deref(),
            Some("共通")
        );
    }

    #[test]
    fn page_header_and_footer_false_clear_previous_slots() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_header_center:\"Secret\" page_footer_right:\"Hidden\" -->\n\
             # First\n\
             <!-- --- -->\n\
             <!-- kmark page_header:false page_footer:false -->\n\
             # Second",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        assert!(rendered_preview.pages[0].page_chrome_config.header.enabled);
        assert!(rendered_preview.pages[0].page_chrome_config.footer.enabled);
        assert!(!rendered_preview.pages[1].page_chrome_config.header.enabled);
        assert_eq!(
            rendered_preview.pages[1]
                .page_chrome_config
                .header
                .center
                .as_deref(),
            None
        );
        assert!(!rendered_preview.pages[1].page_chrome_config.footer.enabled);
        assert_eq!(
            rendered_preview.pages[1]
                .page_chrome_config
                .footer
                .right
                .as_deref(),
            None
        );
    }

    #[test]
    fn keeps_page_number_config_independent_from_page_chrome() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_number:bottom-center page_header_center:\"Secret\" -->\n# Body",
        );
        let page = &rendered_preview.pages[0];

        assert_eq!(
            page.page_number_config.position,
            PageNumberPosition::BottomCenter
        );
        assert_eq!(
            page.page_chrome_config.header.center.as_deref(),
            Some("Secret")
        );
    }

    #[test]
    fn ignores_page_chrome_keys_inside_ordinary_multiline_html_comments() {
        let rendered_preview = render_markdown_preview(
            "<!-- note kmark page_header_center:\"Hidden\"\n\
             -->\n\
             # Body",
        );
        let header = &rendered_preview.pages[0].page_chrome_config.header;

        assert!(!header.enabled);
        assert_eq!(header.center.as_deref(), None);
    }

    #[test]
    fn applies_standalone_page_number_font_size_to_following_pages() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_number:show page_number_format:\"{page}\" page_number_font_size:12pt -->\n\
             \n\
             # First\n\
             <!-- --- -->\n\
             # Second",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        for page in &rendered_preview.pages {
            assert_eq!(
                page.page_number_config.position,
                PageNumberPosition::BottomCenter
            );
            assert!(page.page_number_config.visible);
            assert_eq!(page.page_number_config.font_size.as_str(), "12pt");
            assert_eq!(page.text_style.font_size.as_str(), "10.5pt");
        }
    }

    #[test]
    fn keeps_page_number_font_size_separate_from_page_font_size() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_number:show page_font_size:16pt page_number_font_size:8pt -->\n\
             # Body",
        );
        let page = &rendered_preview.pages[0];

        assert_eq!(page.text_style.font_size.as_str(), "16pt");
        assert_eq!(page.page_number_config.font_size.as_str(), "8pt");
    }

    #[test]
    fn keeps_page_number_font_size_across_hide_and_show() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_number:show page_number_font_size:10pt -->\n\
             # First\n\
             <!-- --- -->\n\
             <!-- kmark page_number:hide -->\n\
             # Second\n\
             <!-- --- -->\n\
             <!-- kmark page_number:show -->\n\
             # Third",
        );

        assert_eq!(rendered_preview.pages.len(), 3);
        assert!(rendered_preview.pages[0].page_number_config.visible);
        assert_eq!(
            rendered_preview.pages[0]
                .page_number_config
                .font_size
                .as_str(),
            "10pt"
        );
        assert!(!rendered_preview.pages[1].page_number_config.visible);
        assert_eq!(
            rendered_preview.pages[1]
                .page_number_config
                .font_size
                .as_str(),
            "10pt"
        );
        assert_eq!(
            rendered_preview.pages[1].page_number_config.position,
            PageNumberPosition::BottomCenter
        );
        assert!(rendered_preview.pages[2].page_number_config.visible);
        assert_eq!(
            rendered_preview.pages[2]
                .page_number_config
                .font_size
                .as_str(),
            "10pt"
        );
        assert_eq!(
            rendered_preview.pages[2].page_number_config.position,
            PageNumberPosition::BottomCenter
        );
    }

    #[test]
    fn falls_back_to_default_for_invalid_page_number_font_size() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_number:show page_number_font_size:large -->\n# Body",
        );
        let page_number = &rendered_preview.pages[0].page_number_config;

        assert_eq!(page_number.position, PageNumberPosition::BottomCenter);
        assert_eq!(page_number.font_size.as_str(), "10pt");
    }

    #[test]
    fn ignores_kmark_names_after_first_physical_comment_line() {
        let rendered_preview = render_markdown_preview(
            "<!--\nkmark {\n\
             page_number:show\n\
             page_number_font_size:18pt\n\
             } -->\n\
             # Body",
        );
        let page_number = &rendered_preview.pages[0].page_number_config;

        assert_eq!(page_number.position, PageNumberPosition::None);
        assert_eq!(page_number.font_size.as_str(), "10pt");
    }

    #[test]
    fn applies_separated_page_directives_to_following_scope() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_size:A5 -->\n\
             <!-- kmark page_direction:horizontal -->\n\
             <!-- kmark page_width:120mm -->\n\
             <!-- kmark page_height:90mm -->\n\
             <!-- kmark page_margin:12mm -->\n\
             <!-- kmark page_margin_left:7mm -->\n\
             <!-- kmark page_font_size:9pt -->\n\
             <!-- kmark page_number:bottom-center -->\n\
             <!-- kmark page_number_format:\"Page {page}\" -->\n\
             <!-- kmark page_number_reset:true -->\n\
             <!-- kmark page_number_start:4 -->\n\
             <!-- kmark page_number_count:false -->\n\
             <!-- kmark page_number_visible:false -->\n\
             <!-- kmark page_number_style:upper-alpha -->\n\
             <!-- kmark page_number_font_size:8pt -->\n\
             <!-- kmark page_number_color:\"#777\" -->\n\
             <!-- kmark page_number_margin_top:3mm -->\n\
             <!-- kmark page_number_margin_bottom:4mm -->\n\
             <!-- kmark page_number_margin_left:5mm -->\n\
             <!-- kmark page_number_margin_right:6mm -->\n\
             <!-- kmark { -->\n\
             # Body",
        );
        let page = &rendered_preview.pages[0];
        let page_number = &page.page_number_config;

        assert_eq!(page.page_style.width.as_str(), "120mm");
        assert_eq!(page.page_style.height.as_str(), "90mm");
        assert_eq!(page.page_style.margin_top.as_str(), "12mm");
        assert_eq!(page.page_style.margin_left.as_str(), "7mm");
        assert_eq!(page.text_style.font_size.as_str(), "9pt");
        assert_eq!(page_number.position, PageNumberPosition::BottomCenter);
        assert_eq!(page_number.format, "Page {page}");
        assert_eq!(page_number.start, 4);
        assert!(page_number.reset);
        assert!(!page_number.count);
        assert!(!page_number.visible);
        assert_eq!(page_number.style, PageNumberStyle::UpperAlpha);
        assert_eq!(page_number.font_size.as_str(), "8pt");
        assert_eq!(page_number.color, "#777");
        assert_eq!(page_number.margin_top.as_str(), "3mm");
        assert_eq!(page_number.margin_bottom.as_str(), "4mm");
        assert_eq!(page_number.margin_left.as_str(), "5mm");
        assert_eq!(page_number.margin_right.as_str(), "6mm");
    }

    #[test]
    fn keeps_page_number_reset_only_on_scope_start_segment() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_number:bottom-center page_number_reset:true -->\n\
             # First\n\
             <!-- --- -->\n\
             # Second",
        );

        assert!(rendered_preview.pages[0].page_number_config.reset);
        assert!(!rendered_preview.pages[1].page_number_config.reset);
    }

    #[test]
    fn keeps_separated_scope_block_params_across_page_breaks() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:200 -->\n\
             <!-- kmark layout:column padding:8px -->\n\
             <!-- kmark { -->\n\
             ![](a.png)\n\
             <!-- --- -->\n\
             ![](b.png)\n\
             <!-- kmark } -->",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        for page in &rendered_preview.pages {
            assert_eq!(page.html.matches("padding:8px").count(), 1);
            assert!(!page.html.contains("<img style=\"width:200px;"));
            assert!(page.html.contains("width:200px;"));
        }
    }

    #[test]
    fn does_not_split_nested_layout_scopes_when_document_header_scope_is_prefixed() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { -->\n\
             # Previous\n\
             <!-- --- -->\n\
             <!-- kmark { layout:row -->\n\
             <!-- kmark { layout:column margin:1px -->\n\
             #### Synthetic section Alpha\n\
             ![h:210](alpha.jpeg)\n\
             <!-- kmark } -->\n\
             <!-- kmark { layout:column margin:1px -->\n\
             #### Synthetic section Beta\n\
             ![h:210](beta.jpeg)\n\
             <!-- kmark } -->\n\
             <!-- kmark } -->",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        assert_eq!(
            rendered_preview.pages[1]
                .html
                .matches("display:flex;flex-direction:row;")
                .count(),
            1
        );
        assert_eq!(
            rendered_preview.pages[1]
                .html
                .matches("display:flex;flex-direction:column;")
                .count(),
            2
        );
        assert!(rendered_preview.pages[1]
            .html
            .contains("Synthetic section Alpha"));
        assert!(rendered_preview.pages[1]
            .html
            .contains("Synthetic section Beta"));
    }

    #[test]
    fn splits_pages_when_scope_page_style_starts_and_ends() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_size:A4 page_direction:vertical page_font_size:11pt -->\n\
             # Normal\n\
             <!-- kmark { page_direction:horizontal page_font_size:9pt layout:column align:center -->\n\
             # Wide\n\
             <!-- kmark } -->\n\
             # Back",
        );

        assert_eq!(rendered_preview.pages.len(), 3);
        assert_eq!(rendered_preview.pages[0].page_style.width.as_str(), "210mm");
        assert_eq!(rendered_preview.pages[1].page_style.width.as_str(), "297mm");
        assert_eq!(
            rendered_preview.pages[1].page_style.height.as_str(),
            "210mm"
        );
        assert_eq!(
            rendered_preview.pages[1].text_style.font_size.as_str(),
            "9pt"
        );
        assert!(rendered_preview.pages[1].html.contains("text-align:center"));
        assert_eq!(rendered_preview.pages[2].page_style.width.as_str(), "210mm");
        assert_eq!(
            rendered_preview.pages[2].text_style.font_size.as_str(),
            "11pt"
        );
    }

    #[test]
    fn keeps_scope_page_style_and_block_decoration_across_explicit_page_break() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_direction:horizontal page_font_size:9pt layout:column align:center -->\n\
             # Wide 1\n\
             <!-- --- -->\n\
             # Wide 2\n\
             <!-- kmark } -->",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        for page in &rendered_preview.pages {
            assert_eq!(page.page_style.width.as_str(), "297mm");
            assert_eq!(page.page_style.height.as_str(), "210mm");
            assert_eq!(page.text_style.font_size.as_str(), "9pt");
            assert!(page.html.contains("text-align:center"));
        }
    }

    #[test]
    fn ignores_legacy_page_scope_comments_as_page_settings() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_scope:page page_width:297mm page_height:210mm font_size:10pt -->\n\
             # Legacy",
        );

        assert_eq!(rendered_preview.pages.len(), 1);
        assert_eq!(rendered_preview.pages[0].page_style.width.as_str(), "210mm");
        assert_eq!(
            rendered_preview.pages[0].page_style.height.as_str(),
            "297mm"
        );
        assert_eq!(
            rendered_preview.pages[0].text_style.font_size.as_str(),
            "10.5pt"
        );
    }

    #[test]
    fn escapes_html_and_uses_commonmark_code_block_output() {
        let rendered_preview = render_markdown_preview("```rust\n<script>alert(1)</script>\n```");

        assert_eq!(
            rendered_preview.html,
            "<pre data-source-line-start=\"0\" data-source-line-end=\"2\"><code class=\"language-rust\">&lt;script&gt;alert(1)&lt;/script&gt;\n</code></pre>"
        );
    }

    #[test]
    fn code_blocks_preserve_literal_backslash_n_while_prose_uses_hard_breaks() {
        for block in [
            "```js\nlet x = \"a\\nb\";\n```",
            "~~~unknown\nlet x = \"a\\nb\";\n~~~",
            "    let x = \"a\\nb\";",
        ] {
            let preview = render_markdown_preview(&format!("{block}\n\nline\\nbreak"));
            assert!(
                preview
                    .html
                    .contains("let x = &quot;a\\nb&quot;;\n</code></pre>"),
                "{}",
                preview.html
            );
            assert!(preview.html.contains("line<br />\nbreak"));
        }
    }

    #[test]
    fn renders_mermaid_code_block_placeholders_with_escaped_source() {
        let rendered_preview = render_markdown_preview(
            "```MERMAID title=\"sample\"\nflowchart TD\n  A[\"<script>\"] --> B\n```",
        );

        assert_eq!(
            rendered_preview.html,
            "<div id=\"kmark-mermaid-1\" class=\"kmark-mermaid-block kmark-generated-svg-block\" data-kmark-generated-svg-engine=\"mermaid\" data-kmark-generated-svg-index=\"1\" data-kmark-mermaid-index=\"1\" data-kmark-mermaid-state=\"pending\" data-source-line-start=\"0\" data-source-line-end=\"3\"><div class=\"kmark-mermaid-rendered kmark-generated-svg-rendered\" aria-live=\"polite\"></div><details class=\"kmark-mermaid-source kmark-generated-svg-source\" hidden><summary>source</summary><pre><code>flowchart TD\n  A[&quot;&lt;script&gt;&quot;] --&gt; B\n</code></pre></details></div>"
        );
    }

    #[test]
    fn renders_plantuml_and_dot_fences_as_generated_svg_placeholders() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:200 pos:top_right -->\n```PlantUML title=sample\n@startuml\nAlice -> Bob: <unsafe>\n@enduml\n```\n\n```puml\n@startuml\n@enduml\n```",
        );

        assert!(rendered_preview.html.contains("class=\"kmark-generated-svg-block kmark-persistent-generated-svg-block kmark-plantuml-block kmark-persistent-generated-svg-block--image-params\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-generated-svg-style=\"width:200px;height:auto;\""));
        assert!(!rendered_preview
            .html
            .contains("data-kmark-generated-svg-position"));
        assert!(!rendered_preview
            .html
            .contains("data-kmark-generated-svg-align"));
        assert!(rendered_preview
            .html
            .contains("Alice -&gt; Bob: &lt;unsafe&gt;"));
        assert!(rendered_preview
            .html
            .contains("<code class=\"language-puml\">"));

        let dot_preview = render_markdown_preview(
            "<!-- kmark w:180 -->\n```DOT title=sample\ndigraph G {\n  A -> B [label=\"<unsafe>\"]\n}\n```\n\n```graphviz\ndigraph G {}\n```",
        );
        assert!(dot_preview.html.contains("class=\"kmark-generated-svg-block kmark-persistent-generated-svg-block kmark-dot-block kmark-persistent-generated-svg-block--image-params\""));
        assert!(dot_preview
            .html
            .contains("data-kmark-generated-svg-engine=\"dot\""));
        assert!(dot_preview
            .html
            .contains("data-kmark-generated-svg-style=\"width:180px;height:auto;\""));
        assert!(!dot_preview.html.contains("data-kmark-generated-svg-align"));
        assert!(dot_preview
            .html
            .contains("A -&gt; B [label=&quot;&lt;unsafe&gt;&quot;]"));
        assert!(dot_preview
            .html
            .contains("<code class=\"language-graphviz\">"));
    }

    #[test]
    fn preserves_leading_colons_in_generated_diagram_sources() {
        for (language, source, expected) in [
            (
                "plantuml",
                "@startuml\nstart\n:Receive request;\n@enduml",
                ":Receive request;",
            ),
            ("mermaid", "flowchart TD\n:literal label", ":literal label"),
        ] {
            let rendered_preview =
                render_markdown_preview(&format!("```{language}\n{source}\n```"));

            assert!(rendered_preview.html.contains(expected));
            assert!(!rendered_preview
                .html
                .contains(ESCAPED_DEFINITION_MARKER_COLON));
        }
    }

    #[test]
    fn applies_single_kmark_box_and_layout_params_to_mermaid_blocks() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:200 h:120 radius:4px font_size:20pt color:red -->\n\
             ```mermaid\nflowchart TD\n  A --> B\n```",
        );

        assert!(rendered_preview
            .html
            .contains("class=\"kmark-mermaid-block kmark-mermaid-block--image-params kmark-generated-svg-block\""));
        assert!(rendered_preview.html.contains(
            "data-kmark-mermaid-svg-style=\"width:200px;height:120px;border-radius:4px;overflow:hidden;\""
        ));
        assert!(!rendered_preview.html.contains("font-size:20pt"));
        assert!(!rendered_preview.html.contains("color:red"));
    }

    #[test]
    fn applies_single_kmark_height_only_to_mermaid_blocks_without_table_display() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark h:100 -->\n\
             ```mermaid\nflowchart TD\n  A --> B\n```",
        );

        assert!(rendered_preview
            .html
            .contains("class=\"kmark-mermaid-block kmark-mermaid-block--image-params kmark-generated-svg-block\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-svg-style=\"height:100px;width:auto;\""));
        assert!(!rendered_preview.html.contains(" style=\"height:100px"));
    }

    #[test]
    fn keeps_plantuml_aspect_ratio_for_one_axis_size_and_page_fit_contain() {
        let fixed_height_preview = render_markdown_preview(
            "<!-- kmark h:300 -->\n\
             ```plantuml\n\
             @startuml\n\
             Alice -> Bob\n\
             @enduml\n\
             ```",
        );
        assert!(fixed_height_preview
            .html
            .contains("data-kmark-generated-svg-style=\"height:300px;width:auto;\""));

        let page_fit_preview = render_markdown_preview(
            "<!-- kmark h:page_fit_contain -->\n\
             ```plantuml\n\
             @startuml\n\
             Alice -> Bob\n\
             @enduml\n\
             ```",
        );

        assert!(page_fit_preview.html.contains(
            "data-kmark-generated-svg-style=\"max-height:var(--kmark-page-fit-height,none);height:var(--kmark-page-fit-contain-height,auto);display:block;object-fit:contain;box-sizing:border-box;margin:0;width:auto;\""
        ));
        assert!(page_fit_preview
            .html
            .contains("data-kmark-generated-svg-page-fit=\"contain\""));
    }

    #[test]
    fn applies_scoped_kmark_box_params_to_mermaid_blocks() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { w:180 border_size:2px bg:#fff0f0 -->\n\
             ```mermaid\nflowchart TD\n  A --> B\n```\n\
             <!-- kmark } -->",
        );

        assert!(rendered_preview
            .html
            .contains("class=\"kmark-mermaid-block kmark-mermaid-block--image-params kmark-generated-svg-block\""));
        assert!(rendered_preview.html.contains(
            "data-kmark-mermaid-svg-style=\"width:180px;border-width:2px;border-style:solid;background:#fff0f0;height:auto;\""
        ));
    }

    #[test]
    fn applies_kmark_preset_params_to_mermaid_blocks() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark define:diagram w:160 h:90 shadow:sm -->\n\
             <!-- kmark use:diagram -->\n\
             ```mermaid\nflowchart TD\n  A --> B\n```",
        );

        assert!(rendered_preview
            .html
            .contains("class=\"kmark-mermaid-block kmark-mermaid-block--image-params kmark-generated-svg-block\""));
        assert!(rendered_preview.html.contains(
            "data-kmark-mermaid-svg-style=\"width:160px;height:90px;box-shadow:0 1px 3px #0002;\""
        ));
    }

    #[test]
    fn emits_all_image_visual_params_for_mermaid_svg() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:40mm h:12mm pos:top_right border_size:2px border_color:#123456 border_style:dashed radius:4px bg:#fff0f0 opacity:0.8 rotate:-10 shadow:sm margin:2mm padding:2mm 4mm -->\n\
             ```mermaid\nflowchart TD\n  A --> B\n```",
        );

        assert!(rendered_preview
            .html
            .contains("class=\"kmark-mermaid-block kmark-mermaid-block--image-params kmark-generated-svg-block\""));
        assert!(rendered_preview.html.contains(
            "data-kmark-mermaid-svg-style=\"width:40mm;height:12mm;border-width:2px;border-style:dashed;border-color:#123456;border-radius:4px;background:#fff0f0;opacity:0.8;transform:rotate(-10deg);box-shadow:0 1px 3px #0002;margin:2mm;padding:2mm 4mm;transform-box:border-box;transform-origin:center;overflow:hidden;\""
        ));
        assert!(!rendered_preview
            .html
            .contains("data-kmark-mermaid-position"));
        assert!(!rendered_preview.html.contains("data-kmark-mermaid-align"));
        assert!(!rendered_preview
            .html
            .contains(" style=\"width:40mm;height:12mm"));
    }

    #[test]
    fn emits_page_fit_contain_params_for_mermaid_svg() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:page_fit_contain h:page_fit_contain pos:bottom_left margin:auto -->\n\
             ```mermaid\nflowchart TD\n  A --> B\n```",
        );

        assert!(rendered_preview.html.contains(
            "data-kmark-mermaid-svg-style=\"max-width:var(--kmark-page-fit-width,100%);width:var(--kmark-page-fit-contain-width,auto);max-height:var(--kmark-page-fit-height,none);height:var(--kmark-page-fit-contain-height,auto);display:block;object-fit:contain;margin:auto;box-sizing:border-box;\""
        ));
        assert!(!rendered_preview
            .html
            .contains("data-kmark-mermaid-position"));
    }

    #[test]
    fn applies_kmark_mermaid_params_to_mermaid_blocks() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark mermaid_font_size:10 mermaid_gantt_font_size:11 mermaid_gantt_section_font_size:12 mermaid_gantt_auto_bar_size:true mermaid_gantt_bar_height:40 mermaid_gantt_bar_gap:auto mermaid_gantt_text_line_height:1.25 mermaid_gantt_bar_padding_y:4 mermaid_gantt_min_bar_height:20 mermaid_gantt_max_bar_height:56 mermaid_theme:gantt_clean mermaid_background:transparent mermaid_init_merge:kmark-first -->\n\
             ```mermaid\ngantt\n  title Plan\n```",
        );

        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-font-size=\"10px\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-font-size=\"11px\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-section-font-size=\"12px\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-auto-bar-size=\"true\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-bar-height=\"40\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-bar-gap=\"auto\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-text-line-height=\"1.25\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-bar-padding-y=\"4\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-min-bar-height=\"20\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-gantt-max-bar-height=\"56\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-theme-preset=\"gantt_clean\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-background=\"transparent\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-mermaid-init-merge=\"kmark-first\""));
    }

    #[test]
    fn detects_spaced_tilde_mermaid_fences_and_keeps_ids_unique_across_pages() {
        let rendered_preview = render_markdown_preview(
            "~~~ mermaid\nflowchart TD\n  A --> B\n~~~\n<!-- --- -->\n```mermaid\nflowchart TD\n  C --> D\n```",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        assert!(rendered_preview.pages[0]
            .html
            .contains("id=\"kmark-mermaid-1\""));
        assert!(rendered_preview.pages[1]
            .html
            .contains("id=\"kmark-mermaid-2\""));
    }

    #[test]
    fn renders_blockquotes_with_commonmark_soft_breaks() {
        let rendered_preview = render_markdown_preview("> quoted\n> *value*");

        assert_eq!(
            rendered_preview.html,
            "<blockquote data-source-line-start=\"0\" data-source-line-end=\"1\"><p data-source-line-start=\"0\" data-source-line-end=\"1\">quoted<br />\n<em>value</em></p></blockquote>"
        );
    }

    #[test]
    fn renders_definition_lists_with_multiple_items_and_inline_markup() {
        let rendered_preview = render_markdown_preview(
            "`GPIO`\n: General Purpose Input Output\n\n**重要項目**\n: 必ず確認する項目",
        );

        assert!(rendered_preview
            .html
            .contains("<dl data-source-line-start=\"0\""));
        assert!(rendered_preview.html.contains(
            "<dt data-source-line-start=\"0\" data-source-line-end=\"0\"><code>GPIO</code></dt>"
        ));
        assert!(rendered_preview
            .html
            .contains("<dd data-source-line-start=\""));
        assert!(rendered_preview
            .html
            .contains(">General Purpose Input Output</dd>"));
        assert!(rendered_preview
            .html
            .contains("<dt data-source-line-start=\"3\" data-source-line-end=\"3\"><strong>重要項目</strong></dt>"));
        assert!(rendered_preview.html.contains(
            "<dd data-source-line-start=\"4\" data-source-line-end=\"4\">必ず確認する項目</dd>"
        ));
    }

    #[test]
    fn renders_definition_lists_with_multiple_terms_definitions_and_nested_blocks() {
        let rendered_preview = render_markdown_preview(
            "GND\n0V\n: 回路の基準電位。\n: Common reference.\n\nUART\n: 特徴\n\n  - TX/RXを使う\n  - 非同期通信\n\n  ```c\n  uart_write(\"hello\");\n  ```",
        );

        assert!(rendered_preview
            .html
            .contains("<dt data-source-line-start=\"0\" data-source-line-end=\"0\">GND</dt>"));
        assert!(rendered_preview
            .html
            .contains("<dt data-source-line-start=\"1\" data-source-line-end=\"1\">0V</dt>"));
        assert!(rendered_preview.html.contains("回路の基準電位。"));
        assert!(rendered_preview.html.contains("Common reference."));
        assert!(rendered_preview
            .html
            .contains("<dt data-source-line-start=\"5\" data-source-line-end=\"5\">UART</dt>"));
        assert!(rendered_preview.html.contains("<ul>"));
        assert!(rendered_preview
            .html
            .contains("<pre data-source-line-start=\"11\""));
        assert!(rendered_preview
            .html
            .contains("<code class=\"language-c\">uart_write(&quot;hello&quot;);"));
    }

    #[test]
    fn renders_definition_lists_with_multiline_definition_content() {
        let rendered_preview = render_markdown_preview(
            "UART\n: 非同期シリアル通信。\n  TXとRXを使う。\n  クロック線は使わない。",
        );

        assert!(rendered_preview
            .html
            .contains("<dt data-source-line-start=\"0\" data-source-line-end=\"0\">UART</dt>"));
        assert!(rendered_preview.html.contains("非同期シリアル通信。"));
        assert!(rendered_preview.html.contains("TXとRXを使う。"));
        assert!(rendered_preview.html.contains("クロック線は使わない。"));
    }

    #[test]
    fn keeps_inline_colons_and_definition_markers_without_space_as_paragraphs() {
        let rendered_preview = render_markdown_preview(
            "GPIO: General Purpose Input Output\n\nGPIO\n:General Purpose Input Output",
        );

        assert!(!rendered_preview.html.contains("<dl"));
        assert!(rendered_preview
            .html
            .contains("<p data-source-line-start=\"0\" data-source-line-end=\"0\">GPIO: General Purpose Input Output</p>"));
        assert!(rendered_preview
            .html
            .contains("<p data-source-line-start=\"2\" data-source-line-end=\"3\">GPIO<br />\n:General Purpose Input Output</p>"));
    }

    #[test]
    fn renders_literal_line_break_escape_in_markdown_text() {
        let rendered_preview = render_markdown_preview("first\\nsecond");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">first<br />\nsecond</p>"
        );
    }

    #[test]
    fn keeps_literal_line_break_escape_inside_code_text() {
        let rendered_preview = render_markdown_preview("`first\\nsecond`");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\"><code>first\\nsecond</code></p>"
        );
    }

    #[test]
    fn renders_safe_html_line_breaks_without_enabling_other_html() {
        let rendered_preview = render_markdown_preview("first<br>second<br />third<BR/>fourth");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">first<br />\nsecond<br />\nthird<br />\nfourth</p>"
        );
    }

    #[test]
    fn renders_inline_math_as_mathml() {
        let rendered_preview = render_markdown_preview(r"速度は $v = \frac{dx}{dt}$ で表される。");

        assert!(rendered_preview.html.contains("class=\"math math-inline\""));
        assert!(rendered_preview
            .html
            .contains("<math xmlns=\"http://www.w3.org/1998/Math/MathML\" display=\"inline\">"));
        assert!(rendered_preview.html.contains("<mfrac>"));
        assert!(rendered_preview.html.contains("<mi>v</mi>"));
    }

    #[test]
    fn renders_display_matrix_math_as_mathml() {
        let rendered_preview =
            render_markdown_preview("$$\n\\begin{matrix}\n1 & 2 \\\\\n3 & 4\n\\end{matrix}\n$$");

        assert!(rendered_preview
            .html
            .contains("class=\"math math-display\""));
        assert!(rendered_preview.html.contains("<mtable>"));
        assert!(rendered_preview.html.contains("<mtd><mn>1</mn></mtd>"));
        assert!(rendered_preview.html.contains("<mtd><mn>4</mn></mtd>"));
    }

    #[test]
    fn keeps_markdown_syntax_literal_inside_math() {
        let rendered_preview = render_markdown_preview(r"$**x** + y$");

        assert!(rendered_preview.html.contains("class=\"math math-inline\""));
        assert!(!rendered_preview.html.contains("<strong>"));
        assert!(rendered_preview
            .html
            .contains("<mo>*</mo><mo>*</mo><mi>x</mi>"));
    }

    #[test]
    fn keeps_math_delimiters_literal_inside_code() {
        let rendered_preview = render_markdown_preview("`$x + y$`\n\n```text\n$E = mc^2$\n```");

        assert!(rendered_preview.html.contains("<code>$x + y$</code>"));
        assert!(rendered_preview.html.contains("$E = mc^2$"));
        assert!(!rendered_preview.html.contains("class=\"math math-inline\""));
    }

    #[test]
    fn keeps_unclosed_math_delimiters_as_text() {
        let rendered_preview = render_markdown_preview("$abc\n\n$$\nx + y");

        assert!(rendered_preview.html.contains("$abc"));
        assert!(rendered_preview.html.contains("$$"));
        assert!(!rendered_preview.html.contains("class=\"math"));
    }

    #[test]
    fn renders_invalid_math_as_local_error() {
        let rendered_preview = render_markdown_preview(r"ok $a+b$ bad $\frac{1}$ after");

        assert!(rendered_preview.html.contains("class=\"math math-inline\""));
        assert!(rendered_preview.html.contains("math-error"));
        assert!(rendered_preview.html.contains(r"\frac{1}"));
        assert!(rendered_preview.html.contains(" after"));
    }

    #[test]
    fn keeps_escaped_dollar_as_text() {
        let rendered_preview = render_markdown_preview(r"価格は \$100 です。");

        assert!(rendered_preview.html.contains("価格は $100 です。"));
        assert!(!rendered_preview.html.contains("class=\"math"));
    }

    #[test]
    fn renders_callout_with_default_title() {
        let rendered_preview = render_markdown_preview("> [!NOTE]\n> これは補足です。");

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-callout kmark-callout--note\" data-callout-type=\"note\" data-source-line-start=\"0\" data-source-line-end=\"1\"><div class=\"kmark-callout__title\"><span class=\"kmark-callout__icon\" aria-hidden=\"true\"></span><span class=\"kmark-callout__title-text\">Note</span></div><div class=\"kmark-callout__body\"><p data-source-line-start=\"0\" data-source-line-end=\"1\">これは補足です。</p></div></div>"
        );
    }

    #[test]
    fn renders_callout_with_custom_title_case_insensitive_type_and_fold_marker() {
        let rendered_preview =
            render_markdown_preview("> [!Warning]- 電源投入前の注意\n> 配線を確認してください。");

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-callout kmark-callout--warning\" data-callout-type=\"warning\" data-source-line-start=\"0\" data-source-line-end=\"1\"><div class=\"kmark-callout__title\"><span class=\"kmark-callout__icon\" aria-hidden=\"true\"></span><span class=\"kmark-callout__title-text\">電源投入前の注意</span></div><div class=\"kmark-callout__body\"><p data-source-line-start=\"0\" data-source-line-end=\"1\">配線を確認してください。</p></div></div>"
        );
    }

    #[test]
    fn leaves_unsupported_callout_type_as_normal_blockquote() {
        let rendered_preview = render_markdown_preview("> [!CUSTOM]\n> 独自タイプです。");

        assert_eq!(
            rendered_preview.html,
            "<blockquote data-source-line-start=\"0\" data-source-line-end=\"1\"><p data-source-line-start=\"0\" data-source-line-end=\"1\">[!CUSTOM]<br />\n独自タイプです。</p></blockquote>"
        );
    }

    #[test]
    fn applies_kmark_single_comment_to_callout_root() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:80% align:center -->\n> [!IMPORTANT] 重要\n> この内容は重要です。",
        );

        assert!(rendered_preview.html.contains(
            "<div class=\"kmark-callout kmark-callout--important\" data-callout-type=\"important\" data-source-line-start=\"1\" data-source-line-end=\"2\" style=\"width:80%;text-align:center\">"
        ));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-callout__title-text\">重要</span>"));
        assert!(rendered_preview.html.contains(
            "<p data-source-line-start=\"1\" data-source-line-end=\"2\">この内容は重要です。</p>"
        ));
    }

    #[test]
    fn keeps_block_markdown_inside_callout_body() {
        let rendered_preview = render_markdown_preview(
            "> [!TIP] 作業のコツ\n\
             > 以下を確認してください。\n\
             >\n\
             > - 保存していること\n\
             > - 印刷で崩れていないこと\n\
             >\n\
             > ```c\n\
             > int main(void) {\n\
             >     return 0;\n\
             > }\n\
             > ```\n\
             >\n\
             > | 項目 | 状態 |\n\
             > | --- | --- |\n\
             > | preview | ok |",
        );

        assert!(rendered_preview
            .html
            .contains("<div class=\"kmark-callout__body\"><p"));
        assert!(rendered_preview
            .html
            .contains("<ul><li data-source-line-start=\"3\""));
        assert!(rendered_preview
            .html
            .contains("<pre data-source-line-start=\"6\""));
        assert!(rendered_preview.html.contains("<table>"));
    }

    #[test]
    fn renders_table_left_merge_marker_as_colspan() {
        let rendered_preview = render_markdown_preview(
            "| A | B | C |\n\
             | --- | --- | --- |\n\
             | 親 | < | 通常 |",
        );

        assert!(rendered_preview
            .html
            .contains("<td colspan=\"2\">親</td><td>通常</td>"));
        assert!(!rendered_preview.html.contains("<td>&lt;</td>"));
    }

    #[test]
    fn renders_table_up_merge_marker_as_rowspan() {
        let rendered_preview = render_markdown_preview(
            "| 分類 | 項目 |\n\
             | --- | --- |\n\
             | 入力 | A |\n\
             | ^ | B |\n\
             | ^ | C |",
        );

        assert!(rendered_preview
            .html
            .contains("<td rowspan=\"3\">入力</td><td>A</td>"));
        assert!(!rendered_preview.html.contains("<td>^</td>"));
    }

    #[test]
    fn renders_rectangular_table_merge_as_rowspan_and_colspan() {
        let rendered_preview = render_markdown_preview(
            "| A | B | C |\n\
             | --- | --- | --- |\n\
             | 親 | < | 通常 |\n\
             | ^ | < | 通常 |",
        );

        assert!(rendered_preview
            .html
            .contains("<td rowspan=\"2\" colspan=\"2\">親</td><td>通常</td>"));
        assert!(!rendered_preview.html.contains("<td>&lt;</td>"));
        assert!(!rendered_preview.html.contains("<td>^</td>"));
    }

    #[test]
    fn keeps_escaped_table_merge_markers_as_text() {
        let rendered_preview = render_markdown_preview(
            "| A | B |\n\
             | --- | --- |\n\
             | \\< | \\^ |",
        );

        assert!(rendered_preview.html.contains("<td>&lt;</td><td>^</td>"));
        assert!(!rendered_preview.html.contains("rowspan=\""));
        assert!(!rendered_preview.html.contains("colspan=\""));
    }

    #[test]
    fn keeps_invalid_table_merge_markers_as_text() {
        let invalid_left = render_markdown_preview(
            "| A | B |\n\
             | --- | --- |\n\
             | < | B |",
        );
        let invalid_up = render_markdown_preview(
            "| A | B |\n\
             | --- | --- |\n\
             | ^ | B |",
        );

        assert!(invalid_left.html.contains("<td>&lt;</td><td>B</td>"));
        assert!(!invalid_left.html.contains("colspan=\""));
        assert!(invalid_up.html.contains("<td>^</td><td>B</td>"));
        assert!(!invalid_up.html.contains("rowspan=\""));
    }

    #[test]
    fn falls_back_to_literal_markers_for_non_rectangular_table_merge() {
        let rendered_preview = render_markdown_preview(
            "| A | B |\n\
             | --- | --- |\n\
             | 親 | 通常 |\n\
             | ^ | < |",
        );

        assert!(rendered_preview.html.contains("<td>^</td><td>&lt;</td>"));
        assert!(!rendered_preview.html.contains("rowspan=\""));
        assert!(!rendered_preview.html.contains("colspan=\""));
    }

    #[test]
    fn renders_page_valign_on_single_block_root() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_valign:bottom align:right w:80% -->\n作成者: 山口",
        );

        assert!(rendered_preview.html.contains(
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" class=\"kmark-page-valign kmark-page-valign--bottom\" data-page-valign=\"bottom\" style=\"width:80%;text-align:right\">作成者: 山口</p>"
        ));
    }

    #[test]
    fn renders_page_valign_on_scope_root() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { page_valign:bottom layout:column align:right } -->\n作成者: 山口\n\n承認者: ________\n<!-- kmark } -->",
        );

        assert!(rendered_preview.html.contains(
            "<div class=\"kmark-scope kmark-page-valign kmark-page-valign--bottom\" data-page-valign=\"bottom\" style=\"display:flex;flex-direction:column;\">"
        ));
        assert_eq!(rendered_preview.html.matches("text-align:right").count(), 2);
        assert!(rendered_preview.html.contains(">作成者: 山口</p>"));
        assert!(rendered_preview.html.contains(">承認者: ________</p>"));
    }

    #[test]
    fn renders_page_valign_on_callout_root() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark page_valign:bottom -->\n> [!NOTE] 備考\n> この資料は社内用です。",
        );

        assert!(rendered_preview.html.contains(
            "<div class=\"kmark-callout kmark-callout--note kmark-page-valign kmark-page-valign--bottom\" data-callout-type=\"note\" data-source-line-start=\"1\" data-source-line-end=\"2\" data-page-valign=\"bottom\">"
        ));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-callout__title-text\">備考</span>"));
    }

    #[test]
    fn portable_links_preserve_local_destinations_only_as_inert_markers() {
        let source = "[doc](../資料.pdf) [absolute](file:///docs/a.md) [ref][id] [web](https://example.org) [here](#abc) [js](javascript:alert) [email](mailto:me@local) <me@example.com>\n\n[id]: C:/temp/report.txt";
        let html = super::render_portable_markdown_preview(source).html;
        assert!(html.contains(r#"data-kmark-attachment-source="../資料.pdf""#));
        assert!(html.contains(r#"data-kmark-attachment-source="file:///docs/a.md""#));
        assert!(html.contains(r#"data-kmark-attachment-source="C:/temp/report.txt""#));
        assert_eq!(html.matches("data-kmark-attachment-source").count(), 3);
        assert!(html.contains(r#"href="https://example.org""#));
        assert!(html.contains(r##"href="#abc""##));
        assert!(!html.contains("javascript:"));
        assert!(!html.contains("mailto:"));
        assert!(!render_markdown_preview(source)
            .html
            .contains("attachment-source"));
    }

    #[test]
    fn portable_models_retain_their_source_even_before_conversion() {
        let html = super::render_portable_markdown_preview(
            "![gear](https://example.org/gear.obj)\n\n![body](file:///docs/body.stl)",
        )
        .html;
        assert!(html.contains(r#"data-kmark-model-source="https://example.org/gear.obj""#));
        assert!(html.contains(r#"data-kmark-model-source="file:///docs/body.stl""#));
        assert!(!html.contains("_converted.glb"));
    }

    #[test]
    fn suppresses_inline_html_and_unsafe_links() {
        let rendered_preview =
            render_markdown_preview("[x](javascript:alert(1)) [mail](mailto:a@example.com) [tel](tel:123) [file](file:///tmp/a.md)<script>alert(1)</script>");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">x mail tel file</p>"
        );
    }

    #[test]
    fn renders_tables_with_alignment_and_nested_inline() {
        let rendered_preview = render_markdown_preview(
            "| Left | Center | Right |\n| :--- | :----: | ----: |\n| *a* | **b** | ~~c~~ |",
        );

        assert_eq!(
            rendered_preview.html,
            "<table><thead><tr data-source-line-start=\"0\" data-source-line-end=\"0\"><th style=\"text-align: left\">Left</th><th style=\"text-align: center\">Center</th><th style=\"text-align: right\">Right</th></tr></thead><tbody><tr data-source-line-start=\"2\" data-source-line-end=\"2\"><td style=\"text-align: left\"><em>a</em></td><td style=\"text-align: center\"><strong>b</strong></td><td style=\"text-align: right\"><del>c</del></td></tr></tbody></table>"
        );
    }

    #[test]
    fn applies_table_params_to_following_table_root() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark table_cell_padding:0.3mm 1mm line_height:1.05 font_size:8.5pt table_fit:shrink table_layout:fixed -->\n| A | B |\n| - | - |\n| 1 | 2 |",
        );

        assert!(rendered_preview.html.contains(
            "<table style=\"font-size:8.5pt;line-height:1.05;--kmark-table-cell-padding-x:1mm;--kmark-table-cell-padding-y:0.3mm;table-layout:fixed;\" data-kmark-table-fit=\"shrink\">"
        ));
    }

    #[test]
    fn applies_scoped_table_params_to_tables_without_cell_specific_markup() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { table_cell_padding_x:1mm table_cell_padding_y:0.3mm table_fit:off -->\n| A |\n| - |\n| B |\n<!-- kmark } -->",
        );

        assert!(rendered_preview.html.contains(
            "<table style=\"--kmark-table-cell-padding-x:1mm;--kmark-table-cell-padding-y:0.3mm;\" data-kmark-table-fit=\"off\">"
        ));
        assert!(!rendered_preview.html.contains("class=\"kmark-scope\""));
        assert!(!rendered_preview.html.contains("<td style=\"--kmark-table"));
        assert!(!rendered_preview.html.contains("<th style=\"--kmark-table"));
    }

    #[test]
    fn keeps_table_only_scope_inherited_without_rendered_wrapper_or_image_flattening() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark table_cell_padding:1 -->\n\
             <!-- kmark { -->\n\
             # First\n\
             <!-- --- -->\n\
             ![](image.png)\n\
             \n\
             | A |\n\
             | - |\n\
             | B |",
        );

        assert_eq!(rendered_preview.pages.len(), 2);
        assert!(!rendered_preview.pages[0]
            .html
            .contains("class=\"kmark-scope\""));
        assert!(!rendered_preview.pages[1]
            .html
            .contains("class=\"kmark-scope\""));
        assert!(!rendered_preview.pages[1].html.contains("display:contents"));
        assert!(rendered_preview.pages[1].html.contains(
            "<p data-source-line-start=\"4\" data-source-line-end=\"4\"><img src=\"image.png\""
        ));
        assert!(rendered_preview.pages[1].html.contains(
            "<table style=\"--kmark-table-cell-padding-x:1px;--kmark-table-cell-padding-y:1px;\">"
        ));
    }

    #[test]
    fn preserves_scoped_table_params_when_table_has_single_params() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { table_cell_padding_x:1mm table_cell_padding_y:0.3mm table_fit:off -->\n<!-- kmark font_size:8.5pt line_height:1.05 -->\n| A |\n| - |\n| B |\n<!-- kmark } -->",
        );

        assert!(rendered_preview.html.contains(
            "<table style=\"font-size:8.5pt;line-height:1.05;--kmark-table-cell-padding-x:1mm;--kmark-table-cell-padding-y:0.3mm;\" data-kmark-table-fit=\"off\">"
        ));
    }

    #[test]
    fn lets_table_single_params_override_only_their_scoped_axes() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { table_cell_padding_x:1mm table_cell_padding_y:0.3mm -->\n<!-- kmark table_cell_padding_x:2mm -->\n| A |\n| - |\n| B |\n<!-- kmark } -->",
        );

        assert!(rendered_preview.html.contains(
            "<table style=\"--kmark-table-cell-padding-x:2mm;--kmark-table-cell-padding-y:0.3mm;\">"
        ));
    }

    #[test]
    fn ignores_invalid_table_param_values() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark table_cell_padding:1mm 2mm 3mm table_fit:bad table_layout:grid -->\n| A |\n| - |\n| B |",
        );

        assert_eq!(
            rendered_preview.html,
            "<table><thead><tr data-source-line-start=\"1\" data-source-line-end=\"1\"><th>A</th></tr></thead><tbody><tr data-source-line-start=\"3\" data-source-line-end=\"3\"><td>B</td></tr></tbody></table>"
        );
    }

    #[test]
    fn renders_task_lists_with_disabled_checkboxes() {
        let rendered_preview = render_markdown_preview("- [x] done\n- [ ] todo");

        assert_eq!(
            rendered_preview.html,
            "<ul><li data-source-line-start=\"0\" data-source-line-end=\"0\"><span class=\"markdown-task-checkbox\" data-checked=\"true\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" focusable=\"false\" aria-hidden=\"true\"><path d=\"M4.5 12.5 9.5 17.5 19.5 7.5\" /></svg></span>done</li><li data-source-line-start=\"1\" data-source-line-end=\"1\"><span class=\"markdown-task-checkbox\" data-checked=\"false\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" focusable=\"false\" aria-hidden=\"true\"><path d=\"M4.5 12.5 9.5 17.5 19.5 7.5\" /></svg></span>todo</li></ul>"
        );
    }

    #[test]
    fn renders_footnotes_with_backreferences() {
        let rendered_preview =
            render_markdown_preview("Note[^alpha].\n\n[^alpha]: Footnote *value*");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">Note<sup class=\"footnote-reference\" id=\"fnref-1-1\"><a href=\"#fn-1\">1</a></sup>.</p><div class=\"footnote-definition\" id=\"fn-1\" data-source-line-start=\"2\" data-source-line-end=\"2\"><sup class=\"footnote-definition-label\">1</sup>Footnote <em>value</em> <a href=\"#fnref-1-1\" class=\"footnote-backreference\">↩</a></div>"
        );
    }

    #[test]
    fn renders_relative_images_against_markdown_file_path() {
        let sandbox_directory = create_temp_test_directory();
        let markdown_file_path = sandbox_directory.join("notes.md");
        let image_file_path = sandbox_directory.join("images").join("plot chart.png");
        fs::create_dir_all(image_file_path.parent().unwrap())
            .expect("failed to create image directory");
        fs::write(&markdown_file_path, "# notes").expect("failed to create markdown file");
        fs::write(&image_file_path, "img").expect("failed to create image file");

        let rendered_preview = render_markdown_preview_with_file_path(
            "![plot](<./images/plot chart.png>)",
            Some(markdown_file_path.to_string_lossy().as_ref()),
        );
        let resolved_image_url = resolve_image_destination_url(
            "./images/plot chart.png",
            Some(markdown_file_path.to_string_lossy().as_ref()),
        )
        .expect("resolved image url");

        assert_eq!(
            rendered_preview.html,
            format!(
                "<p data-source-line-start=\"0\" data-source-line-end=\"0\"><img src=\"{}\" alt=\"plot\" data-source-line-start=\"0\" data-source-line-end=\"0\" /></p>",
                resolved_image_url,
            )
        );
    }

    #[test]
    fn allows_data_urls_for_markdown_images() {
        let rendered_preview = render_markdown_preview(
            "![badge](data:image/svg+xml,%3Csvg%20viewBox='0%200%201%201'%3E)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\"><img src=\"data:image/svg+xml,%3Csvg%20viewBox=&#39;0%200%201%201&#39;%3E\" alt=\"badge\" data-source-line-start=\"0\" data-source-line-end=\"0\" /></p>"
        );
    }

    #[test]
    fn applies_kmark_single_image_size_comment() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark w:200 h:100 -->\n![](image.png)");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"width:200px;height:100px;\" /></p>"
        );
    }

    #[test]
    fn accepts_image_size_aliases_used_by_completion_schema() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark width:200 height:100 -->\n![](image.png)");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"width:200px;height:100px;\" /></p>"
        );
    }

    #[test]
    fn preserves_alt_text_when_kmark_comment_applies() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark w:200 -->\n![基板写真](board.png)");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"board.png\" alt=\"基板写真\" data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"width:200px;\" /></p>"
        );
    }

    #[test]
    fn renders_markdown_image_video_extensions_as_video_players() {
        let rendered_preview = render_markdown_preview(
            "![demo](./DEMO.MP4?version=1)\n\n![movie](./demo.webm#chapter1)",
        );

        assert!(rendered_preview.html.contains(
            "<video src=\"./DEMO.MP4?version=1\" controls preload=\"metadata\" data-source-line-start=\"0\" data-source-line-end=\"0\" data-kmark-video-source=\"./DEMO.MP4?version=1\" aria-label=\"demo\" data-kmark-video-alt=\"demo\"></video>"
        ));
        assert!(rendered_preview.html.contains(
            "<video src=\"./demo.webm#chapter1\" controls preload=\"metadata\" data-source-line-start=\"2\" data-source-line-end=\"2\" data-kmark-video-source=\"./demo.webm#chapter1\" aria-label=\"movie\" data-kmark-video-alt=\"movie\"></video>"
        ));
    }

    #[test]
    fn renders_markdown_image_model_extensions_as_model_viewers() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:600 3d_view:front 3d_projection:orthographic 3d_camera_position:1,2,3 3d_camera_target:0,0,0 3d_camera_zoom:1.5 3d_controls:false 3d_turn_table:true 3d_turn_table_speed:2 3d_turn_table_axis:x 3d_convert_scale:0.01 -->\n![gear](./gear.obj)",
        );

        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-model-viewer\" role=\"img\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-source=\"./gear.obj\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-display-src=\"./gear_converted.glb\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-view=\"front\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-projection=\"orthographic\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-camera-position=\"1,2,3\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-camera-target=\"0,0,0\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-camera-zoom=\"1.5\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-controls=\"false\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-turn-table=\"true\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-turn-table-speed=\"2\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-turn-table-axis=\"x\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-convert-scale=\"0.01\""));
        assert!(rendered_preview
            .html
            .contains("style=\"width:600px;height:360px;flex:none;\""));
    }

    #[test]
    fn renders_saved_model_viewpoint_before_multibyte_model_alt_text() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:1,2,3 3d_camera_target:0,0,0 3d_camera_zoom:1.5 -->\n![基板写真](./gear.obj)",
        );

        assert!(rendered_preview
            .html
            .contains("data-kmark-model-source=\"./gear.obj\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-projection=\"perspective\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-camera-position=\"1,2,3\""));
        assert!(rendered_preview.html.contains("aria-label=\"基板写真\""));
    }

    #[test]
    fn renders_adjacent_saved_model_viewpoints_in_row_scope_as_model_viewers() {
        let rendered_preview = render_markdown_preview(
            "<!--k{ layout:row h:page_fit-->\n<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:35.285322,37.122039,67.685516 3d_camera_target:0,0,0 -->\n![](PG9_spacer-Body.stl)\n<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:43.790344,27.062223,69.488736 3d_camera_target:0,0,0 -->\n![](MG_BKACK_2_kari-Body.stl)\n\n<!--k}-->",
        );

        assert_eq!(
            count_occurrences(&rendered_preview.html, "<span class=\"kmark-model-viewer\""),
            2
        );
        assert!(!rendered_preview
            .html
            .contains("<div class=\"kmark-model-viewer\""));
        assert!(rendered_preview
            .html
            .contains("style=\"display:flex;flex-direction:row;\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-source=\"PG9_spacer-Body.stl\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-source=\"MG_BKACK_2_kari-Body.stl\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-camera-position=\"35.285322,37.122039,67.685516\""));
        assert!(rendered_preview
            .html
            .contains("data-kmark-model-camera-position=\"43.790344,27.062223,69.488736\""));
    }

    #[test]
    fn groups_saved_model_viewpoint_row_with_multibyte_model_path() {
        let rendered_preview = render_markdown_preview(
            "<!--k{ layout:row -->\n<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:69.42524,69.42524,56.685471 3d_camera_target:0,0,0 -->\n<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:69.42524,69.42524,56.685471 3d_camera_target:0,0,0 -->\n![1](3x3フック-Body.stl)\n<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:56.209225,58.217715,44.846884 3d_camera_target:0,0,0 -->\n![](dcdcps_buckle-Body.stl)\n<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:194.335673,194.335673,158.674412 3d_camera_target:0,0,0 -->\n![](poop_shooter-Body.stl)\n<!--k}-->",
        );

        assert_eq!(
            count_occurrences(&rendered_preview.html, "<span class=\"kmark-model-viewer\""),
            3
        );
        assert_eq!(
            count_occurrences(&rendered_preview.html, "3Dモデルを読み込み中"),
            3
        );
        assert_eq!(rendered_preview.html.matches("<br />").count(), 2);
        assert_eq!(
            rendered_preview
                .html
                .matches("class=\"kmark-block\"")
                .count(),
            1
        );
        assert!(rendered_preview.html.contains("3x3フック-Body.stl"));
    }

    #[test]
    fn keeps_blank_separated_model_viewpoint_row_paragraphs_flattened() {
        let rendered_preview = render_markdown_preview(
            "<!--k{ layout:row -->\n\n![](3x3フック-Body.stl)\n\n<!-- kmark 3d_projection:perspective 3d_fov:45 3d_camera_position:68.978587,-4.058121,61.526485 3d_camera_target:0,0,0 -->\n![](dcdcps_buckle-Body.stl)\n\n![](poop_shooter-Body.stl)\n\n<!--k}-->",
        );

        assert_eq!(
            count_occurrences(&rendered_preview.html, "<span class=\"kmark-model-viewer\""),
            3
        );
        assert_eq!(
            count_occurrences(&rendered_preview.html, "<p data-source-line-start="),
            3
        );
        assert!(!rendered_preview
            .html
            .contains("style=\"display:contents;display:flex"));
        assert_eq!(
            count_occurrences(&rendered_preview.html, "display:flex;flex-direction:row;"),
            1
        );
        assert_eq!(
            count_occurrences(&rendered_preview.html, "display:contents"),
            3
        );
    }

    #[test]
    fn preserves_local_video_query_and_hash_when_markdown_file_path_is_available() {
        let sandbox_directory = create_temp_test_directory();
        let markdown_file_path = sandbox_directory.join("notes.md");
        let video_file_path = sandbox_directory.join("demo.mp4");
        fs::write(&markdown_file_path, "# notes").expect("failed to create markdown file");
        fs::write(&video_file_path, "video").expect("failed to create video file");

        let rendered_preview = render_markdown_preview_with_file_path(
            "![demo](./demo.mp4?version=1#chapter1)",
            Some(markdown_file_path.to_string_lossy().as_ref()),
        );
        let resolved_video_url = resolve_image_destination_url(
            "./demo.mp4?version=1#chapter1",
            Some(markdown_file_path.to_string_lossy().as_ref()),
        )
        .expect("resolved video url");

        assert_eq!(
            rendered_preview.html,
            format!(
                "<p data-source-line-start=\"0\" data-source-line-end=\"0\"><video src=\"{}\" controls preload=\"metadata\" data-source-line-start=\"0\" data-source-line-end=\"0\" data-kmark-video-source=\"{}\" aria-label=\"demo\" data-kmark-video-alt=\"demo\"></video></p>",
                resolved_video_url, resolved_video_url,
            )
        );
        assert!(resolved_video_url.ends_with("/demo.mp4?version=1#chapter1"));
    }

    #[test]
    fn keeps_unsupported_video_extensions_as_images() {
        let rendered_preview = render_markdown_preview("![demo](./demo.avi)");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\"><img src=\"./demo.avi\" alt=\"demo\" data-source-line-start=\"0\" data-source-line-end=\"0\" /></p>"
        );
    }

    #[test]
    fn applies_kmark_video_params_and_shared_size_to_video() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:640 h:360 video_autoplay:true video_muted:true video_loop:true video_poster:./thumb.png -->\n![操作説明動画](./operation.mp4)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><video src=\"./operation.mp4\" controls preload=\"metadata\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-video-source=\"./operation.mp4\" aria-label=\"操作説明動画\" data-kmark-video-alt=\"操作説明動画\" style=\"width:640px;height:360px;\" autoplay muted loop poster=\"./thumb.png\"></video></p>"
        );
    }

    #[test]
    fn applies_kmark_video_poster_time_to_video_without_poster_image() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark video_poster_time:01:02.5 -->\n![demo](./operation.mp4)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><video src=\"./operation.mp4\" controls preload=\"metadata\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-video-source=\"./operation.mp4\" aria-label=\"demo\" data-kmark-video-alt=\"demo\" data-kmark-video-poster-time=\"62.5\"></video></p>"
        );
    }

    #[test]
    fn prefers_kmark_video_poster_image_over_poster_time() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark video_poster:./thumb.png video_poster_time:5s -->\n![demo](./operation.mp4)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><video src=\"./operation.mp4\" controls preload=\"metadata\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-video-source=\"./operation.mp4\" aria-label=\"demo\" data-kmark-video-alt=\"demo\" poster=\"./thumb.png\"></video></p>"
        );
    }

    #[test]
    fn renders_inline_kmark_scope_with_short_directive_and_bare_close() {
        let rendered_preview =
            render_markdown_preview("これは<!-- k { color:red -->赤色<!-- } -->です。");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">これは<span class=\"kmark-inline\" style=\"color:red;\">赤色</span>です。</p>"
        );
    }

    #[test]
    fn renders_inline_kmark_after_escaped_marker_and_multibyte_text() {
        let rendered_preview =
            render_markdown_preview("これは\\*<!-- k { color:red -->重要<!-- } -->です。");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">これは*<span class=\"kmark-inline\" style=\"color:red;\">重要</span>です。</p>"
        );
    }

    #[test]
    fn renders_inline_kmark_after_entity_and_multibyte_text() {
        let rendered_preview =
            render_markdown_preview("これは&amp;<!-- k { color:red -->重要<!-- } -->です。");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">これは&amp;<span class=\"kmark-inline\" style=\"color:red;\">重要</span>です。</p>"
        );
    }

    #[test]
    fn renders_inline_kmark_text_style_params() {
        let rendered_preview = render_markdown_preview(
            "これは<!-- k { bg:yellow underline:true font_weight:bold font_style:italic -->重要<!-- } -->です。",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\">これは<span class=\"kmark-inline\" style=\"font-weight:bold;font-style:italic;text-decoration:underline;background-color:yellow;\">重要</span>です。</p>"
        );
    }

    #[test]
    fn renders_inline_kmark_ruby_scope() {
        let rendered_preview =
            render_markdown_preview("<!-- k { color:red ruby:\"きばん\" -->基板<!-- } -->");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"0\" data-source-line-end=\"0\"><ruby class=\"kmark-ruby\" style=\"color:red;\">基板<rt>きばん</rt></ruby></p>"
        );
    }

    #[test]
    fn renders_block_kmark_scope_with_short_directive_and_bare_close() {
        let rendered_preview =
            render_markdown_preview("<!-- k { color:red -->\n# 赤い見出し\n\n赤い本文\n<!-- } -->");

        assert!(rendered_preview
            .html
            .contains("<h1 data-source-line-start=\"1\" data-source-line-end=\"1\" id=\"赤い見出し\" style=\"color:red;\">赤い見出し</h1>"));
        assert!(rendered_preview.html.contains(
            "<p data-source-line-start=\"3\" data-source-line-end=\"3\" style=\"color:red;\">赤い本文</p>"
        ));
        assert!(!rendered_preview.html.contains("<!-- k"));
        assert!(!rendered_preview.html.contains("<!-- }"));
    }

    #[test]
    fn applies_text_params_to_following_paragraph_block() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark color:#c00 font_size:14pt font_weight:700 -->\n重要",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"color:#c00;font-size:14pt;font-weight:700;\">重要</p>"
        );
    }

    #[test]
    fn applies_visual_and_text_params_to_following_heading_block() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:40mm h:12mm border_size:2px border_color:red radius:4px bg:#fff0f0 opacity:0.8 rotate:-10 shadow:true padding:2mm 4mm margin:2mm align:right color:#c00 font_size:12pt font_weight:bold font_family:\"Yu Gothic\" letter_spacing:0.08em line_height:1.2 -->\n# 社外秘",
        );

        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"1\" data-source-line-end=\"1\" id=\"社外秘\" style=\""
        ));
        assert!(rendered_preview.html.contains("width:40mm"));
        assert!(rendered_preview.html.contains("height:12mm"));
        assert!(rendered_preview.html.contains("border-width:2px"));
        assert!(rendered_preview.html.contains("border-color:red"));
        assert!(rendered_preview.html.contains("border-radius:4px"));
        assert!(rendered_preview.html.contains("background:#fff0f0"));
        assert!(rendered_preview.html.contains("opacity:0.8"));
        assert!(rendered_preview.html.contains("transform:rotate(-10deg)"));
        assert!(rendered_preview.html.contains("box-shadow:0 2px 8px #0003"));
        assert!(rendered_preview.html.contains("padding:2mm 4mm"));
        assert!(rendered_preview.html.contains("margin:2mm"));
        assert!(rendered_preview.html.contains("text-align:right"));
        assert!(rendered_preview.html.contains("color:#c00"));
        assert!(rendered_preview.html.contains("font-size:12pt"));
        assert!(rendered_preview.html.contains("font-weight:bold"));
        assert!(rendered_preview.html.contains("font-family:Yu Gothic"));
        assert!(rendered_preview.html.contains("letter-spacing:0.08em"));
        assert!(rendered_preview.html.contains("line-height:1.2"));
        assert!(rendered_preview.html.contains(">社外秘</h1>"));
        assert!(!rendered_preview.html.contains("width:fit-content"));
    }

    #[test]
    fn keeps_block_text_decoration_from_leaking_to_following_block() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark color:red align:right -->\n# 見出し\n\n本文");

        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"1\" data-source-line-end=\"1\" id=\"見出し\" style=\"color:red;text-align:right\">見出し</h1>"
        ));
        assert!(rendered_preview
            .html
            .contains("<p data-source-line-start=\"3\" data-source-line-end=\"3\">本文</p>"));
    }

    #[test]
    fn applies_block_decoration_to_list_table_blockquote_and_code_roots() {
        let list = render_markdown_preview("<!-- kmark color:red -->\n- A\n- B");
        assert!(list.html.contains("<ul style=\"color:red;\">"));

        let table = render_markdown_preview("<!-- kmark color:red -->\n| A |\n| - |\n| B |");
        assert!(table.html.contains("<table style=\"color:red;\">"));

        let blockquote = render_markdown_preview("<!-- kmark color:red -->\n> 引用");
        assert!(blockquote.html.contains(
            "<blockquote data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"color:red;\">"
        ));

        let code =
            render_markdown_preview("<!-- kmark color:red bg:#eee -->\n```rust\nfn main() {}\n```");
        assert!(code.html.contains(
            "<pre data-source-line-start=\"1\" data-source-line-end=\"3\" style=\"background:#eee;display:table;width:fit-content;max-width:100%;box-sizing:border-box;color:red;\"><code class=\"language-rust\">"
        ));
    }

    #[test]
    fn keeps_table_layout_when_text_decoration_is_applied() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark color:#333 font_size:12pt margin:0 auto -->\n\
             | ピン番号 | 名称 | 1 | MOSFETリレー 1 COM |\n\
             | --- | --- | ---: | --- |\n\
             |  |  | 2 | MOSFETリレー 1 OUT |",
        );

        assert!(rendered_preview
            .html
            .contains("<table style=\"margin:0px auto;color:#333;font-size:12pt;\">"));
        assert!(!rendered_preview.html.contains("width:fit-content"));
        assert!(!rendered_preview.html.contains("text-align:center\"><thead"));
    }

    #[test]
    fn applies_scope_text_and_visual_params_to_each_block_root() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { color:red border_size:1px border_color:red radius:2px -->\n本文\n\n# 見出し\n<!-- kmark } -->",
        );

        assert!(rendered_preview
            .html
            .contains("<div class=\"kmark-scope\" style=\"display:flex;flex-direction:column;\">"));
        assert!(rendered_preview.html.contains(
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"border-width:1px;border-style:solid;border-color:red;border-radius:2px;display:table;width:fit-content;max-width:100%;box-sizing:border-box;color:red;\">本文</p>"
        ));
        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"3\" data-source-line-end=\"3\" id=\"見出し\" style=\"border-width:1px;border-style:solid;border-color:red;border-radius:2px;display:table;width:fit-content;max-width:100%;box-sizing:border-box;color:red;\">見出し</h1>"
        ));
    }

    #[test]
    fn preserves_scoped_text_and_visual_params_when_block_has_single_params() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { color:red border_size:1px border_color:red radius:2px -->\n<!-- kmark font_weight:700 -->\n# 見出し\n<!-- kmark } -->",
        );

        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"2\" data-source-line-end=\"2\" id=\"見出し\" style=\"border-width:1px;border-style:solid;border-color:red;border-radius:2px;display:table;width:fit-content;max-width:100%;box-sizing:border-box;color:red;font-weight:700;\">見出し</h1>"
        ));
    }

    #[test]
    fn does_not_shrink_text_block_when_width_is_explicit() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark w:40mm color:red align:center -->\n明示幅");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"width:40mm;color:red;text-align:center\">明示幅</p>"
        );
    }

    #[test]
    fn ignores_block_decoration_when_blank_line_separates_comment_and_block() {
        let rendered_preview = render_markdown_preview("<!-- kmark color:red -->\n\n本文");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"2\" data-source-line-end=\"2\">本文</p>"
        );
    }

    #[test]
    fn treats_legacy_text_and_stamp_keys_as_non_rendering_unknown_params() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark text:社外秘 -->\n本文\n\n<!-- kmark stamp:社外秘 -->\n続き",
        );

        assert!(!rendered_preview.html.contains("社外秘"));
        assert!(!rendered_preview.html.contains("kmark-text"));
        assert!(!rendered_preview.html.contains("kmark-stamp"));
        assert!(rendered_preview
            .html
            .contains("<p data-source-line-start=\"1\" data-source-line-end=\"1\">本文</p>"));
        assert!(rendered_preview
            .html
            .contains("<p data-source-line-start=\"4\" data-source-line-end=\"4\">続き</p>"));
    }

    #[test]
    fn applies_shared_visual_params_to_images() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:40mm h:12mm radius:4px bg:#fff0f0 opacity:0.8 rotate:-10 shadow:0 2px 8px #0003 padding:2mm 4mm margin:2mm -->\n![](image.png)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"width:40mm;height:12mm;border-radius:4px;background:#fff0f0;opacity:0.8;transform:rotate(-10deg);box-shadow:0 2px 8px #0003;margin:2mm;padding:2mm 4mm;transform-box:border-box;transform-origin:center;overflow:hidden;\" /></p>"
        );
    }

    #[test]
    fn applies_fit_size_values_to_images_and_blocks() {
        let image = render_markdown_preview("<!-- kmark w:fit h:fit -->\n![](image.png)");
        assert_eq!(
            image.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"width:fit-content;max-width:100%;height:fit-content;box-sizing:border-box;\" /></p>"
        );

        let block = render_markdown_preview("<!-- kmark w:fit -->\n# 見出し");
        assert_eq!(
            block.html,
            "<h1 data-source-line-start=\"1\" data-source-line-end=\"1\" id=\"見出し\" style=\"width:fit-content;max-width:100%;box-sizing:border-box;\">見出し</h1>"
        );
    }

    #[test]
    fn applies_page_fit_size_values_to_images_and_image_paragraphs() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:page_fit h:page_fit margin:2mm -->\n![](image.png)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"margin:0;\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-page-fit=\"fill\" style=\"width:var(--kmark-page-fit-width,100%);height:var(--kmark-page-fit-height,auto);display:block;box-sizing:border-box;margin:0;\" /></p>"
        );
    }

    #[test]
    fn applies_page_fit_size_values_to_non_image_blocks() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark w:page_fit h:page_fit -->\n本文");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-page-fit=\"fill\" style=\"width:var(--kmark-page-fit-width,100%);height:var(--kmark-page-fit-height,auto);box-sizing:border-box;margin:0;\">本文</p>"
        );
    }

    #[test]
    fn applies_page_fit_contain_size_values_to_images() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:page_fit_contain h:page_fit_contain -->\n![](image.png)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"margin:0;\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-page-fit=\"contain\" style=\"max-width:var(--kmark-page-fit-width,100%);width:var(--kmark-page-fit-contain-width,auto);max-height:var(--kmark-page-fit-height,none);height:var(--kmark-page-fit-contain-height,auto);display:block;object-fit:contain;box-sizing:border-box;margin:0;\" /></p>"
        );
    }

    #[test]
    fn keeps_fit_variants_in_explicit_page_payloads() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:fit h:fit -->\n\
             ![](fit.png)\n\
             <!-- --- -->\n\
             <!-- kmark w:page_fit h:page_fit -->\n\
             ![](page-fit.png)\n\
             <!-- --- -->\n\
             <!-- kmark w:page_fit_contain h:page_fit_contain -->\n\
             ![](page-fit-contain.png)",
        );

        assert_eq!(rendered_preview.page_htmls.len(), 3);
        assert!(!rendered_preview.page_htmls[0].contains("data-kmark-page-fit"));
        assert!(rendered_preview.page_htmls[1].contains("data-kmark-page-fit=\"fill\""));
        assert!(rendered_preview.page_htmls[2].contains("data-kmark-page-fit=\"contain\""));
        assert!(rendered_preview.page_htmls[0]
            .contains("width:fit-content;max-width:100%;height:fit-content"));
        assert!(rendered_preview.page_htmls[1].contains(
            "width:var(--kmark-page-fit-width,100%);height:var(--kmark-page-fit-height,auto)"
        ));
        assert!(rendered_preview.page_htmls[2].contains(
            "width:var(--kmark-page-fit-contain-width,auto);max-height:var(--kmark-page-fit-height,none);height:var(--kmark-page-fit-contain-height,auto)"
        ));
    }

    #[test]
    fn preserves_auto_margins_on_page_fit_contain_image() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark h:page_fit_contain margin:auto -->\n![](image.png)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"margin:0;\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-page-fit=\"contain\" style=\"max-height:var(--kmark-page-fit-height,none);height:var(--kmark-page-fit-contain-height,auto);display:block;object-fit:contain;margin:auto;box-sizing:border-box;\" /></p>"
        );
    }

    #[test]
    fn applies_one_axis_page_fit_without_forcing_the_other_axis() {
        let width_fit = render_markdown_preview("<!-- kmark w:page_fit -->\n![](image.png)");
        assert_eq!(
            width_fit.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"margin:0;\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-page-fit=\"fill\" style=\"width:var(--kmark-page-fit-width,100%);display:block;box-sizing:border-box;margin:0;\" /></p>"
        );

        let height_fit = render_markdown_preview("<!-- kmark h:page_fit -->\n![](image.png)");
        assert_eq!(
            height_fit.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"margin:0;\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" data-kmark-page-fit=\"fill\" style=\"height:var(--kmark-page-fit-height,auto);display:block;box-sizing:border-box;margin:0;\" /></p>"
        );
    }

    #[test]
    fn merges_consecutive_kmark_comments_with_last_write_wins() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:200 -->\n<!-- kmark h:100 -->\n<!-- kmark w:300 -->\n![](image.png)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"3\" data-source-line-end=\"3\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"3\" data-source-line-end=\"3\" style=\"width:300px;height:100px;\" /></p>"
        );
    }

    #[test]
    fn ignores_kmark_single_comment_when_blank_line_exists_before_image() {
        let rendered_preview = render_markdown_preview("<!-- kmark w:200 -->\n\n![](image.png)");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"2\" data-source-line-end=\"2\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"2\" data-source-line-end=\"2\" /></p>"
        );
    }

    #[test]
    fn applies_kmark_scope_to_all_images_in_scope() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { w:200 h:100 -->\n\n![](a.png)\n\n![](b.png)\n\n<!-- kmark } -->",
        );

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-scope\" style=\"display:flex;flex-direction:column;\"><p data-source-line-start=\"2\" data-source-line-end=\"2\" style=\"display:contents\"><img src=\"a.png\" alt=\"\" data-source-line-start=\"2\" data-source-line-end=\"2\" style=\"width:200px;height:100px;\" /></p><p data-source-line-start=\"4\" data-source-line-end=\"4\" style=\"display:contents\"><img src=\"b.png\" alt=\"\" data-source-line-start=\"4\" data-source-line-end=\"4\" style=\"width:200px;height:100px;\" /></p></div>"
        );
    }

    #[test]
    fn lets_single_kmark_override_active_scope() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { w:200 h:100 -->\n\n![](a.png)\n\n<!-- kmark h:300 -->\n![](b.png)\n\n<!-- kmark } -->",
        );

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-scope\" style=\"display:flex;flex-direction:column;\"><p data-source-line-start=\"2\" data-source-line-end=\"2\" style=\"display:contents\"><img src=\"a.png\" alt=\"\" data-source-line-start=\"2\" data-source-line-end=\"2\" style=\"width:200px;height:100px;\" /></p><p data-source-line-start=\"5\" data-source-line-end=\"5\" style=\"display:contents\"><img src=\"b.png\" alt=\"\" data-source-line-start=\"5\" data-source-line-end=\"5\" style=\"width:200px;height:300px;\" /></p></div>"
        );
    }

    #[test]
    fn applies_defined_kmark_preset_to_image_use_comment() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark define:thumb w:200 h:100 -->\n\n<!-- kmark use:thumb -->\n![](image.png)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"3\" data-source-line-end=\"3\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"3\" data-source-line-end=\"3\" style=\"width:200px;height:100px;\" /></p>"
        );
    }

    #[test]
    fn supports_separated_kmark_preset_definition_and_scope_usage() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark w:200 -->\n<!-- kmark h:100 -->\n<!-- kmark define:thumb -->\n\n<!-- kmark { use:thumb w:300 -->\n![](a.png)\n<!-- kmark h:240 -->\n![](b.png)\n<!-- kmark } -->",
        );

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-scope\" style=\"display:flex;flex-direction:column;\"><div class=\"kmark-block\" style=\"width:300px;height:100px;\"><p data-source-line-start=\"5\" data-source-line-end=\"7\"><img src=\"a.png\" alt=\"\" data-source-line-start=\"5\" data-source-line-end=\"5\" /><br />\n<img src=\"b.png\" alt=\"\" data-source-line-start=\"7\" data-source-line-end=\"7\" style=\"height:240px;\" /></p></div></div>"
        );
    }

    #[test]
    fn renders_kmark_scope_layout_styles() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { layout:row gap:16 wrap:true w:200 -->\n\n![](a.png)\n![](b.png)\n\n<!-- kmark } -->",
        );

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-scope\" style=\"display:flex;flex-direction:row;flex-wrap:wrap;gap:16px;\"><div class=\"kmark-block\" style=\"width:200px;\"><p data-source-line-start=\"2\" data-source-line-end=\"3\"><img src=\"a.png\" alt=\"\" data-source-line-start=\"2\" data-source-line-end=\"2\" /><br />\n<img src=\"b.png\" alt=\"\" data-source-line-start=\"3\" data-source-line-end=\"3\" /></p></div></div>"
        );
    }

    #[test]
    fn renders_nested_kmark_scopes_with_scope_precedence() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark { layout:row gap:24 w:200 h:100 -->\n\n<!-- kmark { layout:column gap:8 w:300 -->\n![](a.png)\n<!-- kmark } -->\n\n![](b.png)\n\n<!-- kmark } -->",
        );

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-scope\" style=\"display:flex;flex-direction:row;gap:24px;\"><div class=\"kmark-scope\" style=\"width:200px;height:100px;display:flex;flex-direction:column;gap:8px;\"><p data-source-line-start=\"3\" data-source-line-end=\"3\" style=\"display:contents\"><img src=\"a.png\" alt=\"\" data-source-line-start=\"3\" data-source-line-end=\"3\" style=\"width:300px;\" /></p></div><p data-source-line-start=\"6\" data-source-line-end=\"6\" style=\"display:contents\"><img src=\"b.png\" alt=\"\" data-source-line-start=\"6\" data-source-line-end=\"6\" style=\"width:200px;height:100px;\" /></p></div>"
        );
    }

    #[test]
    fn ignores_a_retired_alignment_key_while_retaining_the_media_width() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark block_align:right w:300 -->\n![](image.png)");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"width:300px;\" /></p>"
        );
    }

    #[test]
    fn applies_single_align_to_text_paragraph_without_extra_wrapper_gap() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark align:right -->\ntext1\ntext2\ntext3\ntext4\n\ntext5",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"4\" style=\"text-align:right\">text1<br />\ntext2<br />\ntext3<br />\ntext4</p><p data-source-line-start=\"6\" data-source-line-end=\"6\">text5</p>"
        );
    }

    #[test]
    fn applies_single_layout_to_target_block_without_wrapper() {
        let rendered_preview = render_markdown_preview("<!-- kmark layout:row gap:8 -->\n- A\n- B");

        assert_eq!(
            rendered_preview.html,
            "<ul style=\"display:flex;flex-direction:row;gap:8px;\"><li data-source-line-start=\"1\" data-source-line-end=\"1\">A</li><li data-source-line-start=\"2\" data-source-line-end=\"2\">B</li></ul>"
        );
    }

    #[test]
    fn closes_unclosed_kmark_scope_at_end_of_document() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark { layout:row gap:1rem -->\n![](image.png)");

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-scope\" style=\"display:flex;flex-direction:row;gap:1rem;\"><p data-source-line-start=\"1\" data-source-line-end=\"1\" style=\"display:contents\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" /></p></div>"
        );
    }

    #[test]
    fn nearer_preset_overrides_outer_scope_direct_params() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark define:thumb w:200 h:100 -->\n\n<!-- kmark { w:300 -->\n\n<!-- kmark { use:thumb -->\n![](image.png)\n<!-- kmark } -->\n\n<!-- kmark } -->",
        );

        assert_eq!(
            rendered_preview.html,
            "<div class=\"kmark-scope\" style=\"display:flex;flex-direction:column;\"><div class=\"kmark-scope\" style=\"display:flex;flex-direction:column;\"><p data-source-line-start=\"5\" data-source-line-end=\"5\" style=\"display:contents\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"5\" data-source-line-end=\"5\" style=\"width:200px;height:100px;\" /></p></div></div>"
        );
    }

    #[test]
    fn renders_heading_numbers_only_in_open_scope_without_mutating_heading_text() {
        let markdown = "<!-- kmark heading_number:true heading_number_from:2 heading_number_depth:3 heading_number_pattern:dot -->\n<!-- kmark { -->\n\n# ドキュメントタイトル\n\n## 概要\n### 背景\n\n## 仕様\n### 詳細";
        let rendered_preview = render_markdown_preview(markdown);

        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"3\" data-source-line-end=\"3\" id=\"ドキュメントタイトル\">ドキュメントタイトル</h1>"
        ));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">1.</span>概要"));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">1.1</span>背景"));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">2.</span>仕様"));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">2.1</span>詳細"));
        assert!(markdown.contains("## 概要"));
        assert!(!markdown.contains("## 1. 概要"));
    }

    #[test]
    fn keeps_heading_numbers_inside_scope_and_skips_nested_disabled_scope_counts() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark heading_number:true heading_number_from:2 heading_number_depth:3 -->\n\
             <!-- kmark { -->\n\n\
             ## A\n\n\
             <!-- kmark heading_number:false -->\n\
             <!-- kmark { -->\n\n\
             ## B\n\
             ### B child\n\n\
             <!-- kmark } -->\n\n\
             ## C\n\
             ### C child\n\n\
             <!-- kmark } -->\n\n\
             ## Outside",
        );

        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">1.</span>A"));
        assert!(rendered_preview.html.contains(
            "<h2 data-source-line-start=\"8\" data-source-line-end=\"8\" id=\"b\">B</h2>"
        ));
        assert!(rendered_preview
            .html
            .contains("<h3 data-source-line-start=\"9\" data-source-line-end=\"9\" id=\"b-child\">B child</h3>"));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">2.</span>C"));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">2.1</span>C child"));
        assert!(rendered_preview.html.contains(
            "<h2 data-source-line-start=\"18\" data-source-line-end=\"18\" id=\"outside\">Outside</h2>"
        ));
        assert!(!rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">3.</span>Outside"));
    }

    #[test]
    fn applies_heading_number_depth_limit() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark heading_number:true heading_number_from:2 heading_number_depth:2 -->\n\
             <!-- kmark { -->\n\n\
             ## 概要\n\
             ### 背景\n\
             #### 詳細\n\
             <!-- kmark } -->",
        );

        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">1.</span>概要"));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">1.1</span>背景"));
        assert!(rendered_preview.html.contains(
            "<h4 data-source-line-start=\"5\" data-source-line-end=\"5\" id=\"詳細\">詳細</h4>"
        ));
    }

    #[test]
    fn renders_heading_number_patterns() {
        let dot_trailing = render_markdown_preview(
            "<!-- kmark heading_number:true heading_number_from:2 heading_number_depth:3 heading_number_pattern:dot_trailing -->\n\
             <!-- kmark { -->\n\n\
             ## 概要\n\
             ### 背景\n\
             #### 詳細\n\
             <!-- kmark } -->",
        );
        let hyphen = render_markdown_preview(
            "<!-- kmark heading_number:true heading_number_from:2 heading_number_depth:3 heading_number_pattern:hyphen -->\n\
             <!-- kmark { -->\n\n\
             ## 概要\n\
             ### 背景\n\
             #### 詳細\n\
             <!-- kmark } -->",
        );
        let chapter = render_markdown_preview(
            "<!-- kmark heading_number:true heading_number_from:2 heading_number_depth:3 heading_number_pattern:chapter -->\n\
             <!-- kmark { -->\n\n\
             ## 概要\n\
             ### 背景\n\
             #### 詳細\n\
             <!-- kmark } -->",
        );

        assert!(dot_trailing
            .html
            .contains("<span class=\"kmark-heading-number\">1.</span>概要"));
        assert!(dot_trailing
            .html
            .contains("<span class=\"kmark-heading-number\">1.1.</span>背景"));
        assert!(dot_trailing
            .html
            .contains("<span class=\"kmark-heading-number\">1.1.1.</span>詳細"));
        assert!(hyphen
            .html
            .contains("<span class=\"kmark-heading-number\">1</span>概要"));
        assert!(hyphen
            .html
            .contains("<span class=\"kmark-heading-number\">1-1</span>背景"));
        assert!(hyphen
            .html
            .contains("<span class=\"kmark-heading-number\">1-1-1</span>詳細"));
        assert!(chapter
            .html
            .contains("<span class=\"kmark-heading-number\">第1章</span>概要"));
        assert!(chapter
            .html
            .contains("<span class=\"kmark-heading-number\">1.1</span>背景"));
        assert!(chapter
            .html
            .contains("<span class=\"kmark-heading-number\">1.1.1</span>詳細"));
    }

    #[test]
    fn keeps_heading_number_counters_across_page_segments() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark heading_number:true heading_number_from:2 heading_number_depth:1 -->\n\
             <!-- kmark { -->\n\n\
             ## A\n\
             <!-- --- -->\n\
             ## B",
        );

        assert_eq!(rendered_preview.page_htmls.len(), 2);
        assert!(rendered_preview.page_htmls[0]
            .contains("<span class=\"kmark-heading-number\">1.</span>A"));
        assert!(rendered_preview.page_htmls[1]
            .contains("<span class=\"kmark-heading-number\">2.</span>B"));
    }

    #[test]
    fn applies_separated_heading_number_params_to_following_scope() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark heading_number:true -->\n\
             <!-- kmark heading_number_from:2 -->\n\
             <!-- kmark heading_number_depth:3 -->\n\
             <!-- kmark heading_number_pattern:dot -->\n\
             <!-- kmark { -->\n\n\
             # Title\n\
             ## A\n\
             ### B\n\
             <!-- kmark } -->",
        );

        assert!(rendered_preview.html.contains(
            "<h1 data-source-line-start=\"6\" data-source-line-end=\"6\" id=\"title\">Title</h1>"
        ));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">1.</span>A"));
        assert!(rendered_preview
            .html
            .contains("<span class=\"kmark-heading-number\">1.1</span>B"));
    }

    #[test]
    fn ignores_unknown_kmark_keys_invalid_values_and_unmatched_scope_end() {
        let rendered_preview = render_markdown_preview(
            "<!-- kmark } -->\n<!-- kmark unknown:abc style:width:999px onclick:alert(1) w:200 w:abc fit:cover fit:bad border_size:2 border_color:url(javascript:alert(1)) -->\n![](image.png)",
        );

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"2\" data-source-line-end=\"2\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"2\" data-source-line-end=\"2\" style=\"width:200px;border-width:2px;border-style:solid;\" /></p>"
        );
    }

    #[test]
    fn ignores_undefined_kmark_preset_use() {
        let rendered_preview =
            render_markdown_preview("<!-- kmark use:not_found -->\n![](image.png)");

        assert_eq!(
            rendered_preview.html,
            "<p data-source-line-start=\"1\" data-source-line-end=\"1\"><img src=\"image.png\" alt=\"\" data-source-line-start=\"1\" data-source-line-end=\"1\" /></p>"
        );
    }

    #[test]
    fn resolves_relative_images_against_windows_style_markdown_path() {
        let resolved_image_url =
            resolve_image_destination_url("image.png", Some("C:\\workspace\\docs\\notes.md"))
                .expect("resolved image url");

        assert_eq!(resolved_image_url, "file:///C:/workspace/docs/image.png");
    }

    fn create_temp_test_directory() -> PathBuf {
        let unique_suffix = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time before unix epoch")
            .as_nanos();
        let directory = std::env::temp_dir().join(format!("kmark-render-test-{unique_suffix}"));
        fs::create_dir_all(&directory).expect("failed to create temp directory");
        directory
    }
}
