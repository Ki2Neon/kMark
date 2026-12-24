//! Single-operation inserts. Fields are decoded editor input, never raw HTML.
use super::*;
use crate::kmark_ratio::Ratio;
use std::borrow::Cow;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum BlockInsert {
    Table {
        rows: usize,
        columns: usize,
        label: String,
    },
    Layout {
        rows: usize,
        columns: usize,
        vertical: bool,
        label: String,
    },
    Media {
        media: String,
        path: String,
        alt: String,
    },
    Sample {
        key: String,
        value: String,
        language: Option<String>,
    },
}

const BAD_DIMENSIONS: &str = "行数と列数は1～20で指定";
const BAD_RATIO: &str = "比率の個数が枠数と一致しない";
const BAD_VALUE: &str = "指定値または単位が不正";
const BAD_SELECTION: &str = "ブロック全体を選択してください";
const SCOPE_END: &str = "<!-- kmark } -->";

fn valid_size(rows: usize, columns: usize) -> bool {
    (1..=20).contains(&rows) && (1..=20).contains(&columns)
}

fn check_grid(rows: usize, columns: usize, label: &str) -> Result<(), &'static str> {
    if !valid_size(rows, columns) || label.is_empty() || label.contains(['|', '\n', '\r', '<', '>'])
    {
        return Err(BAD_DIMENSIONS);
    }
    Ok(())
}

/// A single track needs no inner layout. The editable ratio then belongs to
/// the outer groups, independent of whether the grid fills rows or columns.
struct LayoutGrid {
    groups: usize,
    tracks: usize,
}

impl LayoutGrid {
    fn new(rows: usize, columns: usize, vertical: bool) -> Self {
        let (groups, tracks) = if vertical {
            (columns, rows)
        } else {
            (rows, columns)
        };
        Self { groups, tracks }
    }

    fn has_inner(&self) -> bool {
        self.tracks > 1 || self.groups == 1
    }

    fn ratio_count(&self) -> usize {
        if self.has_inner() {
            self.tracks
        } else {
            self.groups
        }
    }
}

fn ratio(value: Option<&String>, count: usize) -> Result<String, &'static str> {
    match value {
        None => Ok(RatioTarget::equal_value(count)),
        Some(s) => Ratio::parse(s)
            .filter(|r| r.len() == count)
            .map(|r| r.canonical())
            .ok_or(BAD_RATIO),
    }
}

fn layout_args(values: &Values) -> Result<String, &'static str> {
    let mut args = edit::encode_values(values)?;
    if !args.is_empty() {
        args.insert(0, ' ');
    }
    Ok(args)
}

fn media(path: &str, alt: &str) -> Result<String, &'static str> {
    let path = path.trim();
    if path.is_empty() || path.contains(['<', '>', '\n', '\r']) || alt.contains(['\n', '\r']) {
        return Err("参照先または代替文が不正");
    }
    let mut destination = path.replace('\\', "/");
    if destination.contains([' ', '\t', '(', ')']) {
        destination = format!("<{destination}>");
    }
    let alt = alt
        .replace('\\', "\\\\")
        .replace('[', "\\[")
        .replace(']', "\\]");
    Ok(format!("![{alt}]({destination})"))
}

impl FormatDocument {
    /// Preview an insertion field without changing the document. Resize only
    /// a previously valid list; a partially typed value remains editable.
    pub fn insert_ratio(
        kind: &str,
        rows: usize,
        columns: usize,
        value: Option<&str>,
        previous: Option<[usize; 2]>,
    ) -> String {
        let count = |r, c| match kind {
            _ if !valid_size(r, c) => None,
            "table" => Some(c),
            "row" | "column" => Some(LayoutGrid::new(r, c, kind == "column").ratio_count()),
            _ => None,
        };
        let Some(next) = count(rows, columns) else {
            return value.unwrap_or_default().to_owned();
        };
        let Some(raw) = value else {
            return RatioTarget::equal_value(next);
        };
        let Some(old) = previous.and_then(|[r, c]| count(r, c)) else {
            return raw.to_owned();
        };
        if old == next || Ratio::parse(raw).is_none_or(|ratio| ratio.len() != old) {
            return raw.to_owned();
        }
        let mut tracks: Vec<_> = raw.split([':', ',']).map(str::trim).collect();
        tracks.resize(next, "1");
        tracks.join(":")
    }

