//! Local source edits for formatting commands.

use super::*;
use crate::kmark_param_schema::is_valid_kmark_value;
use std::fmt::Write;

#[path = "kmark_format_markdown.rs"]
mod markdown;
#[path = "kmark_format_rewrite.rs"]
mod rewrite;
#[path = "kmark_format_toolbar.rs"]
mod toolbar;

const CLOSE: &str = "<!-- kmark } -->";
const PROTECTED: &str = "コード・数式・コメントの内部は書式設定の対象外";

/// Carry Markdown's backslash parity across adjacent source and edit chunks.
fn trailing_escape(text: &str, previous: bool) -> bool {
    let count = text
        .as_bytes()
        .iter()
        .rev()
        .take_while(|&&b| b == b'\\')
        .count();
    (count % 2 != 0) ^ (previous && count == text.len())
}

#[derive(Debug, Clone)]
struct Patch {
    range: Range<usize>,
    insert: String,
    // At a selection boundary only the opening delimiter belongs before the caret.
    left: usize,
}

impl Patch {
    fn replace(range: Range<usize>, insert: String) -> Self {
        let left = insert.encode_utf16().count();
        Self {
            range,
            insert,
            left,
        }
    }

    fn before(pos: usize, insert: String) -> Self {
        Self::replace(pos..pos, insert)
    }
    fn after(pos: usize, insert: String) -> Self {
        Self {
            range: pos..pos,
            insert,
            left: 0,
        }
    }
}

fn encode(key: &str, value: &str) -> Result<String, &'static str> {
    if !is_valid_kmark_value(key, value) || value.contains("<!--") {
        return Err("指定値または単位が不正");
    }
    if key == "ratio" {
        return Ok(value.replace(',', ":"));
    }
    let quote = value.is_empty()
        || value.contains(['{', '}', '"', '\''])
        || (value.contains(char::is_whitespace)
            && !param_spec(key).is_some_and(|s| {
                matches!(
                    s.rule,
                    "padding" | "margin" | "tablePadding" | "shadow" | "vector3"
                )
            }));
    if !quote {
        return Ok(value.to_owned());
    }
    if !value.contains('"') {
        Ok(format!("\"{value}\""))
    } else if !value.contains('\'') {
        Ok(format!("'{value}'"))
    } else {
        Err("引用符を含む値を安全に出力できない")
    }
}

pub(super) fn encode_values(values: &Values) -> Result<String, &'static str> {
    let mut args = String::new();
    for (key, value) in values {
        if !args.is_empty() {
            args.push(' ');
        }
        write!(args, "{key}:{}", encode(key, value)?).expect("write to String");
    }
    Ok(args)
}

fn toggle(key: &str, state: &FormatParam) -> Result<String, &'static str> {
    let value = state.value.as_deref().unwrap_or_default();
    let value = match key {
        "font_weight" if matches!(value, "bold" | "bolder" | "600" | "700" | "800" | "900") => {
            "normal"
        }
        "font_weight" => "bold",
        "font_style" if matches!(value, "italic" | "oblique") => "normal",
        "font_style" => "italic",
        _ if param_spec(key).is_some_and(|s| s.param_type == "boolean") => {
            if value == "true" {
                "false"
            } else {
                "true"
            }
        }
        _ => return Err("切り替えできない項目"),
    };
    Ok(value.to_owned())
}

fn delimited(args: &str) -> String {
    if args.is_empty() {
        "<!-- kmark { -->".into()
    } else {
        format!("<!-- kmark {{ {args} -->")
    }
}

