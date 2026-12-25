//! Markdown source commands reuse the formatting engine's UTF-16 selection
//! mapping and commit all edits as a single undo step.
use super::*;
use MarkdownCommand::*;

fn list_prefix(line: &str) -> Option<(MarkdownCommand, usize)> {
    let marker = line.split_ascii_whitespace().next()?;
    if marker.len() == line.len() {
        return None;
    }
    let rest = line[marker.len()..].trim_start_matches([' ', '\t']);
    let kind = if matches!(marker, "-" | "+" | "*") {
        Bullet
    } else {
        let digits = marker.strip_suffix(['.', ')'])?;
        if !(1..=9).contains(&digits.len()) || !digits.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        Ordered
    };
    if let Some(after) = ["[ ]", "[x]", "[X]"]
        .iter()
        .find_map(|token| rest.strip_prefix(token))
    {
        if after.is_empty() || after.starts_with([' ', '\t']) {
            return Some((
                Task,
                line.len() - after.trim_start_matches([' ', '\t']).len(),
            ));
        }
    }
    Some((kind, line.len() - rest.len()))
}

fn prefix(line: &str, command: MarkdownCommand) -> Option<(MarkdownCommand, usize)> {
    match command {
        Heading(_) => {
            let rest = line.trim_start_matches('#');
            let n = line.len() - rest.len();
            ((1..=6).contains(&n) && (rest.is_empty() || rest.starts_with([' ', '\t']))).then(
                || {
                    (
                        Heading(n as u8),
                        line.len() - rest.trim_start_matches([' ', '\t']).len(),
                    )
                },
            )
        }
        Quote => line
            .strip_prefix('>')
            .map(|rest| (Quote, 1 + usize::from(rest.starts_with(' ')))),
        _ => list_prefix(line),
    }
}

fn backticks(text: &str, minimum: usize) -> String {
    let longest = text.split(|c| c != '`').map(str::len).max().unwrap_or(0);
    "`".repeat(minimum.max(longest + 1))
}