    /// Preserve the bytes of each selected block, including direct formatting and
    /// balanced sub-layouts. Never swallow an unmatched scope boundary.
    fn layout_items(
        &self,
        selection: Range<usize>,
        grid: &LayoutGrid,
    ) -> Result<(Range<usize>, Vec<Cow<'_, str>>), &'static str> {
        let first = self.line(selection.start);
        let last = self.line(selection.end - 1);
        let start = self.blocks.at(first).map_or(first, |b| b.start);
        let end = self.blocks.at(last).map_or(last, |b| b.last);
        // Keep paired, transparent formatting scopes around their original
        // contents. Refuse a selection crossing a scope or page boundary.
        let mut scopes = Vec::new();
        for n in start..=end {
            let line = &self.lines[n];
            if line.page_break {
                return Err(BAD_SELECTION);
            }
            if let Some(i) = line.marker {
                let m = &self.markers[i];
                if m.line < start || m.last_line > end {
                    return Err(BAD_SELECTION);
                }
                match m.kind {
                    Kind::Open | Kind::Close => {
                        let pair = &self.markers[m.pair.ok_or(BAD_SELECTION)?];
                        if pair.line < start || pair.last_line > end {
                            return Err(BAD_SELECTION);
                        }
                        if m.kind == Kind::Open && m.line == n {
                            scopes.push((m, pair.line));
                        }
                    }
                    Kind::Single if !m.page() => {}
                    _ => return Err(BAD_SELECTION),
                }
            }
        }
        let mut items = Vec::<Cow<'_, str>>::new();
        let mut cursor = start;
        for block in self.blocks.runs(start..end + 1) {
            if items.len() == grid.groups * grid.tracks {
                return Err("選択ブロックがマス数を超えています");
            }
            if block.start < start || block.last > end {
                return Err(BAD_SELECTION);
            }
            while cursor < block.start
                && self.lines[cursor].marker.is_none()
                && self.text[self.lines[cursor].start..self.lines[cursor].end]
                    .trim()
                    .is_empty()
            {
                cursor += 1;
            }
            let mut to = block.last;
            let mut next = to + 1;
            while next <= end {
                let line = &self.lines[next];
                if self.text[line.start..line.end].trim().is_empty() {
                    next += 1;
                    continue;
                }
                let Some(i) = line.marker else {
                    break;
                };
                let closing = &self.markers[i];
                if closing.kind != Kind::Close {
                    break;
                }
                to = closing.last_line;
                next = to + 1;
            }
            let text = &self.text[self.lines[cursor].start..self.lines[to].end];
            // Each inner row/column must close its own scope. A transparent
            // text range may straddle that boundary. Close it first and
            // resume its original directives inside the next row/column.
            let mut resume = String::new();
            let new_group = grid.has_inner() && items.len().is_multiple_of(grid.tracks);
            if let Some(previous) = items.last_mut().filter(|_| new_group) {
                for &(open, close) in &scopes {
                    if open.line < cursor && cursor <= close {
                        let previous = previous.to_mut();
                        previous.push_str(self.eol);
                        previous.push_str(SCOPE_END);
                        let first = self.chain(open.line).start.max(start);
                        resume.push_str(
                            &self.text[self.lines[first].start..self.lines[open.last_line].end],
                        );
                        resume.push_str(self.eol);
                    }
                }
            }
            items.push(if resume.is_empty() {
                Cow::Borrowed(text)
            } else {
                resume.push_str(text);
                Cow::Owned(resume)
            });
            cursor = to + 1;
        }
        if self.lines[cursor..=end]
            .iter()
            .any(|line| !self.text[line.start..line.end].trim().is_empty())
        {
            return Err(BAD_SELECTION);
        }
        Ok((self.lines[start].start..self.lines[end].end, items))
    }

    /// One UTF-16 edit and post-edit selection shared by Web and desktop.
    pub fn insert_block(
        &self,
        ranges: &[FormatRange],
        block: BlockInsert,
        mut values: Values,
    ) -> Result<FormatEdit, &'static str> {
        if ranges.len() != 1 {
            return Err("選択範囲は1つにしてください");
        }
        let selected = self.selections(ranges)?.remove(0);
        let is_layout = matches!(block, BlockInsert::Layout { .. });
        let line = &self.lines[self.line(selected.end)];
        let blank = self.text[line.start..line.end].trim().is_empty();
        // An insert leaves the caret just after the generated marker. Keep
        // repeated insertions possible without editing the directive itself.
        let after_block = selected.is_empty()
            && selected.end == line.end
            && line.marker.is_some_and(|i| {
                let marker = &self.markers[i];
                marker.span.end == selected.end && (line.standalone || marker.kind == Kind::Close)
            });
        let insert_at_cursor = matches!(block, BlockInsert::Sample { .. }) && !after_block;
        if insert_at_cursor {
            // Treat a sample as one inline object. Never cut a literal span,
            // comment or paired directive in half when replacing a selection.
            let intersects_literal = self
                .protected
                .iter()
                .any(|span| span.start < selected.end && selected.start < span.end);
            let cuts_marker = self.markers.iter().any(|marker| {
                marker.span.start < selected.end
                    && selected.start < marker.span.end
                    && (marker.sample().is_none()
                        || marker.span.start < selected.start
                        || marker.span.end > selected.end)
            });
            let replaces_sample = self
                .markers
                .iter()
                .any(|marker| marker.span == selected && marker.sample().is_some());
            if intersects_literal
                || cuts_marker
                || (!replaces_sample
                    && (!self.can_type(selected.start) || !self.can_type(selected.end)))
            {
                return Err("コード・数式・コメントの内部は書式設定の対象外");
            }
        } else if (!is_layout || selected.is_empty())
            && !after_block
            && (self.is_protected(selected.end)
                || line.marker.is_some()
                || matches!(line.target, "code" | "mermaid" | "plantuml"))
        {
            return Err("コード・数式・コメントの内部は書式設定の対象外");
        }
        let mut replace = if insert_at_cursor {
            selected.clone()
        } else if blank {
            line.start..line.end
        } else {
            let last = self
                .blocks
                .at(self.line(selected.end))
                .map_or(line.last, |b| b.last);
            let at = self.lines[last].end;
            at..at
        };
        let mut highlight = None;
        let eol = self.eol;
        let delimiter = eol.repeat(2);
        let target = match &block {
            BlockInsert::Table { .. } => "table",
            BlockInsert::Layout { .. } => "scope",
            BlockInsert::Media { media, path, .. } => {
                let detected = if is_model_destination_url(path) {
                    "model"
                } else if is_video_destination_url(path) {
                    "video"
                } else {
                    "image"
                };
                if media != detected {
                    return Err("参照先とメディアの種類が一致しない");
                }
                detected
            }
            BlockInsert::Sample { key, value, .. } => crate::dummy::Dummy::from_field(key, value)
                .ok_or(BAD_VALUE)?
                .target(),
        };
        if values.keys().any(|k| {
            !param_spec(k).is_some_and(|spec| {
                spec.name == k
                    && spec.group != "dummy"
                    && !matches!(spec.name, "layout" | "define")
                    && (spec.name == "use" || spec.contexts.contains(&target))
            })
        }) {
            return Err(BAD_VALUE);
        }
        // Grid serialization consumes the custom ratio below. Record the
        // requested settings, excluding auto-generated labels and defaults.
        let applied = values.clone();
        let mut body = String::new();
        match block {
            BlockInsert::Layout {
                rows,
                columns,
                vertical,
                label,
            } => {
                check_grid(rows, columns, &label)?;
                let grid = LayoutGrid::new(rows, columns, vertical);
                let mut items = vec![];
                if !selected.is_empty() {
                    (replace, items) = self.layout_items(selected, &grid)?;
                }
                let (outer, inner) = if vertical {
                    ("row", "col")
                } else {
                    ("col", "row")
                };
                let custom = ratio(values.remove("ratio").as_ref(), grid.ratio_count())?;
                // A two-dimensional insert creates a layout for each row or
                // column. Its direct children are the user's blocks. Putting
                // their box fields on the outer layout would style the rows.
                // Placement cascades, so write it once on the outer layout.
                let (outer_values, inner_values): (Values, Values) = values
                    .into_iter()
                    .partition(|(key, _)| grid.groups > 1 && (!grid.has_inner() || !box_key(key)));
                if grid.groups > 1 {
                    let outer_ratio = if grid.has_inner() {
                        RatioTarget::equal_value(grid.groups)
                    } else {
                        custom.clone()
                    };
                    let args = layout_args(&outer_values)?;
                    body.push_str(&format!(
                        "<!-- kmark {{ layout:{outer} ratio:{outer_ratio}{args} -->{eol}"
                    ));
                }
                let args = layout_args(&inner_values)?;
                for group in 0..grid.groups {
                    if group > 0 {
                        body.push_str(&delimiter);
                    }
                    if grid.has_inner() {
                        body.push_str(&format!(
                            "<!-- kmark {{ layout:{inner} ratio:{custom}{args} -->{eol}"
                        ));
                    }
                    for i in 0..grid.tracks {
                        if i > 0 {
                            body.push_str(&delimiter);
                        }
                        let slot = group * grid.tracks + i;
                        if let Some(item) = items.get(slot) {
                            body.push_str(item);
                        } else {
                            let start = body.len();
                            body.push_str(&format!("{label}{}", slot + 1));
                            highlight.get_or_insert(start..body.len());
                        }
                    }
                    if grid.has_inner() {
                        body.push_str(eol);
                        body.push_str(SCOPE_END);
                    }
                }
                if grid.groups > 1 {
                    body.push_str(eol);
                    body.push_str(SCOPE_END);
                }
            }
            BlockInsert::Sample {
                key,
                value,
                language,
            } => {
                body = format!("<!-- kmark {key}:{value}");
                if let Some(code) = language {
                    if key != "dummy_text" || crate::dummy::Language::parse(&code).is_none() {
                        return Err(BAD_VALUE);
                    }
                    body.push_str(&format!("(lang:{code})"));
                }
                if !values.is_empty() {
                    body.push(' ');
                    body.push_str(&edit::encode_values(&values)?);
                }
                body.push_str(" -->");
            }
            other => {
                if !values.is_empty() {
                    body = format!("<!-- kmark {} -->{eol}", edit::encode_values(&values)?);
                }
                match other {
                    BlockInsert::Media { path, alt, .. } => body.push_str(&media(&path, &alt)?),
                    BlockInsert::Table {
                        rows,
                        columns,
                        label,
                    } => {
                        check_grid(rows, columns, &label)?;
                        ratio(values.get("ratio"), columns)?;
                        let headers = (1..=columns)
                            .map(|i| format!("{label}{i}"))
                            .collect::<Vec<_>>()
                            .join(" | ");
                        let mut lines = vec![
                            format!("| {headers} |"),
                            format!("| {} |", vec!["---"; columns].join(" | ")),
                        ];
                        lines.resize(rows + 1, format!("| {} |", vec![""; columns].join(" | ")));
                        let table =
                            crate::format_markdown_tables(&lines.join(eol), Default::default())
                                .text;
                        let heading = format!("{label}1");
                        let offset = body.len() + table.find(&heading).ok_or(BAD_VALUE)?;
                        highlight = Some(offset..offset + heading.len());
                        body.push_str(&table);
                    }
                    _ => unreachable!(),
                }
            }
        }
        if let Some(name) = applied.get("use") {
            if !self
                .definitions
                .iter()
                .any(|(end, key)| *end <= replace.start && key == name)
            {
                return Err("スタイルが未定義");
            }
        }
        let before = &self.text[..replace.start];
        let after = &self.text[replace.end..];
        let padding = |empty: bool, one: bool, two: bool| {
            if insert_at_cursor || empty || two {
                ""
            } else if one {
                eol
            } else {
                &delimiter
            }
        };
        let prefix = padding(
            before.is_empty(),
            before.ends_with(eol),
            before.ends_with(&delimiter),
        );
        let suffix = padding(
            after.is_empty(),
            after.starts_with(eol),
            after.starts_with(&delimiter),
        );
        let from = self.utf16(replace.start);
        let position =
            |at: usize| from + prefix.encode_utf16().count() + body[..at].encode_utf16().count();
        let focus = highlight.unwrap_or(body.len()..body.len());
        Ok(FormatEdit {
            changes: vec![FormatChange {
                from,
                to: self.utf16(replace.end),
                insert: format!("{prefix}{body}{suffix}"),
            }],
            ranges: vec![FormatRange {
                anchor: position(focus.start),
                head: position(focus.end),
            }],
            applied: None,
        }
        .with_applied(FormatScope::Block, &applied))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn layout(rows: usize, columns: usize, vertical: bool) -> BlockInsert {
        BlockInsert::Layout {
            rows,
            columns,
            vertical,
            label: "項目".into(),
        }
    }
    fn insert(
        doc: &str,
        selection: Range<usize>,
        block: BlockInsert,
        values: Values,
    ) -> Result<FormatEdit, &'static str> {
        FormatDocument::new(doc.to_owned()).insert_block(
            &[FormatRange {
                anchor: selection.start,
                head: selection.end,
            }],
            block,
            values,
        )
    }

