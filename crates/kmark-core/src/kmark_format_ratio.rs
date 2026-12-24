//! Ratio tracks belong to one container. A table nested in a grid has two
//! independent targets, even when the insertion point is in a table cell.
use super::*;
use crate::kmark_ratio::Ratio;

#[derive(Debug, Clone)]
pub struct RatioTarget {
    pub value: Option<String>,
    pub source: &'static str,
    pub count: usize,
    pub direction: Option<String>,
    pub wrap: bool,
}

#[derive(Debug)]
pub struct RatioWarning {
    pub start: usize,
    pub end: usize,
    pub expected: usize,
    pub actual: usize,
}

impl RatioTarget {
    pub fn equal_value(count: usize) -> String {
        vec!["1"; count].join(":")
    }

    fn new(layer: Option<&Layer>, count: usize, layout: bool) -> Self {
        let style = |key: &str| layer.and_then(|l| l.styles.get(key));
        Self {
            value: style("ratio").map(|s| s.0.replace(',', ":")),
            source: style("ratio").map_or("default", |s| s.1),
            count,
            direction: style("layout").filter(|_| layout).map(|s| s.0.clone()),
            wrap: layout && style("wrap").is_some_and(|s| s.0 == "true"),
        }
    }
}

impl FormatDocument {
    /// Text-only scopes are transparent in the rendered tree. Count the
    /// renderer's wrappers once per revision, never on every cursor move.
    pub(super) fn index_layout_counts(&mut self) {
        let mut layouts = Vec::new();
        for layer in &self.layers {
            let m = &self.markers[layer.marker];
            if m.kind != Kind::Open || m.inline || layer.styles.is_empty() {
                continue;
            }
            let pairs = layer
                .styles
                .iter()
                .map(|(k, (v, _))| (k.clone(), v.clone()))
                .collect();
            let params = super::super::kmark_bundle_from_pairs(pairs).1.params;
            // The renderer also creates a layout for gap or wrap alone.
            let is_layout = params.is_layout();
            if is_layout {
                layouts.push(layer.marker);
            }
            if is_layout || params.page.valign.is_some() || params.block.has_box_directives() {
                self.block_wrappers.insert(layer.marker);
            }
        }
        // Count only after all nested wrappers are known.
        for marker in layouts {
            let m = &self.markers[marker];
            let end = m.pair.map_or(self.lines.len(), |j| self.markers[j].line);
            self.layout_counts
                .insert(marker, self.slot_count(m.last_line + 1, end));
        }
    }

    /// `pos` is the UTF-16 offset immediately after a new key, before its colon.
    /// Resolve the directive being edited, never an enclosing layout at the caret.
    pub fn ratio_default_at(&self, pos: usize) -> Option<String> {
        let at = self.byte(pos).ok()?;
        let marker = &self.markers[self.lines[self.line(at)].marker?];
        let offset = at.checked_sub(marker.args)?;
        let body = parse_kmark_comment_body(&self.text[marker.span.clone()])?;
        let mut args = super::super::kmark_scope_body(body).0.to_owned();
        if offset > args.len() {
            return None;
        }
        // Without the colon, "layout:row ratio" is still one unfinished value.
        // Parse the pending keystroke to exclude literals, comments and old values.
        args.insert(offset, ':');
        let parsed = crate::parse_kmark_directive(&args);
        if !parsed.active(&args).any(|(node, value)| {
            node.name.end == offset && canonical_name(&node.key) == "ratio" && value.is_empty()
        }) {
            return None;
        }
        let target = self.group_end(marker);
        let first = self.chain(target.line).start;
        if self.lines[first..=target.line]
            .iter()
            .filter_map(|line| line.marker)
            .any(|index| self.markers[index].has("ratio"))
        {
            return None;
        }
        let count = match target.kind {
            Kind::Single => *self.table_columns.get(&self.target_line(target.line))?,
            Kind::Open => {
                let end = target
                    .pair
                    .map_or(self.lines.len(), |i| self.markers[i].line);
                self.slot_count(target.last_line + 1, end)
            }
            Kind::Close | Kind::Define => return None,
        };
        (count > 0).then(|| RatioTarget::equal_value(count))
    }

