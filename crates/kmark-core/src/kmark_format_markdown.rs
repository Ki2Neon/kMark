//! Toolbar edits use the same Markdown spans as inspection. Delimiters may
//! change meaning next to punctuation or other delimiters. Reparse a proposal
//! before committing it so a failed edit can use the kMark path instead.

use super::*;

#[derive(Clone, Copy)]
struct Mark {
    key: &'static str,
    on: &'static str,
    token: &'static str,
    bit: u8,
}

const MARKS: [Mark; 4] = [
    Mark {
        key: "underline",
        on: "true",
        token: "_",
        bit: 8,
    },
    Mark {
        key: "strike",
        on: "true",
        token: "~~",
        bit: 1,
    },
    Mark {
        key: "font_weight",
        on: "bold",
        token: "**",
        bit: 2,
    },
    Mark {
        key: "font_style",
        on: "italic",
        token: "*",
        bit: 4,
    },
];

impl Mark {
    fn for_key(key: &str) -> Option<Self> {
        MARKS.into_iter().find(|mark| mark.key == key)
    }

    fn pair(self, html: bool) -> (&'static str, &'static str) {
        if self.key == "underline" && html {
            ("<u>", "</u>")
        } else {
            (self.token, self.token)
        }
    }
}

impl MarkdownSpan {
    // Do not remove a kMark comment embedded inside a delimiter.
    fn delimiters(&self, source: &str) -> Option<[Range<usize>; 2]> {
        let raw = &source[self.range.clone()];
        let (open, close) = if self.token == "<u>" {
            if crate::underline_html_tag(raw.get(..3)?) != Some(true)
                || crate::underline_html_tag(raw.get(raw.len().checked_sub(4)?..)?) != Some(false)
            {
                return None;
            }
            (3, 4)
        } else {
            if !raw.starts_with(self.token) || !raw.ends_with(self.token) {
                return None;
            }
            (self.token.len(), self.token.len())
        };
        (raw.len() > open + close).then(|| {
            [
                self.range.start..self.range.start + open,
                self.range.end - close..self.range.end,
            ]
        })
    }
}

/// Return only the pieces outside the selected text, in source order.
fn retain_outside(mut run: Range<usize>, selected: &[Range<usize>], out: &mut Vec<Range<usize>>) {
    for part in &selected[selected.partition_point(|p| p.end <= run.start)..] {
        if part.start >= run.end {
            break;
        }
        if run.start < part.start {
            out.push(run.start..part.start);
        }
        run.start = part.end;
    }
    if !run.is_empty() {
        out.push(run);
    }
}