    #[test]
    fn insertion_ratio_matches_the_grid_serialized_by_the_editor() {
        for (kind, rows, columns, expected) in [
            ("table", 3, 1, "1"),
            ("table", 1, 3, "1:1:1"),
            ("row", 2, 3, "1:1:1"),
            ("column", 2, 3, "1:1"),
            ("row", 2, 1, "1:1"),
            ("column", 1, 3, "1:1:1"),
        ] {
            let value = FormatDocument::insert_ratio(kind, rows, columns, None, None);
            assert_eq!(value, expected);
            let grid = if kind == "table" {
                BlockInsert::Table {
                    rows,
                    columns,
                    label: "Column ".into(),
                }
            } else {
                layout(rows, columns, kind == "column")
            };
            let result = insert("", 0..0, grid, Values::from([("ratio".into(), value)])).unwrap();
            assert!(FormatDocument::new(result.changes[0].insert.clone())
                .ratio_warnings()
                .is_empty());
        }
    }

    #[test]
    fn resize_insertion_ratio_preserves_incomplete_and_mismatched_input() {
        let resize = |n, raw| FormatDocument::insert_ratio("table", 2, n, Some(raw), Some([2, 3]));
        assert_eq!(resize(4, "80px:2:4"), "80px:2:4:1");
        assert_eq!(resize(2, "80px:2:4"), "80px:2");
        assert_eq!(resize(4, "1,2,3"), "1:2:3:1");
        assert_eq!(resize(4, "1:2:"), "1:2:");
        assert_eq!(resize(4, "1:2"), "1:2");
        assert_eq!(resize(0, "1:2:3"), "1:2:3");
        assert_eq!(FormatDocument::insert_ratio("row", 2, 21, None, None), "");
        assert_eq!(FormatDocument::insert_ratio("table", 0, 1, None, None), "");
        assert_eq!(FormatDocument::insert_ratio("other", 1, 1, None, None), "");
    }

