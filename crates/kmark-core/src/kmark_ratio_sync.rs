//! Preserve column and layout weights across source edits. Each editor maps
//! the UTF-16 anchors through its change set. The core resolves which slots
//! survived and which ratio value, if any, can be rewritten safely.
use super::*;
use crate::kmark_ratio::Ratio;
use std::hash::{DefaultHasher, Hash, Hasher};

#[derive(Debug)]
pub struct RatioSource {
    pub anchor: usize,
    pub table: bool,
    pub closed: bool,
    pub value: String,
    /// Start offset and content identity. A replaced slot loses its offset,
    /// but its content may be found at a different position after a move.
    pub slots: Vec<(Option<usize>, u64)>,
}

impl RatioSource {
    fn reordered(&self, next: &Self) -> Option<String> {
        let tracks: Vec<_> = self.value.split([':', ',']).map(str::trim).collect();
        if tracks.len() != self.slots.len() || self.slots == next.slots {
            return None;
        }
        let mut available = BTreeSet::new();
        let mut by_identity = BTreeMap::<u64, BTreeSet<usize>>::new();
        let mut by_position = BTreeMap::new();
        for (i, &(at, identity)) in self.slots.iter().enumerate() {
            available.insert(i);
            by_identity.entry(identity).or_default().insert(i);
            if let Some(at) = at {
                by_position.insert(at, i);
            }
        }
        let mut order = vec![None; next.slots.len()];
        // Reserve intact anchors before matching moved content. This also
        // distinguishes inserting a duplicate header from moving the original.
        for (index, &(at, identity)) in next.slots.iter().enumerate() {
            if let Some(&i) = at.and_then(|pos| by_position.get(&pos)) {
                if self.slots[i].1 == identity && available.remove(&i) {
                    by_identity.get_mut(&identity)?.remove(&i);
                    order[index] = Some(i);
                }
            }
        }
        for (index, &(_, identity)) in next.slots.iter().enumerate() {
            if order[index].is_none() {
                if let Some(i) = by_identity.get_mut(&identity).and_then(BTreeSet::pop_first) {
                    available.remove(&i);
                    order[index] = Some(i);
                }
            }
        }
        // Ordinary text changes are not a permutation. For ambiguous bulk
        // replacements retain the unmatched tracks from left to right.
        if self.slots.len() == next.slots.len() && !available.is_empty() {
            return None;
        }
        let reordered = order
            .into_iter()
            .map(|old| {
                old.or_else(|| available.pop_first())
                    .map_or("1", |i| tracks[i])
            })
            .collect::<Vec<_>>();
        (reordered != tracks).then(|| reordered.join(":"))
    }
}

impl FormatDocument {
    /// During "![](" the Markdown parser temporarily groups all the images
    /// into one paragraph. Do not discard the other weights at that point.
    fn partial_image(&self, span: &Range<usize>) -> bool {
        let first = self
            .images
            .partition_point(|image| image.start < span.start);
        let mut at = span.start;
        for image in self.images[first..]
            .iter()
            .take_while(|image| image.end <= span.end)
        {
            let gap = self.text[at..image.start].trim();
            if !gap.is_empty() {
                return gap == "!" || gap.starts_with("![");
            }
            at = image.end;
        }
        let tail = self.text[at..span.end].trim();
        at > span.start && (tail == "!" || tail.starts_with("!["))
    }

    fn ratio_source(&self, layer: &Layer) -> Option<(RatioSource, usize)> {
        let (value, origin) = layer.styles.get("ratio")?;
        let owner = &self.markers[layer.marker];
        let table = owner.kind == Kind::Single;
        if owner.inline
            || !matches!(*origin, "direct" | "scope")
            || (!table
                && (owner.kind != Kind::Open
                    || layer.styles.get("wrap").is_some_and(|v| v.0 == "true")))
        {
            return None;
        }
        // Avoid changing an invalid, shadowed or duplicate declaration.
        let first = self.chain(owner.line).start;
        let mut tokens = self.markers[..=layer.marker]
            .iter()
            .enumerate()
            .rev()
            .take_while(|(_, m)| m.line >= first)
            .flat_map(|(index, m)| {
                m.tokens
                    .iter()
                    .filter(|t| t.key == "ratio")
                    .map(move |t| (index, t))
            });
        let (index, token) = tokens.next()?;
        if tokens.next().is_some() || &token.value != value {
            return None;
        }
        let mut slots = vec![];
        let mut push = |at, text: &str| {
            let mut id = DefaultHasher::new();
            text.trim().hash(&mut id);
            slots.push((Some(self.utf16(at)), id.finish()));
        };
        if table {
            let line = self.target_line(owner.line);
            if let Some(&count) = self.table_columns.get(&line) {
                let header = &self.lines[line];
                let text = &self.text[header.start..header.end];
                let cells = crate::table_format::table_cell_slices(text);
                if cells.len() == count {
                    for cell in cells {
                        let offset = cell.as_ptr() as usize - text.as_ptr() as usize;
                        push(header.start + offset, cell);
                    }
                }
            }
        } else {
            let end = owner
                .pair
                .map_or(self.lines.len(), |close| self.markers[close].line);
            let mut partial = false;
            self.visit_slots(owner.last_line + 1, end, |span| {
                partial |= self.partial_image(&span);
                push(span.start, &self.text[span]);
            });
            if partial {
                slots.clear();
            }
        }
        Some((
            RatioSource {
                anchor: self.utf16(token.span.start),
                table,
                closed: owner.pair.is_some(),
                value: value.clone(),
                slots,
            },
            index,
        ))
    }

