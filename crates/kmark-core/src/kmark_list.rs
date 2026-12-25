//! List markers belong to siblings of the same Markdown parent and source
//! block. A change of delimiter can create several CommonMark lists within
//! that run. Only the first item chooses the marker for the run.
use super::*;
use crate::FormatChange;

#[derive(Default)]
struct Siblings {
    block: Option<usize>,
    delimiter: u8,
    task: bool,
    count: usize,
}

impl Siblings {
    fn next(&mut self, block: usize, delimiter: u8, task: bool) -> String {
        if self.block != Some(block) {
            self.block = Some(block);
            self.delimiter = delimiter;
            self.task = task;
            self.count = 0;
        }
        self.count += 1;
        match self.delimiter {
            b'.' | b')' => format!("{}{}", self.count, self.delimiter as char),
            bullet => (bullet as char).to_string(),
        }
    }
}

struct Edit {
    range: Range<usize>,
    insert: String,
}

#[derive(Default)]
struct Level {
    siblings: Siblings,
    column: usize,
    content: usize,
    corrected_content: usize,
}

/// Physical columns identify siblings even when a wrong number temporarily
/// makes a marker too wide for CommonMark to recognise the next child.
#[derive(Default)]
struct Levels(Vec<Level>);

/// Tab stops are four columns apart in CommonMark. Keep byte coordinates
/// for all replacements, even when the visible column is different.
fn columns(prefix: &str) -> usize {
    prefix.bytes().fold(0, |column, byte| {
        column + if byte == b'\t' { 4 - column % 4 } else { 1 }
    })
}

impl Levels {
    fn item(&mut self, block: usize, column: usize, marker: &Marker) -> (String, bool, usize) {
        let depth = self.0.partition_point(|level| level.column + 2 <= column);
        let aligned = if depth == 0 {
            column
        } else {
            let parent = &self.0[depth - 1];
            parent.corrected_content + column.saturating_sub(parent.content)
        };
        self.0.truncate(depth + 1);
        if depth == self.0.len() {
            self.0.push(Level::default());
        }
        let level = &mut self.0[depth];
        let text = level
            .siblings
            .next(block, marker.delimiter, marker.checkbox);
        level.column = column;
        level.content = column + marker.width + marker.gap;
        level.corrected_content = aligned + text.len() + marker.gap;
        (text, level.siblings.task, aligned)
    }
}

struct Marker {
    delimiter: u8,
    width: usize,
    gap: usize,
    body: usize,
    checkbox: bool,
}

impl Marker {
    fn parse(rest: &str) -> Option<Self> {
        let digits = rest.bytes().take_while(u8::is_ascii_digit).count();
        let &delimiter = rest.as_bytes().get(digits)?;
        let width = digits + 1;
        if !matches!(
            (digits, delimiter),
            (0, b'-' | b'*' | b'+') | (1..=9, b'.' | b')')
        ) || (rest.len() > width && !rest[width..].starts_with([' ', '\t']))
        {
            return None;
        }
        let body = rest[width..].trim_start_matches([' ', '\t']);
        let gap = rest.len() - width - body.len();
        let checkbox = matches!(
            body.as_bytes(),
            [b'[', b'x' | b'X' | b' ', b']', b' ' | b'\t', ..] | [b'[', b'x' | b'X' | b' ', b']']
        );
        Some(Self {
            delimiter,
            width,
            gap: if (1..=4).contains(&gap) { gap } else { 1 },
            body: rest.len() - body.len(),
            checkbox,
        })
    }

    fn amend(&self, changes: &mut Vec<Edit>, start: usize, rest: &str, marker: String, task: bool) {
        if rest[..self.width] != marker {
            // Leave the delimiter outside a numeric replacement so a caret
            // immediately after the digits stays before the dot.
            let shared = usize::from(marker.as_bytes().last() == Some(&self.delimiter));
            changes.push(Edit {
                range: start..start + self.width - shared,
                insert: marker[..marker.len() - shared].to_owned(),
            });
        }
        // The first sibling chooses checkbox presence. Existing checked
        // state belongs to the item, not to the group.
        let at = start + self.body;
        if task && !self.checkbox {
            let insert = if self.body == self.width {
                " [ ] "
            } else {
                "[ ] "
            };
            changes.push(Edit {
                range: at..at,
                insert: insert.to_owned(),
            });
        } else if !task && self.checkbox {
            let end = at + 3 + usize::from(rest.len() > self.body + 3);
            changes.push(Edit {
                range: at..end,
                insert: String::new(),
            });
        }
    }
}