    #[test]
    fn a_grid_places_each_inserted_block_in_its_own_slot_in_both_orders() {
        for vertical in [false, true] {
            let values = Values::from([
                ("layout_align".into(), "center".into()),
                ("layout_valign".into(), "bottom".into()),
                ("padding".into(), "4px".into()),
                ("width".into(), "60px".into()),
            ]);
            let edit = insert("", 0..0, layout(2, 3, vertical), values).unwrap();
            let markdown = &edit.changes[0].insert;
            let html = crate::render_markdown_preview(markdown).html;
            assert_eq!(html.matches("<p ").count(), 6, "{markdown}");
            for p in html.split("<p ").skip(1) {
                let tag = p.split_once('>').unwrap().0;
                assert!(tag.contains("--kmark-slot-x:center"), "{markdown}");
                assert!(tag.contains("--kmark-slot-y:end"), "{markdown}");
                assert!(tag.contains("padding:4px"), "{markdown}");
                assert!(tag.contains("width:60px"), "{markdown}");
            }
        }
    }

    #[test]
    fn both_grid_orders_keep_direct_formatting_and_unicode_selection() {
        let source = "<!-- kmark color:red -->\r\n😀\r\n\r\nB\r\n\r\nC";
        for vertical in [true, false] {
            let result = insert(
                source,
                0..source.encode_utf16().count(),
                layout(2, 3, vertical),
                Values::new(),
            )
            .unwrap();
            let change = &result.changes[0];
            assert_eq!(change.to, source.encode_utf16().count());
            let start = &change.insert;
            assert!(start.contains("<!-- kmark color:red -->\r\n😀\r\n\r\nB"));
            assert!(start.contains(if vertical {
                "B\r\n<!-- kmark } -->"
            } else {
                "B\r\n\r\nC"
            }));
            assert!(!start.contains("wrap:") && !start.contains("gap:"));
            let r = result.ranges[0];
            let text = start.encode_utf16().collect::<Vec<_>>();
            assert_eq!(
                String::from_utf16(&text[r.anchor..r.head]).unwrap(),
                "項目4"
            );
            assert!(FormatDocument::new(start.clone())
                .ratio_warnings()
                .is_empty());
        }
    }

