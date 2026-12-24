//! Map the source index to balanced Markdown event ranges before emitting
//! HTML. The original events still own Markdown semantics and source links.
use super::*;

struct Container {
    tag: Tag<'static>,
    end: usize,
    items: u64,
    continuation: Continuation,
}

// CommonMark emits a quote even for a standalone ">" line. A separator
// carries no content and must not leave an empty item in the layout.
fn push_event(events: &mut Vec<OwnedEvent>, event: OwnedEvent) {
    if matches!(event.event, Event::End(TagEnd::BlockQuote(_)))
        && events
            .last()
            .is_some_and(|last| matches!(last.event, Event::Start(Tag::BlockQuote(_))))
    {
        events.pop();
    } else {
        events.push(event);
    }
}

fn splittable(tag: &Tag<'_>) -> bool {
    matches!(
        tag,
        Tag::BlockQuote(_)
            | Tag::List(_)
            | Tag::Item
            | Tag::DefinitionList
            | Tag::DefinitionListDefinition
            | Tag::FootnoteDefinition(_)
    )
}

impl BlockIndex {
    fn event_id(&self, emitter: &HtmlEmitter<'_>, event: &OwnedEvent) -> Option<usize> {
        let line = event.source_line_range.map_or_else(
            || emitter.resolve_range_start_line(event.range.clone()),
            |(start, _)| start,
        );
        self.id(line.checked_sub(emitter.line_offset)?)
    }

    /// Split a CommonMark loose list or quote without reparsing fragments.
    /// Reopen all ancestors of the next item, preserving ordered list offsets
    /// and continuing an existing item without repeating its marker.
    pub(in super::super) fn split_containers(
        &self,
        emitter: &HtmlEmitter<'_>,
        events: Vec<OwnedEvent>,
    ) -> Vec<OwnedEvent> {
        if !events
            .iter()
            .any(|e| matches!(&e.event, Event::Start(tag) if splittable(tag)))
        {
            return events;
        }
        let mut result: Vec<OwnedEvent> = Vec::with_capacity(events.len());
        let mut stack = Vec::<Container>::new();
        let mut depth = 0;
        let mut current = None;
        let mut reopen = false;
        let mut tight_item_paragraph = false;
        let clip = |id: Option<usize>, range: &mut Range<usize>| {
            if let Some(id) = id {
                let last = emitter.line_offset + self.blocks[id].last;
                let end = emitter
                    .source_line_by_clean_line
                    .partition_point(|line| *line <= last);
                if let Some(&offset) = emitter.line_starts.get(end) {
                    range.end = range.end.min(offset.max(range.start));
                }
            }
        };
        for mut event in events {
            if depth == stack.len() && !matches!(event.event, Event::End(_)) {
                let id = self.event_id(emitter, &event);
                if !stack.is_empty() && !reopen && current != id && id.is_some() {
                    for c in stack.iter().rev() {
                        let end = event.range.start;
                        push_event(
                            &mut result,
                            OwnedEvent {
                                event: Event::End(c.tag.to_end()),
                                range: end..end,
                                source_line_range: None,
                                continuation: Continuation::Block,
                            },
                        );
                    }
                    reopen = true;
                }
                // Directives preceding the new portion belong outside it.
                if reopen && !matches!(event.event, Event::Html(_)) {
                    let start = event.range.start;
                    for (i, c) in stack.iter().enumerate() {
                        let mut tag = c.tag.clone();
                        if let Tag::List(Some(number)) = &mut tag {
                            let continuing = i + 1 < depth;
                            *number += c.items.saturating_sub(u64::from(continuing));
                        }
                        let mut range = start..c.end;
                        clip(id, &mut range);
                        result.push(OwnedEvent {
                            source_line_range: None,
                            continuation: c.continuation,
                            event: Event::Start(tag),
                            range,
                        });
                    }
                    reopen = false;
                }
                if id.is_some() {
                    current = id;
                }
            }
            match &event.event {
                Event::TaskListMarker(_) => {
                    if let Some(item) = stack.last_mut().filter(|c| matches!(c.tag, Tag::Item)) {
                        item.continuation = Continuation::TaskItem;
                    }
                }
                // One blank makes CommonMark wrap the text of every item in
                // a paragraph. The split above already accounts for that gap.
                // Keep counting the original depth, but emit ordinary item
                // text as in a tight list. An explicit directive still needs
                // its own paragraph to receive the local style.
                Event::Start(Tag::Paragraph)
                    if depth == stack.len()
                        && stack.last().is_some_and(|c| matches!(c.tag, Tag::Item))
                        && !result
                            .last()
                            .is_some_and(|e| matches!(e.event, Event::Html(_))) =>
                {
                    tight_item_paragraph = true;
                    depth += 1;
                    continue;
                }
                Event::End(TagEnd::Paragraph) if tight_item_paragraph => {
                    tight_item_paragraph = false;
                    depth -= 1;
                    continue;
                }
                Event::Start(tag) => {
                    if depth == stack.len() && splittable(tag) {
                        if matches!(tag, Tag::Item) {
                            if let Some(c) = stack.last_mut() {
                                c.items += 1;
                            }
                        }
                        stack.push(Container {
                            tag: tag.clone(),
                            end: event.range.end,
                            items: 0,
                            continuation: Continuation::Block,
                        });
                        clip(current, &mut event.range);
                    }
                    depth += 1;
                }
                Event::End(_) => {
                    if depth == stack.len() {
                        stack.pop();
                        if reopen {
                            depth -= 1;
                            reopen = !stack.is_empty();
                            continue;
                        }
                    }
                    depth -= 1;
                }
                _ => {}
            }
            push_event(&mut result, event);
        }
        result
    }