/// Shift only the container spaces, never the text of a lazy continuation.
fn indentation(raw: &str, start: usize, column: usize, target: usize) -> Option<Edit> {
    if column == target
        || column > raw.len()
        || !raw.as_bytes()[target.min(column)..column]
            .iter()
            .all(|b| *b == b' ')
    {
        return None;
    }
    Some(Edit {
        range: start + target.min(column)..start + column,
        insert: " ".repeat(target.saturating_sub(column)),
    })
}

fn edits(
    source: &str,
    offset: usize,
    blocks: &BlockIndex,
    markdown: &PreprocessedMarkdown,
    events: &[OwnedEvent],
    preview: bool,
) -> Vec<Edit> {
    if !events
        .iter()
        .any(|e| matches!(e.event, Event::Start(Tag::Item)))
    {
        return Vec::new();
    }
    let clean_lines = collect_line_starts(&markdown.content);
    let lines = collect_markdown_line_spans(source);
    let source_line = |pos| {
        let clean = resolve_line_number(&clean_lines, pos);
        let line = markdown
            .source_line_by_clean_line
            .get(clean)
            .copied()
            .unwrap_or(offset + clean);
        (line - offset, pos - clean_lines[clean])
    };
    let mut scopes = vec![Levels::default()];
    let mut changes = Vec::new();
    let mut indents = std::collections::BTreeMap::new();
    let mut item_depth = 0;
    let mut after_break = false;
    for event in events {
        let previous_break = std::mem::replace(
            &mut after_break,
            matches!(event.event, Event::SoftBreak | Event::HardBreak),
        );
        let parsed = match event.event {
            Event::Start(Tag::Item) => {
                item_depth += 1;
                true
            }
            Event::End(TagEnd::Item) => {
                item_depth -= 1;
                continue;
            }
            Event::Start(
                Tag::BlockQuote(_) | Tag::FootnoteDefinition(_) | Tag::DefinitionListDefinition,
            ) => {
                scopes.push(Levels::default());
                continue;
            }
            Event::End(
                TagEnd::BlockQuote(_)
                | TagEnd::FootnoteDefinition
                | TagEnd::DefinitionListDefinition,
            ) => {
                scopes.pop();
                continue;
            }
            // Only "1." can interrupt an item's paragraph in CommonMark.
            // A mistyped first child appears as ordinary text after a break.
            Event::Text(_) if previous_break && item_depth > 0 => false,
            _ => continue,
        };
        let rest = &markdown.content[event.range.start..];
        let spaces = rest.len() - rest.trim_start_matches([' ', '\t']).len();
        let (first, column) = source_line(event.range.start + spaces);
        let (Some(block), Some(line)) = (blocks.at(first), lines.get(first)) else {
            continue;
        };
        let raw = &source[line.start..line.content_end];
        let Some(rest) = raw.get(column..) else {
            continue;
        };
        let Some(marker) = Marker::parse(rest) else {
            continue;
        };
        let clean_start = event.range.start + spaces - column;
        // Never project an offset across a removed inline directive.
        if !markdown.content[clean_start..].starts_with(&raw[..column + marker.width]) {
            continue;
        }
        let levels = scopes.last_mut().unwrap();
        let prefix = &raw[..column];
        let standalone = prefix.trim_matches([' ', '\t', '>']).is_empty();
        let visual = columns(prefix);
        if !parsed && (!standalone || levels.0.first().is_none_or(|root| visual < root.column + 2))
        {
            continue;
        }
        // A new top-level item after a blank is not a short-indented
        // child of the preceding list. Reopened ancestors keep their gutter.
        if parsed
            && item_depth == 1
            && levels
                .0
                .first()
                .is_some_and(|root| root.siblings.block != Some(block.start))
        {
            levels.0.clear();
        }
        let (text, task, target) = levels.item(block.start, visual, &marker);
        let aligned = (column + target).saturating_sub(visual);
        if standalone && levels.0.len() > 1 {
            indents.remove(&first);
            if let Some(edit) = indentation(raw, line.start, column, aligned) {
                indents.insert(first, edit);
            }
        }
        let content = column + marker.width + marker.gap;
        let corrected = aligned + text.len() + marker.gap;
        // CommonMark requires whitespace after the closing bracket. Supply
        // it only to the renderer for an empty checkbox at end of file.
        if preview
            && task
            && marker.checkbox
            && marker.body + 3 == rest.len()
            && line.content_end == source.len()
        {
            changes.push(Edit {
                range: source.len()..source.len(),
                insert: " ".into(),
            });
        }
        marker.amend(&mut changes, line.start + column, rest, text, task);
        // Continuations keep their relative indentation when a marker gains
        // or loses digits. A more specific child can replace this adjustment.
        if parsed && content != corrected {
            let last = source_line(event.range.end - 1).0.min(lines.len() - 1);
            for (n, line) in lines.iter().enumerate().take(last + 1).skip(first + 1) {
                let raw = &source[line.start..line.content_end];
                if raw.len() >= content
                    && raw.as_bytes()[column..content].iter().all(|b| *b == b' ')
                    && !raw.trim_matches([' ', '\t', '>']).is_empty()
                {
                    if let Some(edit) = indentation(raw, line.start, content, corrected) {
                        indents.insert(n, edit);
                    }
                }
            }
        }
    }
    changes.extend(indents.into_values());
    changes.sort_by_key(|change| (change.range.start, change.range.end));
    changes
}