    pub(super) fn table_ratio(&self, pos: usize) -> Option<RatioTarget> {
        let line = self.target_line(self.line(pos));
        let count = *self.table_columns.get(&line)?;
        let layer = self.layers_at(self.lines[line].start).rev().find(|l| {
            let marker = &self.markers[l.marker];
            marker.kind == Kind::Single && !marker.inline && l.styles.contains_key("ratio")
        });
        Some(RatioTarget::new(layer, count, false))
    }

    /// Only bare images (or their links) separated by whitespace can be split.
    /// Captions, lists and other markup must stay with the entire paragraph.
    pub(super) fn image_slots(&self, first: usize, last: usize) -> &[Range<usize>] {
        let mut cursor = self.lines[first].start;
        let end = self.lines[last].end;
        let start = self.images.partition_point(|image| image.start < cursor);
        let images = &self.images[start..];
        let images = &images[..images.partition_point(|image| image.start < end)];
        if images.len() < 2 {
            return &[];
        }
        for image in images {
            if image.end > end || !self.text[cursor..image.start].trim().is_empty() {
                return &[];
            }
            cursor = image.end;
        }
        if self.text[cursor..end].trim().is_empty() {
            images
        } else {
            &[]
        }
    }

    fn slot_count(&self, line: usize, end: usize) -> usize {
        let mut count = 0;
        self.visit_slots(line, end, |_| count += 1);
        count
    }

    pub(super) fn visit_slots(
        &self,
        mut line: usize,
        end: usize,
        mut visit: impl FnMut(Range<usize>),
    ) {
        while line < end {
            let l = &self.lines[line];
            if let Some(i) = l.marker {
                let m = &self.markers[i];
                if self.block_wrappers.contains(&i) {
                    line = m.pair.map_or(end, |j| self.markers[j].last_line + 1);
                    visit(l.start..self.lines[line - 1].end);
                } else {
                    if l.standalone && line == l.first {
                        visit(m.span.clone());
                    }
                    line = m.last_line + 1;
                }
                continue;
            }
            let text = self.text[l.start..l.end].trim();
            if l.page_break
                || text.is_empty()
                || super::super::standalone_html_comment_line(text).is_some()
            {
                line += 1;
                continue;
            }
            let last = l.block_last.min(end - 1);
            let images = self.image_slots(line, last);
            if images.is_empty() {
                visit(l.start..self.lines[last].end);
            } else {
                images.iter().cloned().for_each(&mut visit);
            }
            line = last + 1;
        }
    }

    pub(super) fn layout_ratio(&self, selection: &Range<usize>) -> RatioTarget {
        let layer = self
            .layers_at(selection.start)
            .rev()
            .find(|l| self.layout_counts.contains_key(&l.marker));
        let count = if let Some(l) = layer {
            self.layout_counts[&l.marker]
        } else {
            let first = self.target_line(self.line(selection.start));
            let last = self.line(selection.end.saturating_sub(1).max(selection.start));
            self.slot_count(first, self.lines[last].last + 1).max(1)
        };
        RatioTarget::new(layer, count, true)
    }