impl FormatDocument {
    fn line_prefixes(
        &self,
        selected: &[Range<usize>],
        command: MarkdownCommand,
    ) -> Result<Vec<Patch>, &'static str> {
        let mut lines = BTreeSet::new();
        for r in selected {
            // A selection ending at column zero excludes that final line.
            let first = self.line(r.start);
            let last = self.line(r.end.saturating_sub(1).max(r.start));
            for n in first..=last {
                let l = &self.lines[n];
                let text = &self.text[l.start..l.end];
                if first != last && text.trim().is_empty() {
                    continue;
                }
                let start = l.end - text.trim_start_matches([' ', '\t']).len();
                if l.marker.is_some()
                    || l.page_break
                    || matches!(l.target, "code" | "mermaid" | "plantuml")
                    || protected_range_at(&self.protected, start)
                        .is_some_and(|span| span.start < l.start)
                {
                    return Err(PROTECTED);
                }
                lines.insert((n, start));
            }
        }
        let entries: Vec<_> = lines
            .into_iter()
            .map(|(n, start)| {
                let old = prefix(&self.text[start..self.lines[n].end], command);
                (n, start, old)
            })
            .collect();
        let remove = entries
            .iter()
            .all(|(_, _, old)| old.is_some_and(|(kind, _)| kind == command));
        let mut patches = Vec::new();
        let mut number = 0;
        let mut previous = None;
        for (n, start, old) in entries {
            if previous != Some(n) {
                number = 0;
            }
            number += 1;
            previous = Some(n + 1);
            if !remove && old.is_some_and(|(kind, _)| kind == command) && command != Ordered {
                continue; // Keep checked tasks and existing bullet styles.
            }
            let end = start + old.map_or(0, |(_, len)| len);
            let original = &self.text[start..end];
            // Tasks on ordered items keep their number and delimiter.
            let insert =
                if command == Task && original.as_bytes().first().is_some_and(u8::is_ascii_digit) {
                    if remove {
                        original
                            .split_once('[')
                            .map_or(original, |(marker, _)| marker)
                            .to_owned()
                    } else {
                        format!("{original}[ ] ")
                    }
                } else if remove {
                    String::new()
                } else {
                    match command {
                        Heading(level @ 1..=6) => "#".repeat(level as usize) + " ",
                        Bullet => "- ".into(),
                        Ordered => format!("{number}. "),
                        Task => "- [ ] ".into(),
                        Quote => "> ".into(),
                        _ => return Err("未登録の項目"),
                    }
                };
            if original != insert {
                patches.push(Patch::replace(start..end, insert));
            }
        }
        Ok(patches)
    }

    pub(super) fn edit_markdown(
        &self,
        ranges: &[FormatRange],
        selected: &[Range<usize>],
        command: MarkdownCommand,
    ) -> Result<FormatEdit, &'static str> {
        if matches!(command, Heading(_) | Bullet | Ordered | Task | Quote) {
            return self.finish(ranges, self.line_prefixes(selected, command)?);
        }
        let mut patches = Vec::new();
        for r in selected {
            let text = &self.text[r.clone()];
            let before = &self.text[..r.start];
            let after = &self.text[r.end..];
            let literal = protected_range_at(&self.protected, r.start);
            // Only unwrap a complete inline span. Backticks inside a fenced
            // block are literal source characters and must never be removed.
            if let Some(span) = literal.filter(|span| command == InlineCode && span.end >= r.end) {
                let opening = &self.text[span.start..r.start];
                let closing = &self.text[r.end..span.end];
                let ticks = opening.strip_suffix(' ').unwrap_or(opening);
                if !ticks.is_empty()
                    && ticks == closing.strip_prefix(' ').unwrap_or(closing)
                    && ticks.bytes().all(|byte| byte == b'`')
                    && !matches!(
                        self.lines[self.line(r.start)].target,
                        "code" | "mermaid" | "plantuml"
                    )
                {
                    patches.push(Patch::replace(span.start..r.start, String::new()));
                    patches.push(Patch::replace(r.end..span.end, String::new()));
                    continue;
                }
            }
            if literal.is_some()
                || self.is_protected(r.end)
                || self
                    .markers
                    .iter()
                    .any(|m| m.span.contains(&r.start) || m.span.contains(&r.end))
            {
                return Err(PROTECTED);
            }
            match command {
                InlineCode => {
                    let ticks = backticks(text, 1);
                    let pad = if text.starts_with('`')
                        || text.ends_with('`')
                        || text.starts_with(' ') && text.ends_with(' ') && !text.trim().is_empty()
                    {
                        " "
                    } else {
                        ""
                    };
                    patches.push(Patch::before(r.start, format!("{ticks}{pad}")));
                    patches.push(Patch::after(r.end, format!("{pad}{ticks}")));
                }
                Link => {
                    patches.push(Patch::before(r.start, "[".into()));
                    patches.push(Patch::after(r.end, "]()".into()));
                }
                Fence => {
                    let ticks = backticks(text, 3);
                    let leading = if before.is_empty() || before.ends_with('\n') {
                        ""
                    } else {
                        self.eol
                    };
                    let trailing = if after.is_empty() || after.starts_with(['\n', '\r']) {
                        ""
                    } else {
                        self.eol
                    };
                    let newline = if text.ends_with('\n') { "" } else { self.eol };
                    let mut opening =
                        Patch::before(r.start, format!("{leading}{ticks}{}", self.eol));
                    opening.left -= self.eol.len(); // Type the language first.
                    patches.push(opening);
                    patches.push(Patch::after(r.end, format!("{newline}{ticks}{trailing}")));
                }
                Rule => {
                    // Keep a blank line above the rule to avoid a Setext heading.
                    let gap = self.eol.repeat(2);
                    let leading = if r.end == 0 || self.text[..r.end].ends_with(&gap) {
                        ""
                    } else if self.text[..r.end].ends_with('\n') {
                        self.eol
                    } else {
                        &gap
                    };
                    patches.push(Patch::before(r.end, format!("{leading}---{gap}")));
                }
                _ => unreachable!(),
            }
        }
        let mut result = self.finish(ranges, patches)?;
        for (range, source) in result.ranges.iter_mut().zip(selected) {
            let caret = match command {
                Fence => range.anchor.min(range.head),
                Rule => range.anchor.max(range.head),
                Link if !source.is_empty() => range.anchor.max(range.head) + 2,
                _ => continue,
            };
            *range = FormatRange {
                anchor: caret,
                head: caret,
            };
        }
        Ok(result)
    }
}
