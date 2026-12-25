//! Immutable, source-preserving analysis of the Markdown editor buffer.
//! All parser positions are byte offsets. Only the editor boundary uses UTF-16.
use super::{
    collect_markdown_line_spans, is_model_destination_url, is_page_break_line,
    is_video_destination_url, markdown_comment_index, markdown_options, parse_kmark_comment_body,
    protected_range_at, trim_kmark_quotes,
};
use crate::dummy::{Dummy, INLINE_OBJECT};
use crate::kmark_param_schema::{
    box_key, canonical_name, canonical_value, layout_local_key, param_spec, spacing_side, AXES,
    BOX_SIDES, KMARK_PARAM_SPECS, SPACING_FIELDS,
};
use pulldown_cmark::{CodeBlockKind, Event, Parser, Tag};
use std::collections::{BTreeMap, BTreeSet};
use std::ops::Range;

#[path = "kmark_format_edit.rs"]
mod edit;
#[path = "kmark_format_insert.rs"]
mod insert;
pub use insert::BlockInsert;
#[path = "kmark_format_ratio.rs"]
mod ratio;
pub use ratio::{RatioTarget, RatioWarning};
#[path = "kmark_ratio_sync.rs"]
mod ratio_sync;
pub use ratio_sync::RatioSource;
#[cfg(test)]
#[path = "kmark_format_tests.rs"]
mod tests;