    #[test]
    fn grid_boundaries_preserve_nested_text_scopes_without_styling_placeholders() {
        let source = concat!(
            "<!-- k color:red -->\r\n<!-- k { font_weight:bold -->\r\n",
            "# Heading\r\nA\r\n\r\n<!-- k { font_style:italic -->\r\nB\r\n\r\nC\r\n\r\n",
            "<!-- } -->\r\n<!-- } -->"
        );
        for vertical in [true, false] {
            let edit = insert(
                source,
                0..source.len(),
                layout(2, 2, vertical),
                Values::new(),
            )
            .unwrap();
            let text = &edit.changes[0].insert;
            assert!(
                FormatDocument::new(text.clone())
                    .ratio_warnings()
                    .is_empty(),
                "{text}"
            );
            let html = crate::render_markdown_preview(text).html;
            assert_eq!(
                html.matches("data-kmark-ratio=").count(),
                3,
                "{text}\n{html}"
            );
            assert_eq!(html.matches("color:red").count(), 4, "{html}");
            assert_eq!(html.matches("font-style:italic").count(), 2, "{html}");
            let placeholder = html.rsplit_once("<p ").unwrap().1;
            assert!(placeholder.contains(">項目4</p>"), "{html}");
            assert!(!placeholder.contains("style="), "{html}");
        }
    }