    pub fn ratio_warnings(&self) -> Vec<RatioWarning> {
        let mut warnings = vec![];
        for layer in &self.layers {
            let Some((ratio, source)) = layer.styles.get("ratio") else {
                continue;
            };
            let m = &self.markers[layer.marker];
            if m.inline {
                continue;
            }
            let expected = match m.kind {
                Kind::Open
                    if layer.styles.contains_key("layout")
                        && layer.styles.get("wrap").is_none_or(|s| s.0 != "true") =>
                {
                    let Some(&count) = self.layout_counts.get(&layer.marker) else {
                        continue;
                    };
                    count
                }
                Kind::Single => {
                    let Some(count) = self.table_columns.get(&self.target_line(m.line)) else {
                        continue;
                    };
                    *count
                }
                _ => continue,
            };
            let Some(tracks) = Ratio::parse(ratio) else {
                continue;
            };
            if expected == tracks.len() {
                continue;
            }
            let key = if *source == "preset" { "use" } else { "ratio" };
            let start = self.chain(m.line).start;
            if let Some(token) = self.markers[..=layer.marker]
                .iter()
                .rev()
                .take_while(|item| item.line >= start)
                .flat_map(|item| item.tokens.iter().rev())
                .find(|t| t.key == key)
            {
                warnings.push(RatioWarning {
                    start: self.utf16(token.span.start),
                    end: self.utf16(token.span.end),
                    expected,
                    actual: tracks.len(),
                });
            }
        }
        warnings
    }