type Values = BTreeMap<String, String>;
type Styles = BTreeMap<String, (String, &'static str)>;

/// Expand only declarations that supply other controls. Explicit values are
/// inserted last so editing one field never writes derived values into source.
fn expand_spacing(styles: &mut Styles, direct: &Values) {
    let mut fields = BTreeMap::<&str, super::BoxSpacing>::new();
    for (key, value) in direct {
        if SPACING_FIELDS.contains(&key.as_str()) {
            let spacing = fields.entry(key).or_default();
            spacing.shorthand = Some(value.clone());
        } else if let Some((field, index)) = spacing_side(key) {
            if index >= BOX_SIDES.len() {
                fields.entry(field).or_default().set(index, value.clone());
            }
        }
    }
    for (field, spacing) in fields {
        if spacing.shorthand.is_some() {
            clear_inherited_axes(styles, field);
            spacing.components(|axis, value| {
                if AXES.contains(&axis) {
                    styles.insert(format!("{field}_{axis}"), (value.to_owned(), "parent"));
                }
            });
        }
        for (side, value) in BOX_SIDES.into_iter().zip(spacing.resolved()) {
            if let Some(value) = value {
                styles.insert(format!("{field}_{side}"), (value.to_owned(), "parent"));
            }
        }
    }
}

fn clear_inherited_axes(styles: &mut Styles, field: &str) {
    for axis in AXES {
        styles.remove(&format!("{field}_{axis}"));
    }
}

/// An asymmetric child shorthand has no single x or y value. Do not show
/// an inherited axis in its place once the child has replaced both edges.
fn overlay_styles(styles: &mut Styles, layer: &Styles) {
    for field in layer
        .keys()
        .filter(|key| SPACING_FIELDS.contains(&key.as_str()))
    {
        clear_inherited_axes(styles, field);
    }
    styles.extend(layer.clone());
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FormatRange {
    pub anchor: usize,
    pub head: usize,
}

#[derive(Debug, PartialEq, Eq)]
pub struct FormatChange {
    pub from: usize,
    pub to: usize,
    pub insert: String,
}

#[derive(Debug)]
pub struct FormatEdit {
    pub changes: Vec<FormatChange>,
    pub ranges: Vec<FormatRange>,
    /// Replayable fields only. Neither source ranges nor text typed by the
    /// author are part of the operation's format.
    pub applied: Option<(FormatScope, Values)>,
}

impl FormatEdit {
    fn with_applied(mut self, scope: FormatScope, values: &Values) -> Self {
        if !self.changes.is_empty() {
            let fields = values
                .iter()
                .map(|(key, raw)| {
                    let canonical = if key == "ratio" {
                        crate::kmark_ratio::Ratio::parse(raw)
                            .map_or_else(|| raw.to_owned(), |ratio| ratio.canonical())
                    } else {
                        canonical_value(key, raw).to_owned()
                    };
                    (canonical_name(key).to_owned(), canonical)
                })
                .collect();
            self.applied = Some((scope, fields));
        }
        self
    }
}

#[derive(Debug)]
pub enum FormatAction {
    Set,
    Markdown(MarkdownCommand),
    /// Internal rewrite while a table's columns are changing. At this point
    /// the old column count still describes the indexed source.
    TableColumns,
    Clear,
    Toggle,
    Wrap,
    Insert(String),
    Migrate,
    MigrateItalic,
}

/// Source edits for the Markdown toolbar, independent of kMark directives.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MarkdownCommand {
    Heading(u8),
    Bullet,
    Ordered,
    Task,
    Quote,
    InlineCode,
    Fence,
    Link,
    Rule,
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum FormatScope {
    Auto,
    Inline,
    Block,
    Scope,
    Page,
    Document,
    Section,
    Selection,
}

#[derive(Debug)]
pub struct FormatParam {
    pub value: Option<String>,
    pub mixed: bool,
    pub source: &'static str,
    pub applicable: bool,
}

#[derive(Debug)]
pub struct FormatInspection {
    pub target: &'static str,
    pub ratio_table: Option<RatioTarget>,
    pub ratio_layout: RatioTarget,
    pub targets: BTreeSet<&'static str>,
    pub params: BTreeMap<&'static str, FormatParam>,
    pub presets: Vec<String>,
    pub has_page_scope: bool,
    pub can_type: bool,
    pub protected: bool,
}

/// Availability depends on the target, never on a partly entered value.
/// Each partition retains schema order, including for cross-category search.
#[derive(Debug, Default)]
pub struct FormatDetails {
    pub available: Vec<&'static str>,
    pub unavailable: Vec<&'static str>,
    pub available_groups: BTreeSet<&'static str>,
    pub table_ratio: bool,
}

impl FormatInspection {
    pub fn details(&self) -> FormatDetails {
        // The extra ratio row in Table must never enable Table for a layout.
        let table_ratio = !self.protected
            && self.targets.len() == 1
            && self.targets.contains("table")
            && self.ratio_table.as_ref().is_some_and(|t| t.count > 0);
        let mut details = FormatDetails {
            table_ratio,
            ..Default::default()
        };
        if table_ratio {
            details.available_groups.insert("table");
        }
        // Images use the shared box controls and have no dedicated fields.
        if !self.protected && self.targets.len() == 1 && self.targets.contains("image") {
            details.available_groups.insert("image");
        }
        for spec in KMARK_PARAM_SPECS {
            let available = self.params[spec.name].applicable
                && match spec.name {
                    "use" => !self.presets.is_empty(),
                    "ratio" => self.ratio_layout.count > 0 || table_ratio,
                    _ => true,
                };
            if available {
                details.available_groups.insert(spec.group);
                details.available.push(spec.name);
            } else {
                details.unavailable.push(spec.name);
            }
        }
        details
    }
}

#[derive(Debug)]
struct Line {
    start: usize,
    end: usize,
    next: usize,
    first: usize,
    last: usize,
    target: &'static str,
    // A standalone directive is a block itself, never a prelude to the next line.
    standalone: bool,
    marker: Option<usize>,
    page_break: bool,
}

#[derive(Debug)]
struct Token {
    key: String,
    value: String,
    grouped: bool,
    span: Range<usize>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kind {
    Single,
    Open,
    Close,
    Define,
}

#[derive(Debug)]
struct Marker {
    span: Range<usize>,
    line: usize,
    last_line: usize,
    args: usize,
    inline: bool,
    kind: Kind,
    pair: Option<usize>,
    inline_limit: usize,
    tokens: Vec<Token>,
}

impl Marker {
    fn sample(&self) -> Option<Dummy> {
        if self.kind != Kind::Single {
            return None;
        }
        self.tokens
            .iter()
            .rev()
            .find_map(|t| Dummy::from_field(&t.key, &t.value))
    }

    fn has(&self, name: &str) -> bool {
        self.tokens.iter().any(|t| t.key == name)
    }

    fn page(&self) -> bool {
        self.tokens.iter().any(|t| page_key(&t.key))
    }
}

fn page_key(key: &str) -> bool {
    key.starts_with("page_") && key != "page_valign"
}

fn text_key(key: &str) -> bool {
    !matches!(key, "use" | "define")
        && param_spec(key).is_some_and(|s| s.group != "dummy" && s.contexts.contains(&"inline"))
}

/// Box, placement and text directives at the head apply to the entire
/// source block. Media, table, dummy and TOC controls stay on their target.
fn block_key(key: &str) -> bool {
    layout_local_key(key) || text_key(key) || key == "page_valign"
}

fn scan_tokens(body: &str, offset: usize, inline: bool) -> Vec<Token> {
    let syntax = crate::parse_kmark_directive(body);
    syntax
        .active(body)
        .map(|(node, raw)| {
            let key = node.key.as_str();
            let canonical = match (canonical_name(key), inline) {
                ("block_background", true) if matches!(key, "bg" | "background") => {
                    "text_background"
                }
                (name, _) => name,
            };
            let value = canonical_value(
                canonical,
                trim_kmark_quotes(&crate::kmark_syntax::decoded_spacing(raw)),
            )
            .to_owned();
            Token {
                key: canonical.to_owned(),
                value,
                grouped: node.parent.is_some(),
                span: offset + node.name.start..offset + node.value.as_ref().unwrap().end,
            }
        })
        .collect()
}

/// Keep the parsed delimiter as well as its effective style. In ___word___
/// both nested spans may be underlined but their delimiters differ in size.
struct MarkdownSpan {
    range: Range<usize>,
    token: &'static str,
    key: &'static str,
    value: &'static str,
}

/// One snapshot per editor document revision and syntax. Reusing this value on selection changes
/// avoids running the Markdown parser and scanning code fences on every cursor move.
pub struct FormatDocument {
    text: String,
    syntax: crate::MarkdownSyntax,
    table_columns: BTreeMap<usize, usize>,
    table_ranges: Vec<Range<usize>>,
    blocks: super::BlockIndex,
    layout_counts: BTreeMap<usize, usize>,
    // Indexed by opening marker. The adjacent single directives describe
    // the layout's own box; they must not become child defaults.
    layout_preludes: BTreeMap<usize, Styles>,
    lines: Vec<Line>,
    markers: Vec<Marker>,
    protected: Vec<Range<usize>>,
    runs: Vec<Range<usize>>,
    non_text: Vec<Range<usize>>,
    markdown: Vec<MarkdownSpan>,
    markdown_ends: Vec<usize>,
    non_ascii: Vec<(usize, usize)>,
    layers: Vec<Layer>,
    layer_ends: Vec<usize>,
    definitions: Vec<(usize, String)>,
    eol: &'static str,
}

impl FormatDocument {
    pub fn new(text: String) -> Self {
        Self::new_with_syntax(text, crate::MarkdownSyntax::default())
    }

    pub fn new_with_syntax(text: String, syntax: crate::MarkdownSyntax) -> Self {
        let mut lines: Vec<_> = collect_markdown_line_spans(&text)
            .iter()
            .enumerate()
            .map(|(n, l)| Line {
                start: l.start,
                end: l.content_end,
                next: l.end,
                first: n,
                last: n,
                target: "text",
                standalone: false,
                marker: None,
                page_break: false,
            })
            .collect();
        if lines.is_empty() || text.ends_with('\n') {
            let n = lines.len();
            lines.push(Line {
                start: text.len(),
                end: text.len(),
                next: text.len(),
                first: n,
                last: n,
                target: "text",
                standalone: false,
                marker: None,
                page_break: false,
            });
        }
        let mut non_ascii = vec![(0, 0)];
        let mut u = 0;
        for (byte, ch) in text.char_indices() {
            u += ch.len_utf16();
            if !ch.is_ascii() {
                non_ascii.push((byte + ch.len_utf8(), u));
            }
        }
        let eol = if text.contains("\r\n") { "\r\n" } else { "\n" };
        let comments = markdown_comment_index(&text);
        let blocks = super::BlockIndex::new(&text, &comments, &Default::default());
        let mut doc = Self {
            text,
            syntax,
            table_columns: BTreeMap::new(),
            table_ranges: Vec::new(),
            blocks,
            layout_counts: BTreeMap::new(),
            layout_preludes: BTreeMap::new(),
            lines,
            markers: Vec::new(),
            protected: comments.protected,
            runs: Vec::new(),
            markdown: Vec::new(),
            markdown_ends: Vec::new(),
            non_text: Vec::new(),
            non_ascii,
            eol,
            layers: Vec::new(),
            layer_ends: Vec::new(),
            definitions: Vec::new(),
        };
        doc.index_markers(&comments.standalone);
        doc.index_markdown();
        // Loose lists and quotes may contain several source blocks. Keep
        // element-specific targets local to the portion between blank lines.
        for (n, line) in doc.lines.iter_mut().enumerate() {
            if line.marker.is_none() {
                if let Some(block) = doc.blocks.at(n) {
                    line.first = line.first.max(block.first);
                    line.last = line.last.min(block.last);
                } else {
                    line.first = n;
                    line.last = n;
                }
            }
        }
        doc.index_layers();
        doc.index_layout_counts();
        doc
    }

    /// Use the same parsed ranges as formatting, including the original container prefixes.
    pub fn edit_tables(&self) -> Vec<crate::table_format::EditTable> {
        self.table_ranges
            .iter()
            .filter_map(|range| {
                crate::table_format::edit_table(&self.text, range.clone(), |at| self.utf16(at))
            })
            .collect()
    }

    /// Highlight the parsed source, including delimiters, in UTF-16 coordinates.
    /// Passing the resolved mark keeps nested emphasis independent of spelling.
    pub fn emphasis_spans(&self) -> Vec<(usize, usize, &'static str)> {
        self.markdown
            .iter()
            .filter_map(|span| {
                let mark = match span.key {
                    "font_style" => "italic",
                    "font_weight" => "bold",
                    "underline" => "underline",
                    _ => return None,
                };
                Some((
                    self.utf16(span.range.start),
                    self.utf16(span.range.end),
                    mark,
                ))
            })
            .collect()
    }

    /// Number of safe, paired replacements for the explicit migration command.
    /// Reading or opening a document never rewrites the source.
    pub fn legacy_italic_count(&self) -> usize {
        self.legacy_italic_ranges().len()
    }

    fn legacy_italic_ranges(&self) -> BTreeSet<(usize, usize)> {
        // The Markdown parser always emits standard emphasis events. Syntax
        // preferences change their displayed style, never their source token.
        let mut candidates: BTreeSet<_> = self
            .markdown
            .iter()
            .filter(|span| span.token == "_")
            .map(|span| (span.range.start, span.range.end))
            .collect();
        // Asterisks can combine with adjacent delimiters, e.g. *_word_*
        // would become strong. Drop ambiguous pairs and validate the reduced
        // set once more. The replacement preserves byte and UTF-16 offsets.
        for _ in 0..2 {
            if candidates.is_empty() {
                break;
            }
            let mut text = self.text.clone();
            for &(start, end) in &candidates {
                text.replace_range(start..start + 1, "*");
                text.replace_range(end - 1..end, "*");
            }
            let next = Self::new_with_syntax(text, self.syntax);
            if self.runs == next.runs
                && self.non_text == next.non_text
                && self.markdown.len() == next.markdown.len()
                && self.markdown.iter().zip(&next.markdown).all(|(old, new)| {
                    let token = if candidates.contains(&(old.range.start, old.range.end)) {
                        "*"
                    } else {
                        old.token
                    };
                    old.range == new.range && new.token == token
                })
            {
                return candidates;
            }
            let count = candidates.len();
            candidates.retain(|&(start, end)| {
                next.markdown
                    .binary_search_by_key(&start, |span| span.range.start)
                    .is_ok_and(|i| {
                        next.markdown[i].range.end == end && next.markdown[i].token == "*"
                    })
            });
            if candidates.len() == count {
                break;
            }
        }
        BTreeSet::new()
    }

    fn byte(&self, offset: usize) -> Result<usize, &'static str> {
        let (b, u) = self.non_ascii[self.non_ascii.partition_point(|p| p.1 <= offset) - 1];
        let byte = b.checked_add(offset - u).ok_or("選択位置が不正")?;
        if !self.text.is_char_boundary(byte) {
            return Err("選択位置が文字の途中または文書外");
        }
        Ok(byte)
    }

    fn utf16(&self, offset: usize) -> usize {
        let (b, u) = self.non_ascii[self.non_ascii.partition_point(|p| p.0 <= offset) - 1];
        u + (offset - b)
    }

    fn selections(&self, ranges: &[FormatRange]) -> Result<Vec<Range<usize>>, &'static str> {
        if ranges.is_empty() {
            return Err("選択範囲なし");
        }
        ranges
            .iter()
            .map(|r| Ok(self.byte(r.anchor.min(r.head))?..self.byte(r.anchor.max(r.head))?))
            .collect()
    }

    fn line(&self, pos: usize) -> usize {
        self.lines
            .partition_point(|l| l.start <= pos)
            .saturating_sub(1)
    }

    fn is_protected(&self, pos: usize) -> bool {
        protected_range_at(&self.protected, pos).is_some()
    }

    /// A sample has its own editable target, even inside a list or table.
    /// Its closing boundary belongs to the following text.
    fn inline_sample(&self, range: &Range<usize>) -> Option<(usize, Dummy)> {
        let i = self.markers.partition_point(|m| m.span.end <= range.start);
        let m = self.markers.get(i)?;
        if !m.inline || range.start < m.span.start || range.end > m.span.end {
            return None;
        }
        m.sample().map(|sample| (i, sample))
    }

    fn index_markers(&mut self, blocks: &[Range<usize>]) {
        let mut stacks: [Vec<usize>; 2] = Default::default();
        let mut blocks = blocks.iter().peekable();
        for n in 0..self.lines.len() {
            let l = &self.lines[n];
            if l.marker.is_some() {
                continue;
            }
            let line = &self.text[l.start..l.end];
            if is_page_break_line(line) && !self.is_protected(l.start) {
                self.lines[n].page_break = true;
                continue;
            }
            if line.trim().is_empty() {
                stacks[1].clear();
            }
            let mut cursor = l.start;
            let mut standalone = None;
            while cursor < l.end {
                let Some(rel) = self.text[cursor..l.end].find("<!--") else {
                    break;
                };
                let start = cursor + rel;
                while blocks.next_if(|range| range.start < start).is_some() {}
                let block = blocks.next_if(|range| range.start == start);
                if let Some(span) = block {
                    cursor = span.end;
                } else if let Some(close) = self.text[start + 4..l.end].find("-->") {
                    cursor = start + 4 + close + 3;
                } else {
                    break;
                }
                if self.is_protected(start) {
                    continue;
                }
                let raw = &self.text[start..cursor];
                let Some(body) = parse_kmark_comment_body(raw) else {
                    continue;
                };
                let inline = block.is_none();
                let (args, opens, closes) = super::kmark_scope_body(body);
                let offset = start + (args.as_ptr() as usize - raw.as_ptr() as usize);
                let tokens = scan_tokens(args, offset, inline);
                let kind = if closes {
                    Kind::Close
                } else if opens {
                    Kind::Open
                } else if tokens.iter().any(|t| t.key == "define") {
                    Kind::Define
                } else {
                    Kind::Single
                };
                let index = self.markers.len();
                let stack = &mut stacks[usize::from(inline)];
                let pair = match kind {
                    Kind::Open => {
                        stack.push(index);
                        None
                    }
                    Kind::Close => stack.pop(),
                    _ => None,
                };
                if let Some(open) = pair {
                    self.markers[open].pair = Some(index);
                }
                self.markers.push(Marker {
                    span: start..cursor,
                    line: n,
                    last_line: self.line(cursor - 1),
                    args: offset,
                    inline,
                    kind,
                    pair,
                    tokens,
                    inline_limit: usize::MAX,
                });
                if !inline {
                    standalone = Some(index);
                }
            }
            if let Some(index) = standalone {
                let last = self.markers[index].last_line;
                for l in &mut self.lines[n..=last] {
                    l.marker = Some(index);
                    l.first = n;
                    l.last = last;
                }
            }
        }
    }

    fn index_markdown(&mut self) {
        // Match the renderer's removal of comments while retaining a map to the original bytes.
        let mut plain = String::new();
        let mut gaps = Vec::new();
        let mut prev = 0;
        for m in &self.markers {
            plain.push_str(&self.text[prev..m.span.start]);
            prev = m.span.end;
            if m.inline && m.sample().is_some() {
                plain.push_str(INLINE_OBJECT);
                // Both ends of this single Unicode character map to the
                // original marker, even when it touches other directives.
                gaps.push((plain.len() - 1, prev - plain.len()));
            } else {
                gaps.push((plain.len(), prev - plain.len()));
            }
        }
        plain.push_str(&self.text[prev..]);
        let original = |offset: usize, after: bool| {
            let i = gaps.partition_point(|&(at, _)| at < offset || (at == offset && after));
            offset + if i == 0 { 0 } else { gaps[i - 1].1 }
        };
        let mut bound = None;
        let mut image_end = 0;
        let mut underlines = super::UnderlinePairs::default();
        for (event, range) in Parser::new_ext(&plain, markdown_options()).into_offset_iter() {
            if let Some([open, close]) = underlines.observe(&event, &range) {
                self.markdown.push(MarkdownSpan {
                    range: original(open.start, true)..original(close.end, false),
                    token: "<u>",
                    key: "underline",
                    value: "true",
                });
            }
            let start = original(range.start, true);
            let end = original(range.end, false);
            if end <= start {
                continue;
            }
            let first = self.line(start);
            let last = self.line(end - 1);
            if matches!(
                &event,
                Event::Start(Tag::Paragraph | Tag::TableCell | Tag::Heading { .. } | Tag::Item)
            ) {
                let from = original(range.start, false);
                let until = original(range.end, true);
                let offset = self.markers.partition_point(|m| m.span.start < from);
                for m in self.markers[offset..]
                    .iter_mut()
                    .take_while(|m| m.span.start < until)
                {
                    if m.inline {
                        m.inline_limit = m.inline_limit.min(until);
                    }
                }
            }
            if !underlines.text_suppressed() {
                let raw = &plain[range.clone()];
                let style = match &event {
                    Event::Start(Tag::Strong) => Some((
                        if raw.starts_with('_') { "__" } else { "**" },
                        "font_weight",
                        "bold",
                    )),
                    Event::Start(Tag::Emphasis) => Some((
                        if raw.starts_with('_') { "_" } else { "*" },
                        "font_style",
                        "italic",
                    )),
                    Event::Start(Tag::Strikethrough) => Some((
                        if raw.starts_with("~~") { "~~" } else { "~" },
                        "strike",
                        "true",
                    )),
                    _ => None,
                };
                if let Some((token, key, value)) = style {
                    let (key, value) = if self.syntax.underline_delimiter(token) {
                        ("underline", "true")
                    } else {
                        (key, value)
                    };
                    self.markdown.push(MarkdownSpan {
                        range: start..end,
                        token,
                        key,
                        value,
                    });
                }
            }
            let target = match &event {
                Event::Start(Tag::Heading { .. }) => Some("heading"),
                Event::Start(Tag::Table(alignments)) => {
                    self.table_ranges.push(start..end);
                    self.table_columns.insert(first, alignments.len());
                    Some("table")
                }
                Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(lang))) => {
                    Some(match lang.split_whitespace().next() {
                        Some("mermaid") => "mermaid",
                        Some("plantuml" | "puml") => "plantuml",
                        _ => "code",
                    })
                }
                Event::Start(Tag::CodeBlock(_)) => Some("code"),
                Event::Start(Tag::Paragraph | Tag::List(_) | Tag::BlockQuote(_)) => Some("text"),
                Event::Start(Tag::Item) => {
                    // An intervening directive can target one item inside
                    // a list that the Markdown parser kept intact.
                    if first > 0
                        && self.lines[first - 1]
                            .marker
                            .is_some_and(|i| self.markers[i].kind == Kind::Single)
                    {
                        for line in &mut self.lines[first..=last] {
                            line.first = first;
                            line.last = last;
                        }
                    }
                    None
                }
                Event::Start(Tag::Image { dest_url, .. }) => {
                    self.non_text.push(start..end);
                    // An inline illustration in a cell must not turn the row into an image block.
                    if self.lines[first].target == "table" {
                        continue;
                    }
                    if start < image_end {
                        continue;
                    }
                    image_end = end;
                    let kind = if is_video_destination_url(dest_url) {
                        "video"
                    } else if is_model_destination_url(dest_url) {
                        "model"
                    } else {
                        "image"
                    };
                    let l = &mut self.lines[first];
                    l.target = kind;
                    l.first = first;
                    l.last = last;
                    None
                }
                Event::Start(Tag::Link { .. }) => {
                    self.non_text.push(start..end);
                    None
                }
                Event::InlineHtml(_) | Event::Html(_) => {
                    self.non_text.push(start..end);
                    None
                }
                Event::Text(_) if underlines.text_suppressed() => {
                    self.non_text.push(start..end);
                    None
                }
                Event::Text(_) if !self.is_protected(start) => {
                    let mut from = start;
                    for m in &self.markers[self.markers.partition_point(|m| m.span.end <= start)..]
                    {
                        if m.span.start >= end {
                            break;
                        }
                        if from < m.span.start {
                            self.runs.push(from..m.span.start);
                        }
                        if m.inline && matches!(m.sample(), Some(Dummy::Text(_))) {
                            self.runs.push(m.span.clone());
                        }
                        from = m.span.end;
                    }
                    if from < end {
                        self.runs.push(from..end);
                    }
                    None
                }
                _ => None,
            };
            if let Some(kind) = target {
                if bound.is_some_and(|until| start < until) {
                    continue;
                }
                bound = Some(end);
                for line in &mut self.lines[first..=last] {
                    line.first = first;
                    line.last = last;
                    line.target = kind;
                }
            }
        }
        // An HTML pair becomes known only at its closing tag. Restore the
        // source order expected by styles_at and its prefix maximum index.
        self.markdown.sort_unstable_by_key(|span| span.range.start);
        let mut end = 0;
        for span in &self.markdown {
            end = end.max(span.range.end);
            self.markdown_ends.push(end);
        }
        let mut chain_start = 0;
        for (i, m) in self.markers.iter().enumerate() {
            if m.inline || m.kind != Kind::Single {
                chain_start = i + 1;
                continue;
            }
            if i > 0 && m.line != self.markers[i - 1].last_line + 1 {
                chain_start = i;
            }
            if let Some(sample) = m.sample() {
                for l in &mut self.lines[self.markers[chain_start].line..=m.last_line] {
                    l.target = sample.target();
                    l.standalone = true;
                    l.first = self.markers[chain_start].line;
                    l.last = m.last_line;
                }
                chain_start = i + 1;
                continue;
            }
            if self.markers.get(i + 1).is_some_and(|next| {
                !next.inline && next.kind == Kind::Single && next.line == m.last_line + 1
            }) {
                continue;
            }
            if self.markers[chain_start..=i]
                .iter()
                .flat_map(|m| &m.tokens)
                .rev()
                .find(|t| t.key == "toc")
                .is_some_and(|t| t.value == "true")
            {
                for l in &mut self.lines[self.markers[chain_start].line..=m.last_line] {
                    l.target = "toc";
                    l.standalone = true;
                    l.first = self.markers[chain_start].line;
                    l.last = m.last_line;
                }
            }
            chain_start = i + 1;
        }
    }
}