    /// One native element already has a root. Add a common root only when
    /// there are siblings or a paragraph contains multiple visual targets.
    pub(in super::super) fn event_groups(
        &self,
        emitter: &HtmlEmitter<'_>,
        events: &[OwnedEvent],
    ) -> Vec<BlockEvents> {
        #[derive(Default)]
        struct Group {
            range: Range<usize>,
            compound: bool,
        }
        let mut groups: Vec<Group> = (0..self.blocks.len()).map(|_| Group::default()).collect();
        let mut depth = 0;
        let mut current = None;
        let mut media = 0;
        let mut in_image = 0;
        let mut text = false;
        for (i, event) in events.iter().enumerate() {
            if depth == 0 {
                let mut part = Part::Content;
                if let Some((line, _)) = event.source_line_range {
                    match self.lines.get(line.saturating_sub(emitter.line_offset)) {
                        Some((_, p @ (Part::Open | Part::Close | Part::Content))) => part = *p,
                        _ => continue,
                    }
                }
                current = self.event_id(emitter, event);
                if let Some(id) = current {
                    let group = &mut groups[id];
                    if group.range.is_empty() {
                        group.range.start = i;
                    } else if part != Part::Close {
                        group.compound = true;
                    }
                    // Until a matching close arrives, let end-of-document
                    // unwinding close both wrappers in their actual order.
                    group.range.end = if part == Part::Open {
                        events.len() + 1
                    } else {
                        i + 1
                    };
                }
                media = 0;
                text = false;
            }
            match &event.event {
                Event::Start(tag) => {
                    depth += 1;
                    if matches!(tag, Tag::Image { .. }) {
                        media += 1;
                        in_image += 1;
                    }
                }
                Event::End(end) => {
                    depth -= 1;
                    if *end == TagEnd::Image {
                        in_image -= 1;
                    }
                    if depth == 0 {
                        if let Some(id) = current {
                            let group = &mut groups[id];
                            group.range.end = i + 1;
                            group.compound |=
                                *end == TagEnd::Paragraph && (media > 1 || media > 0 && text);
                        }
                    }
                }
                Event::Text(t) if in_image == 0 && !t.trim().is_empty() => text = true,
                Event::Code(_) | Event::InlineMath(_) | Event::FootnoteReference(_) => text = true,
                Event::InlineHtml(html) if event.source_line_range.is_some() => {
                    if let Some(KmarkComment::Params(b)) = parse_kmark_comment(html) {
                        match b.dummy {
                            Some(Dummy::Text(_)) => text = true,
                            Some(_) => media += 1,
                            None => {}
                        }
                    }
                }
                _ => {}
            }
        }
        groups
            .into_iter()
            .zip(&self.blocks)
            .filter(|(g, _)| g.compound)
            .map(|(g, block)| BlockEvents {
                events: g.range,
                start_line: block.start + emitter.line_offset,
            })
            .collect()
    }
}

impl HtmlEmitter<'_> {
    pub(in super::super) fn start_source_block(&mut self, offset: usize, start_line: usize) {
        // Flush only a TOC owned by an earlier block. A pending TOC in
        // this block can still receive fields from adjacent directives.
        if self
            .pending_kmark_params
            .as_ref()
            .is_some_and(|p| p.start_line < start_line)
        {
            self.flush_pending_kmark_toc();
            self.pending_kmark_params = None;
        }
        self.discard_pending_kmark_params_if_gap_is_incompatible(offset);
        let mut defaults = KmarkParams::default();
        if let Some(pending) = &mut self.pending_kmark_params {
            // Resolve presets once, then leave only target-specific fields for
            // the first Markdown element (e.g. table ratio or video controls).
            let mut params = pending.bundle.layer(&self.kmark_presets).resolved_params();
            defaults.block = std::mem::take(&mut params.block);
            defaults.text = std::mem::take(&mut params.text);
            defaults.layout.align = params.layout.align.take();
            defaults.layout.valign = params.layout.valign.take();
            defaults.page.valign = params.page.valign.take();
            pending.bundle.preset_use = None;
            pending.bundle.params = params;
        }
        let mut root = self.resolve_active_scope_block_params();
        root.merge(&defaults);
        if !root.layout.in_ratio_grid {
            root.block.placement = SlotPlacement::default();
        }
        // Children inherit text and content alignment. Keep the box and
        // placement on this root only, including defaults from a parent grid.
        defaults.block = KmarkBoxParams::default();
        defaults.page.valign = None;
        root.text = KmarkTextParams::default();
        let decoration = KmarkRootDecoration {
            style: root.to_single_block_root_style(),
            page_valign: root.page.valign,
            paper_text: None,
        };
        self.push_raw(&format!(
            "<div class=\"kmark-block{}\"{}>",
            decoration.class_suffix(),
            decoration.data_and_style_attributes(),
        ));
        self.kmark_scope_stack.push(KmarkScopeContext {
            origin: ScopeOrigin::SourceBlock,
            defaults,
            container_depth: self.container_depth,
            renders_wrapper: true,
            ratio_grid: None,
        });
    }
}