impl FormatDocument {
    /// A parser signature contains visible characters and their Markdown
    /// decorations, independent of kMark overrides and text event boundaries.
    fn markdown_chars(&self) -> impl Iterator<Item = (usize, char, u8)> + '_ {
        self.runs.iter().flat_map(|run| {
            let first = self.markdown_ends.partition_point(|end| *end <= run.start);
            let mut flags = 0;
            for span in &self.markdown[first..] {
                if span.range.start > run.start {
                    break;
                }
                if span.range.contains(&run.start) {
                    if let Some(mark) = Mark::for_key(span.key) {
                        flags |= mark.bit;
                    }
                }
            }
            self.text[run.clone()]
                .char_indices()
                .map(move |(i, c)| (run.start + i, c, flags))
        })
    }

    fn proposed(&self, ranges: &[FormatRange], patches: Vec<Patch>) -> Option<(FormatEdit, Self)> {
        let result = self.finish(ranges, patches).ok()?;
        let mut text = String::with_capacity(self.text.len());
        let mut offset = 0;
        for change in &result.changes {
            text.push_str(&self.text[offset..self.byte(change.from).ok()?]);
            text.push_str(&change.insert);
            offset = self.byte(change.to).ok()?;
        }
        text.push_str(&self.text[offset..]);
        Some((result, Self::new_with_syntax(text, self.syntax)))
    }

    /// A single toggle targets one mark. Clear direct formatting targets
    /// all four, without affecting explicit per-parameter panel commands.
    pub(super) fn markdown_edit(
        &self,
        ranges: &[FormatRange],
        parts: &[Range<usize>],
        toggle: Option<(&String, &String)>,
        base: &[Patch],
    ) -> Option<FormatEdit> {
        self.try_markdown_edit(
            ranges,
            parts,
            toggle,
            base,
            !self.syntax.underscore_underline,
        )
    }

    fn try_markdown_edit(
        &self,
        ranges: &[FormatRange],
        parts: &[Range<usize>],
        toggle: Option<(&String, &String)>,
        base: &[Patch],
        html: bool,
    ) -> Option<FormatEdit> {
        let (mask, on) = if let Some((key, value)) = toggle {
            let mark = Mark::for_key(key)?;
            if parts.iter().all(|p| self.text[p.clone()].trim().is_empty())
                || parts
                    .iter()
                    .any(|p| self.layers_at(p.start).any(|l| l.styles.contains_key(key)))
            {
                return None;
            }
            (mark.bit, value == mark.on)
        } else {
            (u8::MAX, false)
        };
        let mut removed = Vec::new();
        let mut keep = Vec::new();
        for mark in MARKS.into_iter().filter(|m| m.bit & mask != 0) {
            let mut runs = if on { parts.to_vec() } else { Vec::new() };
            for style in &self.markdown {
                if style.key != mark.key {
                    continue;
                }
                let span = &style.range;
                let mut i = parts.partition_point(|p| p.end < span.start);
                if !on && parts.get(i).is_some_and(|p| p.end == span.start) {
                    i += 1;
                }
                if !parts
                    .get(i)
                    .is_some_and(|p| p.start < span.end || (on && p.start == span.end))
                {
                    continue;
                }
                removed.extend(style.delimiters(&self.text)?);
                for run in self.visible(span) {
                    if on {
                        runs.push(run);
                    } else {
                        retain_outside(run, parts, &mut runs);
                    }
                }
            }
            keep.push((mark, runs));
        }
        if !on && removed.is_empty() {
            return None;
        }
        // Merge only through delimiters we remove. Link destinations, table
        // cells, code, line breaks and unrelated markup remain separate.
        let removed = merge(removed, &[]);
        let mut patches = base.to_vec();
        let mut retained = Vec::new();
        let mut closes = Vec::new();
        let mut try_html = false;
        for (mark, runs) in keep {
            let (open, close) = mark.pair(html);
            for run in merge(runs, &removed) {
                let raw = &self.text[run.clone()];
                let start = run.end - raw.trim_start().len();
                let end = run.start + raw.trim_end().len();
                if start >= end {
                    continue;
                }
                try_html |= mark.key == "underline" && !html;
                // When splitting a span the new delimiters surround the
                // retained neighbours and must stay outside the selection.
                if on {
                    patches.push(Patch::before(start, open.into()));
                    closes.push(Patch::after(end, close.into()));
                } else {
                    patches.push(Patch::after(start, open.into()));
                    closes.push(Patch::before(end, close.into()));
                    retained.push((mark, start, end));
                }
            }
        }
        patches.extend(closes.into_iter().rev());
        patches.extend(
            removed
                .iter()
                .cloned()
                .map(|r| Patch::replace(r, String::new())),
        );
        // A selection may include the old opening or closing delimiter.
        // Map that endpoint from the text side of the removed delimiter so
        // finish() applies the new opening/closing affinity at that position.
        let mut body = ranges.to_vec();
        if on && !removed.is_empty() {
            let inside = |pos, left| {
                let i = removed.partition_point(|r| self.utf16(r.end) < pos);
                match removed.get(i) {
                    Some(r) if self.utf16(r.start) <= pos => {
                        self.utf16(if left { r.end } else { r.start })
                    }
                    _ => pos,
                }
            };
            for r in &mut body {
                let (start, end) = if r.anchor <= r.head {
                    (&mut r.anchor, &mut r.head)
                } else {
                    (&mut r.head, &mut r.anchor)
                };
                let (from, to) = (inside(*start, true), inside(*end, false));
                if from <= to {
                    *start = from;
                    *end = to;
                }
            }
        }
        let (result, next) = self.proposed(&body, patches)?;
        let mut i = 0;
        let expected = self.markdown_chars().map(|(pos, c, mut flags)| {
            while i < parts.len() && parts[i].end <= pos {
                i += 1;
            }
            if parts.get(i).is_some_and(|p| p.contains(&pos)) {
                flags = if on { flags | mask } else { flags & !mask };
            }
            (c, if c.is_whitespace() { 0 } else { flags })
        });
        let actual = next
            .markdown_chars()
            .map(|(_, c, flags)| (c, if c.is_whitespace() { 0 } else { flags }));
        if expected.eq(actual) {
            return Some(result);
        }
        if try_html {
            // Intraword underscores are literal text. Explicit tags also
            // cover punctuation and touching emphasis when splitting spans.
            return self.try_markdown_edit(ranges, parts, toggle, base, true);
        }
        // Clearing the first letter of **a,b** leaves a comma at a boundary
        // where Markdown can't open strong emphasis. Restore only unselected
        // neighbours in kMark; keep the cleared text free of overrides.
        if toggle.is_some() || retained.is_empty() {
            return None;
        }
        let mut patches = base.to_vec();
        patches.extend(
            removed
                .into_iter()
                .map(|r| Patch::replace(r, String::new())),
        );
        for (mark, start, end) in retained {
            if self
                .layers_at(start)
                .any(|layer| layer.styles.contains_key(mark.key))
            {
                continue;
            }
            patches.push(Patch::after(
                start,
                delimited(&format!("{}:{}", mark.key, mark.on)),
            ));
            patches.push(Patch::before(end, CLOSE.into()));
        }
        let (result, next) = self.proposed(ranges, patches)?;
        self.markdown_chars()
            .map(|(_, c, _)| c)
            .eq(next.markdown_chars().map(|(_, c, _)| c))
            .then_some(result)
    }

    /// For Insert, keys identifies explicitly assigned panel parameters. Only
    /// pending toolbar toggles participate in Markdown delimiter generation.
    pub(super) fn markdown_insert(
        &self,
        ranges: &[FormatRange],
        selected: &[Range<usize>],
        text: &str,
        values: &Values,
        keys: &[String],
    ) -> Option<FormatEdit> {
        if self.syntax.underscore_underline && values.contains_key("underline") {
            if let Some(result) =
                self.try_markdown_insert(ranges, selected, text, values, keys, false)
            {
                return Some(result);
            }
        }
        self.try_markdown_insert(ranges, selected, text, values, keys, true)
    }

    fn try_markdown_insert(
        &self,
        ranges: &[FormatRange],
        selected: &[Range<usize>],
        text: &str,
        values: &Values,
        keys: &[String],
        html: bool,
    ) -> Option<FormatEdit> {
        let mut args = values.clone();
        let mut open = String::new();
        let mut close = String::new();
        let mut mask = 0;
        let mut split = Vec::new();
        for mark in MARKS {
            let Some(value) = args.get(mark.key) else {
                continue;
            };
            if keys.iter().any(|k| k == mark.key)
                || selected.iter().any(|r| {
                    self.layers_at(r.start)
                        .any(|l| l.styles.contains_key(mark.key))
                })
            {
                continue;
            }
            if value == mark.on {
                let pair = mark.pair(html);
                open.push_str(pair.0);
                close.insert_str(0, pair.1);
            } else if matches!(value.as_str(), "normal" | "false") {
                split.push(mark);
            } else {
                continue;
            }
            args.remove(mark.key);
            mask |= mark.bit;
        }
        if mask == 0 {
            return None;
        }
        if !args.is_empty() {
            open.insert_str(0, &delimited(&encode_values(&args).ok()?));
            close.push_str(CLOSE);
        }
        let mut patches = Vec::new();
        let mut positions = Vec::new();
        for r in selected {
            let mut prefix = open.clone();
            let mut suffix = close.clone();
            let mut expected = mask;
            for mark in &split {
                let span = self
                    .markdown
                    .iter()
                    .rev()
                    .find(|span| span.key == mark.key && span.range.contains(&r.start))?;
                let [left, right] = span.delimiters(&self.text)?;
                if r.start < left.end || r.start > right.start {
                    return None;
                }
                let rewrite = html && mark.key == "underline" && span.token != "<u>";
                let (opening, closing) = if rewrite {
                    mark.pair(true)
                } else {
                    (&self.text[left.clone()], &self.text[right.clone()])
                };
                if r.start == left.end {
                    patches.push(Patch::replace(left, String::new()));
                } else {
                    prefix.insert_str(0, closing);
                    if rewrite {
                        patches.push(Patch::replace(left, opening.into()));
                    }
                }
                if r.start == right.start {
                    patches.push(Patch::replace(right, String::new()));
                } else {
                    suffix.push_str(opening);
                    if rewrite {
                        patches.push(Patch::replace(right, closing.into()));
                    }
                }
                expected &= !mark.bit;
            }
            let left = prefix.encode_utf16().count() + text.encode_utf16().count();
            patches.push(Patch {
                range: r.clone(),
                insert: format!("{prefix}{text}{suffix}"),
                left,
            });
            positions.push((r.start, expected));
        }
        let (result, next) = self.proposed(ranges, patches)?;
        let mut after = next.markdown_chars();
        let mut previous = self.markdown_chars().peekable();
        positions.sort_unstable();
        for (pos, expected) in positions {
            while previous.peek().is_some_and(|(i, _, _)| *i < pos) {
                let (_, c, flags) = previous.next()?;
                let (_, n, new_flags) = after.next()?;
                if c != n || flags != new_flags {
                    return None;
                }
            }
            for c in text.chars() {
                let (_, n, flags) = after.next()?;
                if c != n || flags & mask != expected {
                    return None;
                }
            }
        }
        previous
            .map(|(_, c, f)| (c, f))
            .eq(after.map(|(_, c, f)| (c, f)))
            .then_some(result)
    }
}

fn merge(mut runs: Vec<Range<usize>>, gaps: &[Range<usize>]) -> Vec<Range<usize>> {
    runs.sort_unstable_by_key(|r| r.start);
    let mut merged: Vec<Range<usize>> = Vec::new();
    for run in runs {
        if let Some(last) = merged.last_mut() {
            if last.end >= run.start
                || gaps
                    .binary_search_by_key(&last.end, |g| g.start)
                    .is_ok_and(|i| gaps[i].end == run.start)
            {
                last.end = last.end.max(run.end);
                continue;
            }
        }
        merged.push(run);
    }
    merged
}