    /// Only direct ratios matching the previous valid structure may start tracking.
    pub fn ratio_sources(&self) -> Vec<RatioSource> {
        self.layers
            .iter()
            .filter_map(|layer| {
                let (source, _) = self.ratio_source(layer)?;
                (Ratio::parse(&source.value)?.len() == source.slots.len()).then_some(source)
            })
            .collect()
    }

    /// Return non-overlapping changes in the post-input document and the anchors
    /// to keep tracking while a table separator or layout is temporarily incomplete.
    pub fn sync_ratios(&self, sources: Vec<RatioSource>) -> (Vec<FormatChange>, Vec<usize>) {
        let mut prior: BTreeMap<_, _> = sources.into_iter().map(|s| (s.anchor, s)).collect();
        let mut changes = vec![];
        let mut pending = vec![];
        for layer in &self.layers {
            let Some((next, index)) = self.ratio_source(layer) else {
                continue;
            };
            let Some(previous) = prior.remove(&next.anchor) else {
                continue;
            };
            if previous.value != next.value || previous.table != next.table {
                continue;
            }
            if next.slots.is_empty() || (previous.closed && !next.closed) {
                pending.push(next.anchor);
                continue;
            }
            let Some(value) = previous.reordered(&next) else {
                continue;
            };
            let m = &self.markers[index];
            if let Some(insert) = self.rewritten(
                m,
                &BTreeSet::from(["ratio".into()]),
                &format!("ratio:{value}"),
            ) {
                changes.push(FormatChange {
                    from: self.utf16(m.span.start),
                    to: self.utf16(m.span.end),
                    insert,
                });
            }
        }
        (changes, pending)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Simulate replacing the body of the directive in one editor change.
    fn replace_body(before: &str, after: &str) -> String {
        let mut sources = FormatDocument::new(before.into()).ratio_sources();
        for source in &mut sources {
            for (at, _) in &mut source.slots {
                *at = None;
            }
        }
        let doc = FormatDocument::new(after.into());
        let (changes, pending) = doc.sync_ratios(sources);
        assert!(pending.is_empty());
        let mut result = after.to_string();
        for change in changes.iter().rev() {
            let range = doc.byte(change.from).unwrap()..doc.byte(change.to).unwrap();
            result.replace_range(range, &change.insert);
        }
        result
    }

    #[test]
    fn moves_images_and_preserves_units_groups_and_notes() {
        let source =
            "📄\n<!-- k { layout:row ratio:20mm:2:3 /* 注 */ -->\n![](a) ![](b) ![](c)\n<!-- } -->";
        let moved = source.replace("![](a) ![](b) ![](c)", "![](b) ![](c) ![](a)");
        assert_eq!(
            replace_body(source, &moved),
            moved.replace("20mm:2:3", "2:3:20mm")
        );
        let added = source.replace("![](b)", "![](d) ![](b)");
        assert_eq!(
            replace_body(source, &added),
            added.replace("20mm:2:3", "20mm:1:2:3")
        );
    }

    #[test]
    fn layout_ratio_stays_above_the_opener_when_a_child_is_added() {
        let source = "<!-- k padding:4px ratio:3:2 -->\n<!-- k { layout:row padding:1px -->\nA\n\nB\n<!-- } -->";
        let after = source.replace("A\n\nB", "A\n\nX\n\nB");
        assert_eq!(replace_body(source, &after), after.replace("3:2", "3:1:2"));
    }

    #[test]
    fn only_resizes_the_innermost_changed_group() {
        let source = "<!-- k { ratio:7:8 -->\nA\n\n<!-- k { layout:col ratio:4:5 -->\nB\n\nC\n<!-- } -->\n<!-- } -->";
        let after = source.replace("B\n\nC", "B\n\n新規\n\nC");
        assert_eq!(replace_body(source, &after), after.replace("4:5", "4:1:5"));
        let replaced = source.replace("B\n\nC", "D\n\nE\n\nF");
        assert_eq!(
            replace_body(source, &replaced),
            replaced.replace("4:5", "4:5:1")
        );
    }

    #[test]
    fn table_headers_can_move_or_disappear_without_losing_other_fields() {
        let source = "<!-- k width:80% ratio:2,3,40pt -->\n| A | B | C |\n| - | - | - |";
        let moved = source.replace("A | B | C", "C | A | B");
        assert_eq!(
            replace_body(source, &moved),
            moved.replace("2,3,40pt", "40pt:2:3")
        );
        let removed = source.replace("B | ", "").replace("- | - | -", "- | -");
        assert_eq!(
            replace_body(source, &removed),
            removed.replace("2,3,40pt", "2:40pt")
        );
        let renamed = source.replace("C |", "A |");
        assert_eq!(replace_body(source, &renamed), renamed);
    }

    #[test]
    fn manual_ratios_and_shared_or_invalid_inputs_never_get_repaired() {
        let before = "<!-- k { ratio:5:3 -->\nA\n\nB\n<!-- } -->";
        let after = before.replace("5:3", "7:4").replace("B", "B\n\nC");
        assert_eq!(replace_body(before, &after), after);
        for fields in [
            "ratio:1:2:3",
            "ratio:2:0",
            "ratio:5:3 wrap:true",
            "use:foo",
            "ratio:1:2 ratio:2:1",
        ] {
            let doc = FormatDocument::new(format!("<!-- k define:foo ratio:1:2 -->\n\n<!-- k {{ layout:row {fields} -->\nA\n\nB\n<!-- }} -->"));
            assert!(doc.ratio_sources().is_empty(), "{fields}");
        }
    }
}