impl FormatDocument {
    pub fn edit(
        &self,
        ranges: &[FormatRange],
        main: usize,
        action: FormatAction,
        scope: FormatScope,
        mut values: Values,
        keys: Vec<String>,
    ) -> Result<FormatEdit, &'static str> {
        let selected = self.selections(ranges)?;
        if main >= selected.len() {
            return Err("主選択が不正");
        }
        if let FormatAction::Markdown(command) = action {
            return self.edit_markdown(ranges, &selected, command);
        }
        let mut patches = Vec::new();
        if matches!(action, FormatAction::Migrate) {
            self.migrate(&mut patches)?;
            return self.finish(ranges, patches);
        }
        if matches!(action, FormatAction::MigrateItalic) {
            for (start, end) in self.legacy_italic_ranges() {
                patches.push(Patch::replace(start..start + 1, "*".into()));
                patches.push(Patch::replace(end - 1..end, "*".into()));
            }
            return self.finish(ranges, patches);
        }
        let inspection = self.inspect(ranges, main)?;
        if inspection.protected {
            return Err(PROTECTED);
        }
        // An explicit inline request must never fall back to a paragraph
        // command when the new selection is a code fence, link URL or marker.
        // Ordinary empty carets receive their format via Insert after typing.
        if scope == FormatScope::Inline
            && matches!(action, FormatAction::Set | FormatAction::Toggle)
            && selected.iter().any(|r| {
                let line = &self.lines[self.target_line(self.line(r.start))];
                !(line.standalone && line.target == "text")
                    && self.inline_sample(r).is_none()
                    && (r.is_empty() || self.visible(r).is_empty())
            })
        {
            return Err(PROTECTED);
        }
        let mut remove: BTreeSet<_> = keys.iter().cloned().collect();
        if matches!(action, FormatAction::Toggle) {
            for key in &remove {
                let state = inspection
                    .params
                    .get(key.as_str())
                    .ok_or("項目が見つからない")?;
                values.insert(key.clone(), toggle(key, state)?);
            }
        }
        if matches!(action, FormatAction::Clear) {
            values.clear();
            if remove.is_empty() {
                remove.extend(
                    KMARK_PARAM_SPECS
                        .iter()
                        .filter(|s| text_key(s.name))
                        .map(|s| s.name.to_owned()),
                );
            }
        }
        remove.extend(values.keys().cloned());
        if remove.iter().any(|k| param_spec(k).is_none()) {
            return Err("未登録の項目");
        }
        if values
            .get("use")
            .is_some_and(|name| !inspection.presets.contains(name))
        {
            return Err("スタイルが未定義");
        }
        if values.contains_key("define") {
            let mut props = self.styles_at(selected[main].start);
            if values.len() == 1 {
                props.retain(|k, _| {
                    param_spec(k).is_some_and(|s| s.contexts.contains(&"definition")) && k != "use"
                });
                values.extend(props.into_iter().map(|(k, (v, _))| (k, v)));
            }
            let start = self.lines[self.block_start(selected[main].start)].start;
            let args = encode_values(&values)?;
            patches.push(Patch::before(
                start,
                format!("<!-- kmark {args} -->{}", self.eol),
            ));
            return self.finish(ranges, patches);
        }
        if values.keys().any(|key| {
            !inspection
                .params
                .get(key.as_str())
                .is_some_and(|s| s.applicable)
        }) {
            return Err("選択した対象に適用できない項目");
        }
        // A single table owns its columns, even when placed inside a grid.
        // An explicit scope edit always addresses the outer grid instead.
        let table_ratio = remove.contains("ratio")
            && remove.iter().all(|key| {
                key == "ratio"
                    || block_key(key)
                    || param_spec(key).is_some_and(|spec| spec.group == "table")
            })
            && matches!(scope, FormatScope::Auto | FormatScope::Block)
            && inspection.targets.len() == 1
            && inspection.targets.contains("table");
        // The ratio panel distinguishes a table from a grid even when one
        // is nested inside the other. Recheck that distinction on replay:
        // applying a table ratio to a paragraph must never create a grid.
        if let Some(value) = values
            .get("ratio")
            .filter(|_| matches!(action, FormatAction::Set))
        {
            if scope == FormatScope::Block && !table_ratio {
                return Err("選択した対象に適用できない項目");
            }
            let count = crate::kmark_ratio::Ratio::parse(value)
                .ok_or("指定値または単位が不正")?
                .len();
            for range in &selected {
                let target = if table_ratio {
                    self.table_ratio(range.start)
                        .ok_or("選択した対象に適用できない項目")?
                } else {
                    self.layout_ratio(range)
                };
                let wrap = !table_ratio && values.get("wrap").map_or(target.wrap, |v| v == "true");
                if !wrap && count != target.count {
                    return Err("比率の個数が枠数と一致しない");
                }
            }
        }
        if !table_ratio
            && values.contains_key("ratio")
            && !values.contains_key("layout")
            && inspection.ratio_layout.direction.is_none()
        {
            values.insert("layout".to_owned(), "row".to_owned());
            remove.insert("layout".to_owned());
        }
        let args = encode_values(&values)?;
        let all_text = remove.iter().all(|key| text_key(key) || key == "use");
        let page = remove.iter().any(|k| page_key(k));
        let layout = !table_ratio
            && remove
                .iter()
                .any(|k| param_spec(k).is_some_and(|s| s.group == "layout"));
        if let FormatAction::Insert(text) = action {
            if !inspection.can_type || text.is_empty() || !all_text || args.is_empty() {
                return Err("入力書式が不正");
            }
            if let Some(result) = self.markdown_insert(ranges, &selected, &text, &values, &keys) {
                return Ok(result.with_applied(FormatScope::Inline, &values));
            }
            for r in selected {
                let open = format!("{}{text}", delimited(&args));
                let left = open.encode_utf16().count();
                patches.push(Patch {
                    range: r,
                    insert: format!("{open}{CLOSE}"),
                    left,
                });
            }
            return Ok(self
                .finish(ranges, patches)?
                .with_applied(FormatScope::Inline, &values));
        }
        let wrap = matches!(action, FormatAction::Wrap);
        if page
            && remove.iter().all(|k| page_key(k))
            && (scope == FormatScope::Document
                || (scope == FormatScope::Auto && !inspection.has_page_scope))
        {
            self.edit_document_page(&remove, &values, &args, &mut patches)?;
            let result = self.finish(ranges, patches)?;
            return Ok(if values.is_empty() {
                result
            } else {
                result.with_applied(scope, &values)
            });
        }
        let is_toc = remove.iter().any(|k| k == "toc" || k.starts_with("toc_"));
        let shared = remove.iter().any(|key| block_key(key)) && !is_toc;
        // A single panel transaction may contain both box fields and e.g.
        // video options. Write them together only if the media is the head.
        let split = if shared && !page && !layout && remove.iter().any(|key| !block_key(key)) {
            let (outer, local): (BTreeSet<_>, BTreeSet<_>) =
                remove.iter().cloned().partition(|k| block_key(k));
            let (box_values, element_values): (Values, Values) =
                values.clone().into_iter().partition(|(k, _)| block_key(k));
            Some((
                outer,
                encode_values(&box_values)?,
                local,
                encode_values(&element_values)?,
            ))
        } else {
            None
        };
        let mut handled = BTreeSet::new();
        let mut inline = Vec::new();
        for r in &selected {
            if !wrap
                && !page
                && !layout
                && matches!(
                    scope,
                    FormatScope::Auto | FormatScope::Block | FormatScope::Inline
                )
            {
                if let Some((index, _)) = self.inline_sample(r) {
                    if handled.insert((index, 0)) {
                        self.update_marker(index, &remove, &args, &mut patches);
                    }
                    continue;
                }
            }
            // Editing on a layout's prelude or opening line targets the
            // corresponding level rather than the first paragraph inside it.
            if !wrap
                && !page
                && !layout
                && matches!(scope, FormatScope::Auto | FormatScope::Block)
                && remove.iter().all(|key| layout_local_key(key))
            {
                if let Some(index) = self.lines[self.line(r.start)].marker {
                    let marker = &self.markers[index];
                    let opening = self.group_end(marker);
                    if r.end <= marker.span.end
                        && self.lines[opening.line]
                            .marker
                            .is_some_and(|id| self.layout_counts.contains_key(&id))
                    {
                        let target = if marker.kind == Kind::Open {
                            index
                        } else {
                            self.lines[opening.line - 1].marker.unwrap_or(index)
                        };
                        if handled.insert((target, 0)) {
                            self.update_group(target, &remove, &args, &mut patches);
                        }
                        continue;
                    }
                }
            }
            let first = self.target_line(self.line(r.start));
            let last = self.line(r.end.saturating_sub(1).max(r.start)).max(first);
            let block_only = self.lines[first].standalone
                || matches!(
                    self.lines[first].target,
                    "code" | "model" | "video" | "image" | "mermaid" | "plantuml" | "toc"
                );
            let is_inline = (scope == FormatScope::Inline && !self.lines[first].standalone)
                || (scope == FormatScope::Auto
                    && all_text
                    && !remove.contains("use")
                    && !r.is_empty()
                    && (!wrap || first == last)
                    && !block_only);
            if is_inline && !r.is_empty() {
                for part in self.visible(r) {
                    if let Some((index, _)) = self.inline_sample(&part) {
                        let marker = &self.markers[index];
                        if part != marker.span {
                            // Partial source selections cannot split a comment.
                            continue;
                        }
                        if !wrap {
                            if handled.insert((index, 0)) {
                                self.update_marker(index, &remove, &args, &mut patches);
                            }
                            continue;
                        }
                    }
                    inline.push(part);
                }
                continue;
            }
            if wrap {
                if !r.is_empty() {
                    let (start, end, _) =
                        self.scope_bounds(r, FormatScope::Selection, false, false);
                    if handled.insert((start, 1)) {
                        self.wrap_blocks(start, end, "", &mut patches)?;
                    }
                }
                continue;
            }
            if r.is_empty() && all_text && scope == FormatScope::Auto {
                if let Some(layer) = self
                    .layers_at(r.start)
                    .rev()
                    .find(|l| self.markers[l.marker].inline)
                {
                    if handled.insert((layer.marker, 0)) {
                        self.update_marker(layer.marker, &remove, &args, &mut patches);
                    }
                    continue;
                }
            }
            if page
                || layout
                || matches!(
                    scope,
                    FormatScope::Scope
                        | FormatScope::Document
                        | FormatScope::Section
                        | FormatScope::Selection
                        | FormatScope::Page
                )
            {
                let (start, end, marker) = self.scope_bounds(r, scope, page, layout);
                if !handled.insert((start, 1)) {
                    continue;
                }
                if let Some(index) = marker {
                    self.update_group(index, &remove, &args, &mut patches);
                } else if !args.is_empty() {
                    self.wrap_blocks(start, end, &args, &mut patches)?;
                }
                if page
                    && matches!(
                        scope,
                        FormatScope::Document | FormatScope::Section | FormatScope::Selection
                    )
                {
                    self.override_page_fields(start..end, marker, &remove, &values, &mut patches)?;
                }
                continue;
            }
            let from = self.line(r.start);
            // A caret on an explicit override continues to edit that marker.
            // From the content, target the leading directive once per block,
            // skipping nested layouts when the selection includes their owner.
            if shared {
                if let Some(index) = self.lines[from].marker {
                    let marker = &self.markers[index];
                    if marker.kind == Kind::Single
                        && r.end <= marker.span.end
                        && self.blocks.at(from).is_some_and(|b| from > b.first)
                    {
                        if handled.insert((index, 0)) {
                            self.update_group(index, &remove, &args, &mut patches);
                        }
                        continue;
                    }
                }
                let through = self.line(r.end.saturating_sub(1).max(r.start));
                let mut found = false;
                let (remove, args) = split
                    .as_ref()
                    .map_or((&remove, &args), |(keys, args, ..)| (keys, args));
                for block in self.blocks.runs(from..through + 1) {
                    if split.is_some() && (first..=last).contains(&block.first) {
                        // The native target below owns both sets of fields.
                        continue;
                    }
                    found = true;
                    if !handled.insert((block.first, 2)) {
                        continue;
                    }
                    let head = &self.lines[block.first];
                    if block.start < block.first {
                        if let Some(i) = self.lines[block.first - 1].marker {
                            self.update_group(i, remove, args, &mut patches);
                            continue;
                        }
                    }
                    if head.standalone && head.last == block.last {
                        if let Some(i) = head.marker {
                            self.update_marker(i, remove, args, &mut patches);
                            continue;
                        }
                    }
                    if !args.is_empty() {
                        patches.push(Patch::before(
                            head.start,
                            format!("<!-- kmark {args} -->{}", self.eol),
                        ));
                    }
                }
                if found && split.is_none() {
                    continue;
                }
            }
            for n in first..=last {
                let line = &self.lines[n];
                if line.page_break
                    || (line.marker.is_some() && !line.standalone)
                    || (line.start == line.end && first != last)
                    || !handled.insert((line.first, 2))
                {
                    continue;
                }
                let (remove, args) = match &split {
                    Some((_, _, keys, args))
                        if self.blocks.at(n).is_some_and(|b| b.first != line.first) =>
                    {
                        (keys, args)
                    }
                    _ => (&remove, &args),
                };
                if is_toc && line.target != "toc" {
                    if !args.is_empty() {
                        let prefix = if values.contains_key("toc") {
                            ""
                        } else {
                            "toc:true "
                        };
                        let pos = self.lines[self.block_start(line.start)].start;
                        patches.push(Patch::before(
                            pos,
                            format!("<!-- kmark {prefix}{args} -->{}", self.eol),
                        ));
                    }
                    break;
                }
                if line.standalone {
                    for l in &self.lines[line.first..=line.last] {
                        let id = l.marker.ok_or("単独ブロックの位置が不正")?;
                        if self.lines[self.markers[id].last_line].start != l.start {
                            continue;
                        }
                        self.update_marker(
                            id,
                            remove,
                            if l.start == self.lines[line.last].start {
                                args
                            } else {
                                ""
                            },
                            &mut patches,
                        );
                    }
                } else if let Some(index) = line
                    .first
                    .checked_sub(1)
                    .and_then(|p| self.lines[p].marker)
                    .filter(|&i| {
                        let m = &self.markers[i];
                        m.kind == Kind::Single && !self.lines[m.line].standalone && !m.has("toc")
                    })
                {
                    self.update_group(index, remove, args, &mut patches);
                } else if !args.is_empty() {
                    let pos = self.lines[line.first].start;
                    patches.push(Patch::before(
                        pos,
                        format!("<!-- kmark {args} -->{}", self.eol),
                    ));
                }
            }
        }
        if !inline.is_empty() {
            inline.sort_by_key(|p| p.start);
            if matches!(action, FormatAction::Clear) && scope == FormatScope::Auto {
                self.clear_full_blocks(&inline, &remove, &mut patches);
            }
            if matches!(action, FormatAction::Toggle) && values.len() == 1 {
                if let Some(result) =
                    self.markdown_edit(ranges, &inline, values.first_key_value(), &patches)
                {
                    return Ok(result.with_applied(FormatScope::Inline, &values));
                }
            }
            self.inline_edit(&inline, &remove, &args, wrap, &mut patches)?;
            if matches!(action, FormatAction::Clear) && keys.is_empty() {
                if let Some(result) = self.markdown_edit(ranges, &inline, None, &patches) {
                    return Ok(result);
                }
            }
        } else if !args.is_empty() && patches.is_empty() && handled.is_empty() {
            return Err("適用可能な文字・ブロックがない");
        }
        let mut result = self.finish(ranges, patches)?;
        if wrap {
            // A heading or Markdown delimiter may precede the first editable
            // character. Locate the new brace in the actual change set.
            let mut offset = 0;
            let mut cursors = Vec::new();
            for change in &result.changes {
                if let Some(at) = change.insert.find("<!-- kmark { -->") {
                    cursors.push((
                        change.from,
                        change.from
                            + offset
                            + change.insert[..at].encode_utf16().count()
                            + "<!-- kmark { ".len(),
                    ));
                }
                offset += change.insert.encode_utf16().count();
            }
            if cursors.is_empty() {
                return Err("適用可能な文字・ブロックがない");
            }
            for (r, original) in result.ranges.iter_mut().zip(&selected) {
                if original.is_empty() {
                    continue;
                }
                let start = self.utf16(original.start);
                let end = self.utf16(original.end);
                let first = cursors.partition_point(|(from, _)| *from < start);
                let item = cursors
                    .get(first)
                    .filter(|(from, _)| *from < end)
                    .or_else(|| {
                        first
                            .checked_sub(1)
                            .and_then(|i| cursors.get(i))
                            .filter(|(from, _)| {
                                *from
                                    == self
                                        .utf16(self.lines[self.block_start(original.start)].start)
                            })
                    });
                if let Some(&(_, cursor)) = item {
                    *r = FormatRange {
                        anchor: cursor,
                        head: cursor,
                    };
                }
            }
        }
        if matches!(action, FormatAction::Set | FormatAction::Toggle) && !values.is_empty() {
            let applied_scope = if table_ratio {
                FormatScope::Block
            } else if values.contains_key("ratio") {
                // A ratio-only edit of an existing layout inherits its axis.
                // Preserve that axis when replaying in a different layout.
                if let Some(axis) = inspection.ratio_layout.direction {
                    values.entry("layout".into()).or_insert(axis);
                }
                FormatScope::Scope
            } else if scope == FormatScope::Auto && !inline.is_empty() {
                FormatScope::Inline
            } else {
                scope
            };
            result = result.with_applied(applied_scope, &values);
        }
        Ok(result)
    }

    fn block_start(&self, pos: usize) -> usize {
        let n = self.line(pos);
        self.blocks
            .at(n)
            .map_or_else(|| self.chain(self.target_line(n)).start, |b| b.start)
    }

    /// Whole-block direct formatting is removable when the entire visible block
    /// is selected. Inside an inline override the block remains the parent.
    fn clear_full_blocks(
        &self,
        parts: &[Range<usize>],
        remove: &BTreeSet<String>,
        patches: &mut Vec<Patch>,
    ) {
        let blocks: BTreeSet<_> = parts
            .iter()
            .map(|p| self.lines[self.line(p.start)].first)
            .collect();
        for first in blocks {
            let Some(i) = first.checked_sub(1).and_then(|n| self.lines[n].marker) else {
                continue;
            };
            if self.markers[i].kind != Kind::Single || self.lines[first - 1].standalone {
                continue;
            }
            let last = self
                .blocks
                .at(first)
                .filter(|b| b.first == first)
                .map_or(self.lines[first].last, |b| b.last);
            let span = self.lines[first].start..self.lines[last].end;
            let selected = &parts[parts.partition_point(|p| p.start < span.start)
                ..parts.partition_point(|p| p.start < span.end)];
            if self.visible(&span) != selected {
                continue;
            }
            let mut keys = remove.clone();
            let start = self.markers.partition_point(|m| m.span.start < span.start);
            for m in self.markers[start..]
                .iter()
                .take_while(|m| m.span.start < span.end)
            {
                if m.inline {
                    for t in &m.tokens {
                        keys.remove(&t.key);
                    }
                }
            }
            self.update_group(i, &keys, "", patches);
        }
    }

    /// A standalone page directive also covers later appends. Keep it separate
    /// from the next directive chain, which may open a shorter scope or define a style.
    fn edit_document_page(
        &self,
        remove: &BTreeSet<String>,
        values: &Values,
        args: &str,
        patches: &mut Vec<Patch>,
    ) -> Result<(), &'static str> {
        let root = self
            .layers
            .iter()
            .find(|layer| layer.page)
            .and_then(|layer| {
                let m = &self.markers[layer.marker];
                let covers_document = self.text[..layer.range.start].trim().is_empty()
                    && m.pair
                        .is_none_or(|p| self.text[self.markers[p].span.end..].trim().is_empty());
                covers_document.then_some(layer.marker)
            });
        let mut prepend = !args.is_empty();
        if let Some(index) = root {
            let m = &self.markers[index];
            let mixed_scope = m.kind == Kind::Open
                && self.lines[self.chain(m.line).start..=m.line]
                    .iter()
                    .filter_map(|l| l.marker)
                    .any(|i| self.markers[i].tokens.iter().any(|t| !page_key(&t.key)));
            if mixed_scope {
                // A preceding directive can own all remaining fields. Even an
                // empty opening marker must then continue to delimit their scope.
                for n in self.chain(m.line) {
                    if let Some(id) = self.lines[n].marker.filter(|&i| self.markers[i].line == n) {
                        self.update_marker(id, remove, "", patches);
                    }
                }
                let next = self
                    .rewritten(m, remove, "")
                    .unwrap_or_else(|| format!("{} -->", &self.text[m.span.start..m.args]));
                if self.text[m.span.clone()] != next {
                    patches.push(Patch::replace(m.span.clone(), next));
                }
            } else {
                self.update_group(index, remove, args, patches);
                prepend = false;
                if m.kind == Kind::Open && !args.is_empty() {
                    self.unwrap_document_page(m, patches);
                }
            }
        }
        if prepend {
            let eol = self.eol;
            patches.push(Patch::before(0, format!("<!-- kmark {args} -->{eol}{eol}")));
        }
        self.override_page_fields(0..self.text.len(), root, remove, values, patches)
    }

    fn unwrap_document_page(&self, m: &Marker, patches: &mut Vec<Patch>) {
        // The field rewrite preserves the prefix ending in '{', even when
        // the field itself is grouped or the directive spans multiple lines.
        let brace = m.args - 1 - m.span.start;
        let strip_brace = |text: &mut String| {
            let before = text[..brace].ends_with(char::is_whitespace);
            let after = text[brace + 1..].starts_with(char::is_whitespace);
            let start = if after && text[..brace].ends_with(' ') {
                brace - 1
            } else {
                brace
            };
            text.replace_range(start..=brace, if before || after { "" } else { " " });
        };
        if let Some(change) = patches.iter_mut().find(|p| p.range == m.span) {
            strip_brace(&mut change.insert);
        } else {
            let mut text = self.text[m.span.clone()].to_owned();
            strip_brace(&mut text);
            patches.push(Patch::replace(m.span.clone(), text));
        }
        if let Some(next) = self.lines.get(m.last_line + 1) {
            if !self.text[next.start..next.end].trim().is_empty() {
                patches.push(Patch::before(next.start, self.eol.into()));
            }
        }
        if let Some(pair) = m.pair {
            let close = &self.markers[pair];
            let raw = &self.text[close.span.clone()];
            if raw.contains("//") || raw.contains("/*") {
                // Preserve annotations even though this is no longer a closing marker.
                if let Some(offset) = crate::kmark_syntax::mask_comments(raw).find('}') {
                    let start = close.span.start + offset;
                    patches.push(Patch::replace(start..start + 1, String::new()));
                }
            } else {
                self.remove_marker(close, patches);
            }
        }
    }

    /// Explicit boundaries include local overrides of the chosen page fields.
    /// A persistent setting moved inside a temporary scope must also continue
    /// after that scope, without repeating a page-number reset.
    fn override_page_fields(
        &self,
        span: Range<usize>,
        root: Option<usize>,
        remove: &BTreeSet<String>,
        values: &Values,
        patches: &mut Vec<Patch>,
    ) -> Result<(), &'static str> {
        let mut restore = Values::new();
        for layer in self
            .layers
            .iter()
            .filter(|l| l.page && span.contains(&l.range.start) && Some(l.marker) != root)
        {
            let m = &self.markers[layer.marker];
            let persistent = root.is_none()
                && !values.is_empty()
                && m.kind == Kind::Single
                && span.end < self.text.len()
                && self.layers_at(m.span.start).all(|l| {
                    let parent = &self.markers[l.marker];
                    parent.inline || parent.kind != Kind::Open || l.range.end >= span.end
                });
            let mut fields = BTreeSet::new();
            for n in self.chain(m.line).start..=m.line {
                let Some(id) = self.lines[n].marker else {
                    continue;
                };
                if self.markers[id].line != n {
                    continue;
                }
                for token in &self.markers[id].tokens {
                    if !page_key(&token.key) || !is_valid_kmark_value(&token.key, &token.value) {
                        continue;
                    }
                    if remove.contains(&token.key) {
                        fields.insert(token.key.clone());
                    }
                    if persistent && token.key != "page_number_reset" {
                        restore.insert(token.key.clone(), token.value.clone());
                    }
                }
            }
            if !fields.is_empty() {
                let local = values
                    .iter()
                    .filter(|(k, _)| fields.contains(*k))
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect();
                self.update_group(layer.marker, &fields, &encode_values(&local)?, patches);
            }
        }
        if !restore.is_empty() {
            patches.push(Patch::after(
                span.end,
                format!(
                    "<!-- kmark {} -->{}{}",
                    encode_values(&restore)?,
                    self.eol,
                    self.eol
                ),
            ));
        }
        Ok(())
    }

    fn scope_bounds(
        &self,
        r: &Range<usize>,
        scope: FormatScope,
        page: bool,
        layout: bool,
    ) -> (usize, usize, Option<usize>) {
        let mut first = self.block_start(r.start);
        let n = self.line(r.end.saturating_sub(1).max(r.start));
        let mut last = self
            .blocks
            .at(n)
            .map_or(self.lines[n].last, |b| b.last)
            .max(first);
        match scope {
            FormatScope::Section => {
                while first > 0 && !self.lines[first - 1].page_break {
                    first -= 1;
                }
                while last + 1 < self.lines.len() && !self.lines[last + 1].page_break {
                    last += 1;
                }
            }
            FormatScope::Document => {
                first = 0;
                last = self.lines.len() - 1;
            }
            FormatScope::Selection => {}
            FormatScope::Scope if !layout => {}
            _ => {
                let active_layout = layout
                    && self
                        .layers_at(r.start)
                        .any(|l| self.layout_counts.contains_key(&l.marker));
                let active = self.layers_at(r.start).rev().find(|l| {
                    let m = &self.markers[l.marker];
                    if page {
                        l.page
                    } else if active_layout {
                        self.layout_counts.contains_key(&l.marker)
                    } else {
                        m.kind == Kind::Open
                            && !m.inline
                            && (!layout
                                || l.styles.keys().any(|key| {
                                    param_spec(key).is_some_and(|s| s.group == "layout")
                                }))
                    }
                });
                if let Some(layer) = active {
                    return (layer.range.start, layer.range.end, Some(layer.marker));
                }
                if page {
                    first = 0;
                    last = self.lines.len() - 1;
                }
            }
        }
        let start = self.lines[first].start;
        let end = self.lines[last].next;
        let existing = self.lines[first]
            .marker
            .filter(|&i| {
                let m = &self.markers[i];
                (m.kind == Kind::Open && m.pair.is_some_and(|p| self.markers[p].line == last))
                    || (page
                        && m.kind == Kind::Single
                        && m.page()
                        && scope == FormatScope::Document)
            })
            .or_else(|| {
                // A mapped selection contains the same text after applying a scope,
                // with the two delimiters immediately outside its endpoints.
                first
                    .checked_sub(1)
                    .and_then(|n| self.lines[n].marker)
                    .filter(|&i| {
                        let m = &self.markers[i];
                        m.kind == Kind::Open
                            && m.pair.is_some_and(|p| self.markers[p].line == last + 1)
                    })
            });
        (start, end, existing)
    }

    /// A selection may enter or leave nested groups. Split only those crossing
    /// an endpoint so the new closing marker never consumes a different opener.
    fn wrap_blocks(
        &self,
        start: usize,
        end: usize,
        args: &str,
        patches: &mut Vec<Patch>,
    ) -> Result<(), &'static str> {
        let mut entering = Vec::new();
        let mut leaving = Vec::new();
        for m in &self.markers {
            if m.kind != Kind::Open || m.inline {
                continue;
            }
            let open = self.lines[self.chain(m.line).start].start;
            let close = m
                .pair
                .map_or(self.text.len() + 1, |id| self.markers[id].span.start);
            let destination = if open < start && close >= start && close < end {
                &mut entering
            } else if open >= start && open < end && close >= end {
                &mut leaving
            } else {
                continue;
            };
            let prefix = &self.text[open..self.lines[m.last_line].next];
            if self.lines[self.chain(m.line).start..=m.line]
                .iter()
                .filter_map(|l| l.marker)
                .flat_map(|i| &self.markers[i].tokens)
                .any(|t| {
                    matches!(t.key.as_str(), "layout" | "ratio")
                        || (t.key == "page_number_reset" && t.value == "true")
                })
            {
                return Err("レイアウトやページ番号リセットの境界で選択範囲を分けてから適用");
            }
            destination.push(prefix);
        }
        let newline = self.eol;
        let close_line = format!("{CLOSE}{newline}");
        let open = format!(
            "{}{}{newline}{}",
            close_line.repeat(entering.len()),
            delimited(args),
            entering.concat()
        );
        patches.push(Patch::before(start, open));
        let prefix = if end > start && self.text[..end].ends_with('\n') {
            ""
        } else {
            newline
        };
        let suffix = if end < self.text.len() || !leaving.is_empty() || self.text.ends_with('\n') {
            newline
        } else {
            ""
        };
        let restore = if end == self.text.len() {
            String::new()
        } else {
            leaving.concat()
        };
        patches.push(Patch::after(
            end,
            format!(
                "{prefix}{}{CLOSE}{suffix}{restore}",
                close_line.repeat(leaving.len())
            ),
        ));
        Ok(())
    }

    fn update_group(
        &self,
        index: usize,
        remove: &BTreeSet<String>,
        args: &str,
        patches: &mut Vec<Patch>,
    ) {
        let m = &self.markers[index];
        let mut group: Vec<_> = self
            .chain(m.line)
            .filter_map(|n| self.lines[n].marker.filter(|&i| self.markers[i].line == n))
            .collect();
        group.push(index);
        let separate = self.layout_preludes.contains_key(&index);
        let outer_remove;
        let preceding_keys = if separate {
            outer_remove = remove
                .iter()
                .filter(|key| !layout_local_key(key))
                .cloned()
                .collect();
            &outer_remove
        } else {
            remove
        };
        if group.len() == 1 || args.is_empty() {
            for i in group {
                self.update_marker(
                    i,
                    if i == index { remove } else { preceding_keys },
                    args,
                    patches,
                );
            }
            return;
        }
        // Preserve the user's split across adjacent comments. Replace a key
        // where it occurs, and prefer its deepest existing group for additions.
        let mut per_marker = BTreeMap::<usize, Vec<String>>::new();
        for (key, value) in crate::kmark_syntax::pairs(args) {
            let owner = group
                .iter()
                .copied()
                .filter(|&i| !separate || i == index || !layout_local_key(&key))
                .max_by_key(|&i| {
                    let item = &self.markers[i];
                    if item.tokens.iter().any(|t| t.key == key) {
                        return usize::MAX;
                    }
                    let body = &self.text[item.args..item.span.end - 3];
                    let syntax = crate::parse_kmark_directive(body);
                    rewrite::best_group(&syntax, &key).map_or(0, |node| node.key.len())
                })
                .unwrap_or(index);
            per_marker
                .entry(owner)
                .or_default()
                .push(format!("{key}:{value}"));
        }
        for i in group {
            self.update_marker(
                i,
                if i == index { remove } else { preceding_keys },
                &per_marker.remove(&i).unwrap_or_default().join(" "),
                patches,
            );
        }
    }

    pub(super) fn rewritten(
        &self,
        m: &Marker,
        remove: &BTreeSet<String>,
        args: &str,
    ) -> Option<String> {
        rewrite::rewrite(self, m, remove, args)
    }

    fn update_marker(
        &self,
        index: usize,
        remove: &BTreeSet<String>,
        args: &str,
        patches: &mut Vec<Patch>,
    ) {
        let m = &self.markers[index];
        if let Some(next) = self.rewritten(m, remove, args) {
            if self.text[m.span.clone()] != next {
                patches.push(Patch::replace(m.span.clone(), next));
            }
        } else {
            for id in std::iter::once(index).chain(m.pair) {
                self.remove_marker(&self.markers[id], patches);
            }
        }
    }

    fn remove_marker(&self, item: &Marker, patches: &mut Vec<Patch>) {
        let l = &self.lines[item.last_line];
        let range = if item.inline {
            item.span.clone()
        } else if item.kind == Kind::Close
            && l.end == self.text.len()
            && item
                .pair
                .is_some_and(|p| item.line > self.markers[p].last_line + 1)
        {
            self.lines[item.line - 1].end..l.next
        } else {
            self.lines[item.line].start..l.next
        };
        patches.push(Patch::replace(range, String::new()));
    }

    fn inline_edit(
        &self,
        parts: &[Range<usize>],
        remove: &BTreeSet<String>,
        args: &str,
        wrap: bool,
        patches: &mut Vec<Patch>,
    ) -> Result<(), &'static str> {
        let mut done = BTreeSet::new();
        let mut affected = BTreeSet::new();
        for part in parts {
            for layer in self.layers_at(part.start) {
                let m = &self.markers[layer.marker];
                if m.inline && m.kind == Kind::Open {
                    affected.insert(layer.marker);
                }
            }
        }
        // An exact match updates the existing directive. Never edit a shared definition.
        let mut partial = BTreeSet::new();
        for &index in &affected {
            let m = &self.markers[index];
            let Some(pair) = m.pair else {
                continue;
            };
            if self
                .layers_at(m.span.start)
                .any(|l| partial.contains(&l.marker))
            {
                continue;
            }
            let inside = m.span.end..self.markers[pair].span.start;
            let runs = self.visible(&inside);
            let first = parts.partition_point(|p| p.start < inside.start);
            let last = parts.partition_point(|p| p.start < inside.end);
            let selected = &parts[first..last];
            if selected.is_empty() {
                continue;
            }
            let exact = runs == selected;
            if exact && !wrap {
                let add = if selected.iter().any(|r| done.contains(&r.start)) {
                    ""
                } else {
                    args
                };
                self.update_marker(index, remove, add, patches);
                if !add.is_empty() {
                    done.extend(selected.iter().map(|r| r.start));
                }
                continue;
            }
            if !args.is_empty() || wrap || !m.tokens.iter().any(|t| remove.contains(&t.key)) {
                continue;
            }
            partial.insert(index);
        }
        for part in parts {
            let stack: Vec<_> = self
                .layers_at(part.start)
                .filter(|l| {
                    self.markers[l.marker].inline
                        && self.markers[l.marker].kind == Kind::Open
                        && l.range.end >= part.end
                })
                .skip_while(|l| !partial.contains(&l.marker))
                .map(|l| &self.markers[l.marker])
                .collect();
            if stack.is_empty() {
                continue;
            }
            let reduced: Vec<_> = stack
                .iter()
                .filter_map(|m| self.rewritten(m, remove, ""))
                .collect();
            // Strip touching delimiters before rebuilding the affected substack.
            // This also avoids introducing empty spans at the edges of a selection.
            let mut start = part.start;
            let mut end = part.end;
            let mut to_close = stack.len();
            let mut to_restore = stack.len();
            for m in stack.iter().rev() {
                if m.span.end != start {
                    break;
                }
                start = m.span.start;
                to_close -= 1;
            }
            for m in stack.iter().rev() {
                let close = &self.markers[m.pair.ok_or("範囲の終了記号が不足")?];
                if close.span.start != end {
                    break;
                }
                end = close.span.end;
                to_restore -= 1;
            }
            let restore = stack[..to_restore]
                .iter()
                .map(|m| &self.text[m.span.clone()])
                .collect::<String>();
            patches.push(Patch::replace(
                start..part.start,
                format!("{}{}", CLOSE.repeat(to_close), reduced.concat()),
            ));
            patches.push(Patch {
                range: part.end..end,
                insert: format!("{}{restore}", CLOSE.repeat(reduced.len())),
                left: 0,
            });
        }
        if !args.is_empty() || wrap {
            for part in parts {
                if done.contains(&part.start) {
                    continue;
                }
                patches.push(Patch::before(part.start, delimited(args)));
                patches.push(Patch::after(part.end, CLOSE.into()));
            }
        }
        Ok(())
    }

    fn migrate(&self, patches: &mut Vec<Patch>) -> Result<(), &'static str> {
        for m in &self.markers {
            for token in &m.tokens {
                let raw = &self.text[token.span.clone()];
                let Some((old, v)) = raw.split_once(':') else {
                    continue;
                };
                // A short child name is already canonical inside its group.
                if token.grouped {
                    let normalized = canonical_value(&token.key, v);
                    if normalized != v {
                        patches.push(Patch::replace(
                            token.span.clone(),
                            format!("{old}:{normalized}"),
                        ));
                    }
                    continue;
                }
                let name = token.key.as_str();
                if !is_valid_kmark_value(name, &token.value) {
                    continue;
                }
                let converted = canonical_value(name, v);
                if old != name || v != converted {
                    patches.push(Patch::replace(
                        token.span.clone(),
                        format!("{name}:{converted}"),
                    ));
                }
            }
        }
        Ok(())
    }

    fn finish(
        &self,
        ranges: &[FormatRange],
        mut patches: Vec<Patch>,
    ) -> Result<FormatEdit, &'static str> {
        patches.sort_by_key(|p| (p.range.start, p.range.end));
        let mut changes: Vec<FormatChange> = Vec::new();
        let mut left = Vec::new();
        let mut previous = 0;
        let mut escaped = false;
        for p in patches {
            if p.range.start < previous {
                return Err("複数の変更範囲が競合");
            }
            // An escaped comment would appear as literal markup. Check both
            // sides of a wrapper, including input inserted in the same patch.
            escaped = trailing_escape(&self.text[previous..p.range.start], escaped);
            for (i, chunk) in p.insert.split("<!--").enumerate() {
                if i > 0 && escaped {
                    return Err(
                        "バックスラッシュで書式記号が無効になるため、選択範囲を変更してください",
                    );
                }
                escaped = trailing_escape(chunk, i == 0 && escaped);
            }
            previous = p.range.end;
            let from = self.utf16(p.range.start);
            let to = self.utf16(p.range.end);
            if let Some(last) = changes.last_mut() {
                if from == last.from && from == to && last.to == from {
                    last.insert.push_str(&p.insert);
                    if let Some(before) = left.last_mut() {
                        *before += p.left;
                    }
                    continue;
                }
            }
            left.push(p.left);
            changes.push(FormatChange {
                from,
                to,
                insert: p.insert,
            });
        }
        let map = |at: usize| {
            let mut delta = 0isize;
            for (c, &before) in changes.iter().zip(&left) {
                if at < c.from {
                    break;
                }
                if c.from == c.to && at == c.from {
                    return at.saturating_add_signed(delta) + before;
                }
                let len = c.insert.encode_utf16().count();
                if at < c.to {
                    return c.from.saturating_add_signed(delta) + (at - c.from).min(len);
                }
                delta += len as isize - (c.to - c.from) as isize;
            }
            at.saturating_add_signed(delta)
        };
        let ranges = ranges
            .iter()
            .map(|r| FormatRange {
                anchor: map(r.anchor),
                head: map(r.head),
            })
            .collect();
        Ok(FormatEdit {
            changes,
            ranges,
            applied: None,
        })
    }
}