#[derive(Debug)]
struct Layer {
    range: Range<usize>,
    marker: usize,
    styles: Styles,
    page: bool,
}

impl FormatDocument {
    /// Resolve an adjacent chain only once. A preset definition cannot also be
    /// the direct directive of a later element.
    fn chain(&self, mut line: usize) -> Range<usize> {
        let end = line;
        while line > 0 {
            let Some(m) = self.lines[line - 1].marker.map(|i| &self.markers[i]) else {
                break;
            };
            if m.kind != Kind::Single || self.lines[line - 1].standalone {
                break;
            }
            line = m.line;
        }
        line..end
    }

    fn target_line(&self, n: usize) -> usize {
        let mut at = n;
        while let Some(index) = self.lines[at].marker {
            if self.lines[at].standalone
                || self.markers[index].last_line + 1 == self.lines.len()
                || matches!(self.markers[index].kind, Kind::Define | Kind::Close)
            {
                break;
            }
            at = self.markers[index].last_line + 1;
        }
        self.lines[at].first
    }

    fn group_end<'a>(&'a self, m: &'a Marker) -> &'a Marker {
        let mut group = m;
        while !group.inline && group.kind == Kind::Single {
            if self.lines[group.line].standalone && self.lines[group.line].last == group.last_line {
                break;
            }
            let Some(next) = self.lines.get(group.last_line + 1).and_then(|l| l.marker) else {
                break;
            };
            group = &self.markers[next];
        }
        group
    }