    #[test]
    fn no_content_loss_on_under_sized_or_unbalanced_grids() {
        assert!(insert("A\n\nB", 0..4, layout(1, 1, false), Values::new()).is_err());
        assert!(insert(
            "<!-- kmark { layout:col -->\nA",
            0..28,
            layout(1, 2, false),
            Values::new()
        )
        .is_err());
        assert!(insert("", 0..0, layout(1, 21, true), Values::new()).is_err());
    }

    #[test]
    fn dummy_samples_insert_at_caret_and_replace_utf16_selection() {
        for (key, value) in [
            ("dummy_text", "400"),
            ("dummy_image", "true"),
            ("dummy_movie", "true"),
            ("dummy_3d", "true"),
        ] {
            let sample = || BlockInsert::Sample {
                key: key.into(),
                value: value.into(),
                language: None,
            };
            for (source, selection) in [
                ("- ", 2..2),
                ("# ", 2..2),
                ("> ", 2..2),
                ("| aaa | b |", 2..5),
                ("日😀本", 1..3),
            ] {
                let result = insert(source, selection.clone(), sample(), Values::new()).unwrap();
                let change = &result.changes[0];
                assert_eq!(change.from..change.to, selection);
                assert_eq!(change.insert, format!("<!-- kmark {key}:{value} -->"));
                assert_eq!(result.ranges[0].head, change.from + change.insert.len());
            }
            for (source, selection) in [
                ("`abc`", 2..2),
                ("x $abc$ y", 1..8),
                ("a <!-- k color:red --> b", 6..6),
                ("~~~md\n- here\n~~~", 8..8),
            ] {
                assert!(
                    insert(source, selection, sample(), Values::new()).is_err(),
                    "{source}"
                );
            }
        }
    }