    /// The new order lists source column indices. Added columns start with
    /// weight one. Never rewrite a preset or repair malformed input implicitly.
    pub fn edit_table_columns(
        &self,
        ranges: &[FormatRange],
        main: usize,
        columns: &[Option<usize>],
    ) -> Result<FormatEdit, &'static str> {
        let selections = self.selections(ranges)?;
        let pos = selections.get(main).ok_or("主選択が不正")?.start;
        let unchanged = || {
            Ok(FormatEdit {
                changes: vec![],
                ranges: ranges.to_vec(),
                applied: None,
            })
        };
        let Some(target) = self.table_ratio(pos) else {
            return unchanged();
        };
        if target.source != "direct" || ranges.len() != 1 || columns.is_empty() {
            return unchanged();
        }
        let Some(raw) = target.value else {
            return unchanged();
        };
        let tracks: Vec<_> = raw.split(':').map(str::trim).collect();
        if tracks.len() != target.count || columns.iter().flatten().any(|&i| i >= tracks.len()) {
            return unchanged();
        }
        let next = columns
            .iter()
            .map(|c| c.map_or("1", |i| tracks[i]))
            .collect::<Vec<_>>()
            .join(":");
        if next == raw {
            return unchanged();
        }
        self.edit(
            ranges,
            main,
            FormatAction::TableColumns,
            FormatScope::Block,
            Values::from([("ratio".into(), next)]),
            vec![],
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn default_at_caret(source: &str) -> Option<String> {
        let (before, after) = source.split_once('¦').unwrap();
        FormatDocument::new(format!("{before}{after}"))
            .ratio_default_at(before.encode_utf16().count())
    }

    #[test]
    fn ratio_default_uses_the_local_table_or_direct_layout_items() {
        let table = "| A | B | C |\r\n| - | - | - |";
        for key in ["ratio¦", "width:50% ratio¦"] {
            let source = format!(
                "📄\r\n<!-- k {{ layout:row ratio:2:3 -->\r\n<!-- k {key} -->\r\n<!-- k color:red -->\r\n{table}\r\n\r\nB\r\n<!-- }} -->"
            );
            assert_eq!(default_at_caret(&source).as_deref(), Some("1:1:1"), "{key}");
        }
        for key in ["ratio¦", "layout:row ratio¦", "layout:col ratio¦"] {
            let source = format!(
                "<!-- k {{ {key} -->\n![](a)\n![](b)\n<!-- k {{ layout:row -->\nA\n\nB\n<!-- }} -->\n<!-- }} -->\nOutside"
            );
            assert_eq!(default_at_caret(&source).as_deref(), Some("1:1:1"), "{key}");
        }
        assert_eq!(
            default_at_caret("<!-- k ratio¦ -->\n<!-- k { layout:col -->\nA\n\nB").as_deref(),
            Some("1:1")
        );
    }

    #[test]
    fn ratio_default_skips_existing_fields_literals_and_unknown_targets() {
        for key in [
            "ratio¦:1:2",
            "ratio¦ 1:2",
            "ratio:2:1 ratio¦",
            "/* ratio¦ */",
            "// ratio¦",
            "font_family:\"ratio¦\"",
            "font(ratio¦)",
            "layout:col(ratio¦)",
            "layout_ratio¦",
            "table(ratio¦)",
            "table_ratio¦",
            "define:cols ratio¦",
        ] {
            let source = format!("<!-- k {key} -->\n| A | B |\n| - | - |");
            assert_eq!(default_at_caret(&source), None, "{key}");
        }
        for source in [
            "<!-- k ratio¦ -->\nText",
            "<!-- k { layout:row ratio¦ -->\n<!-- } -->",
            "<!-- k ratio:2:1 -->\n<!-- k ratio¦ -->\n| A | B |\n| - | - |",
            "```md\n<!-- k ratio¦ -->\n| A | B |\n| - | - |\n```",
        ] {
            assert_eq!(default_at_caret(source), None, "{source}");
        }
    }

    #[test]
    fn implicit_row_counts_direct_rendered_items_only() {
        let s = "<!-- k { ratio:1,1,1 -->\n<!-- k { color:blue -->\nA\n\nB\n<!-- } -->\n<!-- k { layout:col ratio:1,2 -->\n![](a)\n![](b)\n<!-- } -->\n<!-- } -->";
        let doc = FormatDocument::new(s.to_owned());
        let layout = doc.layout_ratio(&(0..0));
        assert_eq!(layout.direction.as_deref(), Some("row"));
        assert_eq!(layout.count, 3);
        assert!(doc.ratio_warnings().is_empty());
        let html = crate::render_markdown_preview(s).html;
        assert_eq!(
            html.matches("class=\"kmark-ratio-slot\"").count(),
            5,
            "{html}"
        );
    }

    #[test]
    fn soft_breaks_split_image_only_paragraphs_but_keep_captions_together() {
        for (body, count) in [
            ("![](a)\n![](b)", 2),
            ("![](a)\ncaption", 1),
            ("![](a) ![](b)\ncaption", 1),
        ] {
            let s = format!("<!-- k {{ layout:row ratio:1,2 -->\n{body}\n<!-- }} -->");
            let doc = FormatDocument::new(s);
            assert_eq!(doc.layout_ratio(&(0..0)).count, count, "{body}");
        }
    }

    #[test]
    fn warning_in_a_chain_uses_utf16_and_ignores_wrapped_groups() {
        let s = "😀\r\n<!-- k { layout:col ratio:1 wrap:true -->\r\nA\r\n\r\n<!-- k ratio:1,2,3 -->\r\n<!-- k color:blue -->\r\n| A | B |\r\n| --- | --- |\r\n<!-- } -->";
        let doc = FormatDocument::new(s.to_owned());
        let warnings = doc.ratio_warnings();
        assert_eq!(warnings.len(), 1);
        let w = &warnings[0];
        assert_eq!((w.expected, w.actual), (2, 3));
        assert_eq!(
            &s[doc.byte(w.start).unwrap()..doc.byte(w.end).unwrap()],
            "ratio:1,2,3"
        );
        let at = doc.utf16(s.find("| A").unwrap());
        let edit = doc
            .edit_table_columns(
                &[FormatRange {
                    anchor: at,
                    head: at,
                }],
                0,
                &[Some(1), None, Some(0)],
            )
            .unwrap();
        assert!(edit.changes.is_empty());
    }

    #[test]
    fn table_without_local_ratio_never_edits_its_layout() {
        let s = "<!-- k { layout:row ratio:3,1 -->\n| A | B |\n| --- | --- |\n\nB\n<!-- } -->";
        let doc = FormatDocument::new(s.to_owned());
        let at = doc.utf16(s.find("| A").unwrap());
        let ranges = [FormatRange {
            anchor: at,
            head: at,
        }];
        let state = doc.inspect(&ranges, 0).unwrap();
        assert_eq!(state.ratio_layout.value.as_deref(), Some("3:1"));
        assert!(state.ratio_table.unwrap().value.is_none());
        assert!(doc
            .edit_table_columns(&ranges, 0, &[Some(1), Some(0)])
            .unwrap()
            .changes
            .is_empty());
    }
}