fn apply(source: &str, edits: Vec<Edit>) -> Option<String> {
    if edits.is_empty() {
        return None;
    }
    let mut output = String::with_capacity(source.len());
    let mut prev = 0;
    for edit in edits {
        output.push_str(&source[prev..edit.range.start]);
        output.push_str(&edit.insert);
        prev = edit.range.end;
    }
    output.push_str(&source[prev..]);
    Some(output)
}

pub(super) fn normalized(
    source: &str,
    offset: usize,
    blocks: &BlockIndex,
    markdown: &PreprocessedMarkdown,
    events: &[OwnedEvent],
) -> Option<String> {
    stabilize(
        source,
        edits(source, offset, blocks, markdown, events, true),
    )
}

fn source_edits(source: &str) -> Vec<Edit> {
    if !source
        .as_bytes()
        .iter()
        .any(|c| matches!(c, b'-' | b'*' | b'+' | b'.' | b')'))
    {
        return Vec::new();
    }
    let comments = markdown_comment_index(source);
    let blocks = BlockIndex::new(source, &comments, &Default::default());
    let markdown = preprocess_indexed_comments(source, 0, &comments);
    let events = collect_preprocessed_markdown_events(&markdown);
    edits(source, 0, &blocks, &markdown, &events, false)
}

// Changing indentation can expose a list in what CommonMark previously
// read as a continuation (e.g. a quote nested under a short indent).
// Keep the common unchanged case to one parse. Bound reparsing of
// adversarially nested input independently of document length.
fn stabilize(source: &str, first: Vec<Edit>) -> Option<String> {
    let mut current = apply(source, first)?;
    for _ in 0..7 {
        let Some(next) = apply(&current, source_edits(&current)) else {
            break;
        };
        current = next;
    }
    Some(current)
}

pub(crate) fn normalize_source(source: &str) -> Option<String> {
    stabilize(source, source_edits(source))
}