    #[test]
    fn consecutive_samples_use_independent_directives() {
        let content = "<!-- kmark dummy_text:400 -->";
        let image = || BlockInsert::Sample {
            key: "dummy_image".into(),
            value: "true".into(),
            language: None,
        };
        assert!(insert(content, 15..15, image(), Values::new()).is_err());
        let pos = content.len();
        let edit = insert(content, pos..pos, image(), Values::new()).unwrap();
        assert_eq!(
            edit.changes[0].insert,
            "\n\n<!-- kmark dummy_image:true -->"
        );
    }

    #[test]
    fn the_only_split_axis_keeps_custom_sizes() {
        for grid in [
            layout(2, 1, false),
            layout(1, 2, true),
            layout(1, 2, false),
            layout(2, 1, true),
        ] {
            let edit = insert(
                "",
                0..0,
                grid,
                Values::from([("ratio".into(), "20mm:3".into())]),
            )
            .unwrap();
            assert!(edit.changes[0].insert.contains("ratio:20mm:3"));
        }
        let wrong = BlockInsert::Media {
            media: "video".into(),
            path: "poster.png".into(),
            alt: String::new(),
        };
        assert!(insert("", 0..0, wrong, Values::new()).is_err());
    }

    #[test]
    fn configured_insert_respects_markdown_boundaries() {
        let value = BlockInsert::Media {
            media: "video".into(),
            path: "abc (1).webm".into(),
            alt: "a[b]".into(),
        };
        let edit = insert(
            "😀\nnext",
            2..2,
            value,
            Values::from([("video_loop".into(), "true".into())]),
        )
        .unwrap();
        let change = &edit.changes[0];
        assert_eq!(change.from, 7);
        assert_eq!(
            change.insert,
            "\n\n<!-- kmark video_loop:true -->\n![a\\[b\\]](<abc (1).webm>)"
        );
        let table = BlockInsert::Table {
            rows: 1,
            columns: 2,
            label: "Column ".into(),
        };
        let edit = insert(
            "",
            0..0,
            table,
            Values::from([("ratio".into(), "1,2".into())]),
        )
        .unwrap();
        assert!(edit.changes[0]
            .insert
            .starts_with("<!-- kmark ratio:1:2 -->\n| Column 1"));
    }
}