    fn index_layers(&mut self) {
        let mut presets = BTreeMap::<String, Styles>::new();
        let mut pending = Values::new();
        let mut group_start = 0;
        let mut pages = Vec::<(usize, usize)>::new();
        let mut scope = Vec::new();
        for (i, m) in self.markers.iter().enumerate() {
            if m.kind == Kind::Close {
                if !m.inline && m.pair.is_some() {
                    scope.pop();
                }
                pending.clear();
                continue;
            }
            if pending.is_empty()
                || m.inline
                || i == 0
                || self.markers[i - 1].last_line + 1 != m.line
            {
                pending.clear();
                group_start = m.span.start;
            }
            let head = self
                .blocks
                .at(m.line)
                .filter(|b| b.start == self.line(group_start));
            let compound_target = head.filter(|b| {
                b.first == m.line
                    && b.last > m.pair.map_or(m.last_line, |i| self.markers[i].last_line)
                    && (m.kind == Kind::Open || self.lines[m.line].standalone)
            });
            let mut preceding = if (m.kind == Kind::Open || compound_target.is_some()) && !m.inline
            {
                std::mem::take(&mut pending)
            } else {
                Values::new()
            };
            for t in &m.tokens {
                if m.inline && matches!(t.key.as_str(), "align" | "valign") && m.sample().is_none()
                {
                    continue;
                }
                let key = t.key.as_str();
                if crate::kmark_param_schema::is_valid_kmark_value(key, &t.value) {
                    pending.insert(key.to_owned(), t.value.clone());
                }
            }
            if !m.inline
                && m.kind == Kind::Single
                && (!self.lines[m.line].standalone || self.lines[m.line].last > m.last_line)
                && self
                    .lines
                    .get(m.last_line + 1)
                    .and_then(|l| l.marker)
                    .is_some_and(|i| self.markers[i].kind != Kind::Close)
            {
                continue;
            }
            let mut direct = std::mem::take(&mut pending);
            let preset = |values: &Values| values.get("use").and_then(|name| presets.get(name));
            let mut styles = Styles::new();
            if let Some(b) = compound_target.filter(|_| !preceding.is_empty()) {
                // A layout or dummy at the head has its own local fields.
                // Only the separate prelude may decorate the surrounding run.
                let mut shared = preset(&preceding).cloned().unwrap_or_default();
                expand_spacing(&mut shared, &preceding);
                shared.extend(
                    preceding
                        .iter()
                        .map(|(k, v)| (k.clone(), (v.clone(), "direct"))),
                );
                // Resolving a preset for its shared fields must not discard
                // a ratio, media options or other fields on its first target.
                shared.retain(|key, value| {
                    let common = block_key(key);
                    if !common && value.1 == "preset" {
                        styles.insert(key.clone(), value.clone());
                    }
                    common
                });
                preceding.retain(|key, _| !block_key(key));
                if !shared.is_empty() {
                    self.layers.push(Layer {
                        range: group_start..self.lines[b.last].end + 1,
                        marker: i.saturating_sub(1),
                        styles: shared,
                        page: false,
                    });
                }
            }
            if !preceding.is_empty() {
                let layout = [&preceding, &direct].into_iter().any(|values| {
                    ["layout", "ratio", "gap", "wrap"].iter().any(|&key| {
                        values.contains_key(key)
                            || preset(values).is_some_and(|s| s.contains_key(key))
                    })
                });
                if layout {
                    let mut outer = preset(&preceding).cloned().unwrap_or_default();
                    expand_spacing(&mut outer, &preceding);
                    outer.extend(preceding.into_iter().map(|(k, v)| (k, (v, "direct"))));
                    styles.extend(outer.iter().filter(|(key, _)| !layout_local_key(key)).map(
                        |(key, (value, origin))| {
                            // A prelude is direct on the layout itself, but its
                            // ratio must not become a table's own column ratio.
                            let source = if *origin == "direct" {
                                "scope"
                            } else {
                                *origin
                            };
                            (key.clone(), (value.clone(), source))
                        },
                    ));
                    self.layout_preludes.insert(i, outer);
                } else {
                    preceding.append(&mut direct);
                    direct = preceding;
                }
            }
            if let Some(local) = preset(&direct) {
                overlay_styles(&mut styles, local);
            }
            let definition = direct.remove("define");
            // Expose inherited components as effective values without writing
            // implicit child keys to the document or masking explicit overrides.
            expand_spacing(&mut styles, &direct);
            // An inline sample owns just its source comment, never the
            // enclosing paragraph or siblings in the same table row.
            if m.inline && m.kind != Kind::Open {
                if m.sample().is_some() {
                    styles.extend(direct.into_iter().map(|(k, v)| (k, (v, "direct"))));
                    self.layers.push(Layer {
                        range: m.span.clone(),
                        marker: i,
                        styles,
                        page: false,
                    });
                }
                continue;
            }
            if let Some(name) = definition.filter(|_| m.kind == Kind::Define) {
                styles.extend(
                    direct
                        .into_iter()
                        .filter(|(k, _)| {
                            param_spec(k).is_some_and(|s| s.contexts.contains(&"definition"))
                        })
                        .map(|(k, v)| (k, (v, "preset"))),
                );
                self.definitions.push((m.span.end, name.clone()));
                presets.insert(name, styles);
                continue;
            }
            let origin = if m.kind == Kind::Open && !m.inline {
                "scope"
            } else {
                "direct"
            };
            styles.extend(direct.into_iter().map(|(k, v)| (k, (v, origin))));
            if m.kind == Kind::Open && !m.inline && styles.contains_key("ratio") {
                styles
                    .entry("layout".into())
                    .or_insert_with(|| ("row".into(), "parent"));
            }
            let bound = |index: usize| {
                self.markers[index]
                    .pair
                    .map_or(self.text.len() + 1, |id| self.markers[id].span.start)
            };
            let target = &self.lines[self.target_line(m.line)];
            let end = if m.kind == Kind::Open {
                bound(i).min(m.inline_limit)
            } else {
                self.lines[target.last].end + 1
            };
            let page = styles.iter().any(|(k, _)| page_key(k));
            if m.kind == Kind::Single && page {
                let mut page_styles = Styles::new();
                styles.retain(|k, v| {
                    if page_key(k) {
                        page_styles.insert(k.clone(), v.clone());
                        false
                    } else {
                        true
                    }
                });
                let parent_end = scope.last().map_or(self.text.len() + 1, |&j| bound(j));
                // A persistent directive is scoped to the surrounding block, including subsequent pages.
                pages.retain(|&(depth, j)| {
                    depth <= scope.len() && self.layers[j].range.end > m.span.start
                });
                if let Some(&(_, j)) = pages.last().filter(|(depth, _)| *depth == scope.len()) {
                    let mut merged = self.layers[j].styles.clone();
                    overlay_styles(&mut merged, &page_styles);
                    page_styles = merged;
                    self.layers[j].range.end = group_start;
                    pages.pop();
                }
                pages.push((scope.len(), self.layers.len()));
                self.layers.push(Layer {
                    range: group_start..parent_end,
                    marker: i,
                    styles: page_styles,
                    page: true,
                });
            }
            if m.kind == Kind::Open && !m.inline {
                scope.push(i);
            }
            let start = if m.inline { m.span.end } else { group_start };
            if m.kind == Kind::Single && !m.inline {
                if let Some(block) = head.filter(|b| !target.standalone && b.last > target.last) {
                    let mut shared = Styles::new();
                    styles.retain(|key, value| {
                        if block_key(key) {
                            shared.insert(key.clone(), value.clone());
                            false
                        } else {
                            true
                        }
                    });
                    if !shared.is_empty() {
                        self.layers.push(Layer {
                            range: start..self.lines[block.last].end + 1,
                            marker: i,
                            styles: shared,
                            page: false,
                        });
                    }
                }
            }
            if start <= end && (m.kind == Kind::Open || !styles.is_empty()) {
                self.layers.push(Layer {
                    range: start..end,
                    marker: i,
                    styles,
                    page: page && m.kind == Kind::Open,
                });
            }
        }
        let mut max = 0;
        for layer in &self.layers {
            max = max.max(layer.range.end);
            self.layer_ends.push(max);
        }
    }