/// Merge all passes into one UTF-16 replacement per changed line. Keep the
/// common prefix and suffix outside each edit to preserve selections, line
/// endings and the anchors used by the layout-ratio synchronizer.
pub fn sync_markdown_lists(source: &str) -> Vec<FormatChange> {
    let Some(corrected) = normalize_source(source) else {
        return Vec::new();
    };
    let mut changes = Vec::new();
    let mut offset = 0;
    for (before, after) in source
        .split_inclusive('\n')
        .zip(corrected.split_inclusive('\n'))
    {
        let end = offset + before.encode_utf16().count();
        if before != after {
            let prefix = before
                .bytes()
                .zip(after.bytes())
                .take_while(|(a, b)| a == b)
                .count();
            let mut common = prefix;
            while !before.is_char_boundary(common) {
                common -= 1;
            }
            let suffix = before[common..]
                .chars()
                .rev()
                .zip(after[common..].chars().rev())
                .take_while(|(a, b)| a == b)
                .map(|(ch, _)| ch.len_utf8())
                .sum::<usize>();
            changes.push(FormatChange {
                from: offset + before[..common].encode_utf16().count(),
                to: end - before[before.len() - suffix..].encode_utf16().count(),
                insert: after[common..after.len() - suffix].to_owned(),
            });
        }
        offset = end;
    }
    changes
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(source: &str, expected: &str) {
        let actual = normalize_source(source).unwrap_or_else(|| source.to_owned());
        assert_eq!(actual, expected, "{source}");
        assert_eq!(
            normalize_source(&actual),
            None,
            "must be stable after one pass"
        );
        let mut utf16: Vec<_> = source.encode_utf16().collect();
        for change in sync_markdown_lists(source).into_iter().rev() {
            utf16.splice(change.from..change.to, change.insert.encode_utf16());
        }
        assert_eq!(String::from_utf16(&utf16).unwrap(), expected);
    }

    #[test]
    fn first_sibling_sets_the_marker_until_a_physical_blank() {
        check("1. A\n\n  - B\n  + C", "1. A\n\n  - B\n  - C");
        check("1. A\n\t9. B\n\t3. C\n6. D", "1. A\n\t1. B\n\t2. C\n2. D");
        check("  8. A\n  9. B", "  1. A\n  2. B");
        check("1. A\n    9. B\n    8. C", "1. A\n    1. B\n    2. C");
        check(
            "42. A\n- B\n+ C\n9) D\n \t\n8) E\n12. F",
            "1. A\n2. B\n3. C\n4. D\n \t\n1) E\n2) F",
        );
        check("* A\n4. B\n+ C\n\n2. D", "* A\n* B\n* C\n\n1. D");
        check("> 8. A\n> 5. B\n>\n> 4. C", "> 1. A\n> 2. B\n>\n> 1. C");
        check(
            "4. A\n<!-- k color:red -->\n9. B",
            "1. A\n<!-- k color:red -->\n2. B",
        );
        check(
            "😀\r\n\r\n4. 一\r\n3. 二\r\n\r\n4. 三",
            "😀\r\n\r\n1. 一\r\n2. 二\r\n\r\n1. 三",
        );
    }

    #[test]
    fn parents_have_independent_children_and_continuations_do_not_count() {
        check(
            "8. A\n   - a\n   2. b\n6. B\n   9) c\n   - d\n3. C",
            "1. A\n   - a\n   - b\n2. B\n   1) c\n   2) d\n3. C",
        );
        check(
            "1. A\n   8. a\n\n   9. b\n3. B",
            "1. A\n   1. a\n\n   1. b\n1. B",
        );
        check(
            "6. A\n- B\n  9. c\n     + d\n- E",
            "1. A\n2. B\n   1. c\n      + d\n3. E",
        );
        check(
            "100. A\n     - a\n     - b\n34. B",
            "1. A\n   - a\n   - b\n2. B",
        );
    }

    #[test]
    fn an_indented_quote_exposed_by_marker_repair_is_part_of_the_same_edit() {
        check(
            "1. A\n  2. B\n    > 7. quote",
            "1. A\n   1. B\n    > 1. quote",
        );
    }

    #[test]
    fn a_mistyped_parent_number_does_not_flatten_children() {
        check("1. A\n   2. ", "1. A\n   1. ");
        check(
            "1. A\n  1. B\n    - C\n    - D\n2. E",
            "1. A\n   1. B\n      - C\n      - D\n2. E",
        );
        check(
            "1. A\n  1. B\n    9. C\n      7. D",
            "1. A\n   1. B\n      1. C\n         1. D",
        );
        check(
            "11. A\n   - [x] B\n   - [ ] C\n2. D",
            "1. A\n   - [x] B\n   - [ ] C\n2. D",
        );
        check("1. A\n  - B\n  + C\n2. D", "1. A\n   - B\n   - C\n2. D");
        check(
            "1. A\n  - B\n    8. c\n  - D",
            "1. A\n   - B\n     1. c\n   - D",
        );
        let first = (1..=9).map(|i| format!("{i}. Row\n")).collect::<String>();
        check(
            &format!("{first}1. A\n   - [x] child\n1. B"),
            &format!("{first}10. A\n    - [x] child\n11. B"),
        );
    }

    #[test]
    fn checkbox_kind_follows_the_first_item_and_checked_state_is_local() {
        check("1. A\n- B\n- [x] C", "1. A\n2. B\n3. C");
        check(
            "7) [X] A\n- B\n* [x] C\n\n- D\n- [ ] E",
            "1) [X] A\n2) [ ] B\n3) [x] C\n\n- D\n- E",
        );
        check(
            "- [ ] A\n  3. B\n  9) [x] C\n- D",
            "- [ ] A\n  1. B\n  2. C\n- [ ] D",
        );
        check(
            "- A\n- [x](link)\n- [x]suffix",
            "- A\n- [x](link)\n- [x]suffix",
        );
    }

    #[test]
    fn preview_preserves_source_coordinates_and_displays_an_empty_final_checkbox() {
        let source = "9. [x] one\n- two\n\n7) [ ]";
        check(source, "1. [x] one\n2. [ ] two\n\n1) [ ]");
        let html = crate::render_markdown_preview(source).html;
        assert_eq!(html.matches("<ol>").count(), 2, "{html}");
        assert_eq!(
            html.matches("class=\"markdown-task-checkbox\"").count(),
            3,
            "{html}"
        );
        assert!(
            html.contains("data-source-line-start=\"3\" data-source-line-end=\"3\""),
            "{html}"
        );
    }

    #[test]
    fn only_parser_recognized_markers_change() {
        let kept = "text 9. x\n\n    9. indented\n\n~~~\n8. literal\n- foo\n~~~\n\n`9. literal`\n\n<!--\n8. hidden\n-->\n\n---\n\n3.14\n\n\\9. escaped";
        check(kept, kept);
        check(
            "4. A\n   ```\n   5. text\n   ```\n6. B",
            "1. A\n   ```\n   5. text\n   ```\n2. B",
        );
    }
}
