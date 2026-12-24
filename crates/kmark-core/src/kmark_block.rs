//! Physical, zero-based source lines define kMark blocks. Parser-inserted
//! separators and HTML tags never introduce a block. A nested layout occupies
//! one position in its parent's run and owns a separate sequence of runs.
use super::*;

#[path = "kmark_block_render.rs"]
mod render;

#[cfg(test)]
#[path = "kmark_block_tests.rs"]
mod tests;

#[derive(Clone, Copy, Debug)]
pub(super) struct Block {
    /// First attached directive, first actual target and inclusive last line.
    pub start: usize,
    pub first: usize,
    pub last: usize,
    pub parent: Option<usize>,
}

/// Half-open Markdown event interval. The physical start includes any
/// directive chain already read by the emitter at the first event.
pub(super) struct BlockEvents {
    pub events: Range<usize>,
    pub start_line: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Part {
    Content,
    Directive,
    Open,
    Close,
    Separator,
}

#[derive(Debug, Default)]
pub(super) struct BlockIndex {
    blocks: Vec<Block>,
    lines: Vec<(Option<usize>, Part)>,
}

impl BlockIndex {
    pub fn at(&self, line: usize) -> Option<&Block> {
        self.id(line).map(|id| &self.blocks[id])
    }

    fn id(&self, line: usize) -> Option<usize> {
        self.lines.get(line)?.0
    }

    pub fn opens(&self, line: usize) -> bool {
        self.lines
            .get(line)
            .is_some_and(|(_, part)| *part == Part::Open)
    }

    /// The parent's line range overlaps all descendants. Jump over that
    /// range when visiting its siblings, but allow a selection inside it.
    pub fn runs(&self, lines: Range<usize>) -> impl Iterator<Item = Block> + '_ {
        let mut cursor = lines.start;
        std::iter::from_fn(move || {
            while cursor < lines.end {
                if let Some(block) = self.at(cursor) {
                    cursor = block.last + 1;
                    return Some(*block);
                }
                cursor += 1;
            }
            None
        })
    }

    pub fn new(
        source: &str,
        comments: &MarkdownCommentIndex,
        inherited: &KmarkInheritedStyles,
    ) -> Self {
        let mut index = Self::default();
        let mut current = None;
        let mut parent = None;
        let mut scopes = Vec::new();
        let mut presets = inherited.presets.clone();
        let mut pending: Option<(usize, KmarkParamBundle)> = None;
        let mut toc = None;
        let mut in_comment = false;
        // Reference definitions are metadata. Their labels and optional
        // title lines must not consume empty slots between visible blocks.
        let mut references = Vec::new();
        if source.contains("]:") {
            let parser = Parser::new_ext(source, markdown_options());
            references.extend(
                parser
                    .reference_definitions()
                    .iter()
                    .map(|(_, def)| def.span.clone()),
            );
            references.sort_unstable_by_key(|r| r.start);
        }
        for (first, last, span) in logical_markdown_lines(source, comments) {
            index.lines.resize(last + 1, (None, Part::Separator));
            let line = &source[span.start..span.content_end];
            if in_comment {
                in_comment = !line.contains(PAGE_BREAK_TOKEN_CLOSE);
                continue;
            }
            let text = line.trim();
            let offset = span.start + line.len() - line.trim_start().len();
            if !text.is_empty() && protected_range_at(&references, offset).is_some() {
                continue;
            }
            let protected = protected_range_at(&comments.protected, span.start).or_else(|| {
                (!text.is_empty())
                    .then(|| protected_range_at(&comments.protected, offset))
                    .flatten()
            });
            // A multi-line HTML note is protected against syntax scanning
            // but invisible, unlike a fenced example containing a comment.
            if starts_standalone_html_comment_block(line)
                && protected.is_none_or(|r| r.start == offset)
            {
                in_comment = !begins_named_kmark_comment(line);
                continue;
            }
            let literal = protected.is_some();
            let comment = (!literal)
                .then(|| standalone_html_comment_line(line))
                .flatten();
            let directive = comment.and_then(parse_kmark_comment);
            if !matches!(directive, Some(KmarkComment::Params(ref b)) if b.dummy.is_none()) {
                if let Some((start, first, end)) = toc.take() {
                    index.append(&mut current, parent, start, first, end, Part::Content);
                    pending = None;
                }
            }
            if !literal
                && (is_page_break_line(line) || text.trim_matches(['>', ' ', '\t']).is_empty())
            {
                current = None;
                pending = None;
                continue;
            }
            let mut part = Part::Content;
            match directive {
                Some(KmarkComment::Params(bundle)) => {
                    let (start, combined) =
                        pending.get_or_insert_with(|| (first, KmarkParamBundle::default()));
                    combined.merge(&bundle);
                    if combined.dummy.is_none() {
                        toc = (combined.toc.enabled == Some(true)).then_some((*start, first, last));
                        continue;
                    }
                }
                Some(KmarkComment::Define { name, bundle }) => {
                    let mut value = pending.take().map(|p| p.1).unwrap_or_default();
                    value.merge(&bundle);
                    let params = value.layer(&presets).resolved_params();
                    std::sync::Arc::make_mut(&mut presets).insert(name, params);
                    continue;
                }
                Some(KmarkComment::ScopeStart(opening)) => {
                    let preceding = pending.as_ref().map(|p| &p.1);
                    let scope = preceding
                        .unwrap_or(&KmarkParamBundle::default())
                        .scope_params(&opening, &presets);
                    let wrapped = scope.defaults.is_layout()
                        || scope.defaults.block.has_box_directives()
                        || scope.defaults.page.valign.is_some();
                    scopes.push(wrapped);
                    if !wrapped {
                        pending = None;
                        continue;
                    }
                    part = Part::Open;
                }
                Some(KmarkComment::ScopeEnd) => {
                    pending = None;
                    if scopes.pop() == Some(true) {
                        current = parent;
                        parent = current.and_then(|id: usize| index.blocks[id].parent);
                        part = Part::Close;
                    } else {
                        continue;
                    }
                }
                None if comment.is_some() => continue,
                None => {}
            }
            let start = pending.take().map_or(first, |p| p.0);
            index.append(&mut current, parent, start, first, last, part);
            if part == Part::Open {
                parent = current.take();
            }
        }
        if let Some((start, first, end)) = toc {
            index.append(&mut current, parent, start, first, end, Part::Content);
        }
        // An unfinished layout still owns its content while typing.
        while let Some(id) = parent {
            index.blocks[id].last = index.lines.len().saturating_sub(1);
            parent = index.blocks[id].parent;
        }
        index
    }

    fn append(
        &mut self,
        current: &mut Option<usize>,
        parent: Option<usize>,
        start: usize,
        first: usize,
        last: usize,
        part: Part,
    ) {
        let id = *current.get_or_insert_with(|| {
            self.blocks.push(Block {
                start,
                first,
                last,
                parent,
            });
            self.blocks.len() - 1
        });
        self.blocks[id].last = last;
        self.lines[start..first].fill((Some(id), Part::Directive));
        self.lines[first..=last].fill((Some(id), part));
    }
}