    fn layers_at(&self, pos: usize) -> impl DoubleEndedIterator<Item = &Layer> {
        let first = self.layer_ends.partition_point(|end| *end < pos);
        let last = self
            .layers
            .partition_point(|layer| layer.range.start <= pos);
        self.layers[first..last].iter().filter(move |layer| {
            layer.range.contains(&pos)
                || (layer.range.end == pos
                    && self.markers[layer.marker].inline
                    && self.markers[layer.marker].kind == Kind::Open)
        })
    }

    fn styles_at(&self, pos: usize) -> Styles {
        let mut result = Styles::new();
        let first = self.markdown_ends.partition_point(|end| *end <= pos);
        for span in &self.markdown[first..] {
            if span.range.start > pos {
                break;
            }
            if span.range.contains(&pos) {
                result.insert(span.key.to_string(), (span.value.to_string(), "markdown"));
            }
        }
        for l in self.layers_at(pos) {
            if let Some(outer) = self.layout_preludes.get(&l.marker) {
                if pos < self.markers[l.marker].span.start {
                    overlay_styles(&mut result, outer);
                    continue;
                }
            }
            if self.markers[l.marker].kind == Kind::Open
                && ["layout", "gap", "wrap"]
                    .iter()
                    .any(|&key| l.styles.contains_key(key))
            {
                result.retain(|key, _| {
                    !box_key(key) && !matches!(key.as_str(), "layout" | "ratio" | "gap" | "wrap")
                });
            }
            overlay_styles(&mut result, &l.styles);
        }
        if self.lines[self.target_line(self.line(pos))].target == "table"
            && result
                .get("ratio")
                .is_some_and(|(_, origin)| *origin != "direct")
            && !self.layers_at(pos).any(|l| {
                self.markers[l.marker].kind == Kind::Single && l.styles.contains_key("ratio")
            })
        {
            result.remove("ratio");
        }
        result
    }

    fn visible(&self, r: &Range<usize>) -> Vec<Range<usize>> {
        let start = self.runs.partition_point(|p| p.end <= r.start);
        self.runs[start..]
            .iter()
            .take_while(|p| p.start < r.end)
            .map(|p| p.start.max(r.start)..p.end.min(r.end))
            .filter(|p| !p.is_empty())
            .collect()
    }

    fn can_type(&self, at: usize) -> bool {
        let line = &self.lines[self.line(at)];
        if line.marker.is_some()
            || line.page_break
            || self.is_protected(at)
            || matches!(line.target, "code" | "mermaid" | "plantuml")
        {
            return false;
        }
        let i = self.markers.partition_point(|m| m.span.end <= at);
        if self.markers.get(i).is_some_and(|m| m.span.start < at) {
            return false;
        }
        // Link labels are text runs. Never insert formatting inside a destination, HTML or image.
        let i = self.runs.partition_point(|p| p.end < at);
        self.runs.get(i).is_some_and(|r| r.start <= at)
            || !self
                .non_text
                .iter()
                .take_while(|p| p.start < at)
                .any(|p| p.end > at)
    }

    pub fn inspect(
        &self,
        ranges: &[FormatRange],
        main: usize,
    ) -> Result<FormatInspection, &'static str> {
        let selected = self.selections(ranges)?;
        let primary_range = selected.get(main).ok_or("主選択が不正")?;
        let primary = primary_range.start;
        let sample = self.inline_sample(primary_range);
        let target = sample.map_or(
            self.lines[self.target_line(self.line(primary))].target,
            |(_, sample)| sample.target(),
        );
        let mut targets = BTreeSet::new();
        let mut points = BTreeSet::new();
        for range in &selected {
            if let Some((_, sample)) = self.inline_sample(range) {
                targets.insert(sample.target());
                points.insert(range.start);
                continue;
            }
            let first = self.line(range.start);
            let last = self.line(range.end.saturating_sub(1).max(range.start));
            for n in first..=last {
                let l = &self.lines[n];
                if !range.is_empty()
                    && (l.page_break || (l.marker.is_some() && !l.standalone) || l.start == l.end)
                {
                    continue;
                }
                let block = &self.lines[self.target_line(n)];
                targets.insert(block.target);
                if !range.is_empty()
                    && matches!(
                        block.target,
                        "image" | "video" | "model" | "code" | "mermaid" | "plantuml" | "toc"
                    )
                {
                    points.insert(block.start);
                }
            }
            let pieces = self.visible(range);
            if pieces.is_empty()
                && (range.is_empty() || points.range(range.clone()).next().is_none())
            {
                points.insert(range.start);
            }
            // Spaces outside Markdown delimiters do not make **one** **two**
            // a mixed selection. A spaces-only selection still has a style.
            let mut text = pieces
                .iter()
                .filter(|p| !self.text[p.start..p.end].trim().is_empty())
                .peekable();
            if text.peek().is_some() {
                points.extend(text.map(|p| p.start));
            } else {
                points.extend(pieces.iter().map(|p| p.start));
            }
        }
        if targets.is_empty() {
            targets.insert(target);
        }
        let protected = selected.iter().any(|r| {
            self.is_protected(r.start)
                && self.visible(r).is_empty()
                && !matches!(
                    self.lines[self.line(r.start)].target,
                    "code" | "mermaid" | "plantuml"
                )
        });
        let can_type = selected
            .iter()
            .all(|r| r.is_empty() && self.inline_sample(r).is_none() && self.can_type(r.start));
        let mut snapshots = points.into_iter().map(|p| self.styles_at(p));
        let mut common = snapshots.next().unwrap_or_default();
        let mut mixed = BTreeSet::new();
        for other in snapshots {
            for key in common.keys().chain(other.keys()) {
                let default = param_spec(key).and_then(|s| s.default_value);
                if common.get(key).map(|p| p.0.as_str()).or(default)
                    != other.get(key).map(|p| p.0.as_str()).or(default)
                {
                    mixed.insert(key.clone());
                }
            }
            for (k, (_, src)) in &mut common {
                if other.get(k).is_none_or(|(_, source)| source != src) {
                    *src = "mixed";
                }
            }
        }
        let text_in_block = sample.is_none()
            && selected.iter().all(|range| {
                let first = self.line(range.start);
                let last = self.line(range.end.saturating_sub(1).max(range.start));
                self.blocks.runs(first..last + 1).all(|b| {
                    self.lines[b.first..=b.last].iter().any(|line| {
                        (line.marker.is_none() || line.standalone)
                            && matches!(line.target, "text" | "heading" | "table" | "code" | "toc")
                    })
                })
            });
        let params = KMARK_PARAM_SPECS
            .iter()
            .map(|spec| {
                let is_mixed = mixed.contains(spec.name);
                let entry = common.get(spec.name);
                let applicable = !protected
                    && (spec.group != "dummy"
                        || sample.is_some()
                        || self.lines[self.target_line(self.line(primary))].standalone)
                    && (spec.contexts.contains(&"page")
                        || matches!(spec.group, "style" | "layout" | "toc")
                        || (text_in_block
                            && text_key(spec.name)
                            && spec.contexts.contains(&"text"))
                        || targets.iter().all(|target| {
                            spec.contexts.contains(target)
                                || (*target == "code" && spec.contexts.contains(&"text"))
                        }));
                (
                    spec.name,
                    FormatParam {
                        mixed: is_mixed,
                        value: if is_mixed {
                            None
                        } else {
                            entry
                                .map(|v| v.0.clone())
                                .or_else(|| spec.default_value.map(String::from))
                        },
                        source: if is_mixed {
                            "mixed"
                        } else {
                            entry.map_or("default", |e| e.1)
                        },
                        applicable,
                    },
                )
            })
            .collect();
        // A style must already exist at every cursor, including those before the main one.
        let earliest = selected.iter().map(|r| r.start).min().unwrap_or(primary);
        let presets = self
            .definitions
            .iter()
            .take_while(|(end, _)| *end <= earliest)
            .map(|(_, name)| name.clone())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        Ok(FormatInspection {
            target,
            ratio_table: self.table_ratio(primary),
            ratio_layout: self.layout_ratio(&selected[main]),
            targets,
            params,
            presets,
            has_page_scope: self.layers_at(primary).any(|l| l.page),
            protected,
            can_type,
        })
    }
}
