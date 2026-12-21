//! Presenter-only notes. Match source comments against the physical sheets
//! measured by the editor; no note or placeholder is inserted in the renderer.

use super::{
    collect_line_starts, is_page_break_line, is_page_break_token, parse_kmark_comment_body,
    scan_markdown_comments, PAGE_BREAK_TOKEN_CLOSE, PAGE_BREAK_TOKEN_OPEN,
};

#[derive(Clone, Copy)]
struct Block {
    start: usize,
    end: usize,
    page: usize,
}

/// Each sheet lists its innermost source blocks as one-based inclusive line
/// ranges. A block continued onto another sheet repeats the same source range.
/// The returned lists follow sheet order, and note order within each sheet
/// follows the original document, even if the layout is multi-column.
pub fn presenter_comments(content: &str, pages: &[Vec<(usize, usize)>]) -> Vec<Vec<String>> {
    let mut result = vec![Vec::new(); pages.len()];
    if pages.is_empty() || !content.contains(PAGE_BREAK_TOKEN_OPEN) {
        return result;
    }
    let starts = collect_line_starts(content);
    let mut breaks = Vec::new();
    let mut notes = Vec::new();
    scan_markdown_comments(content, |range| {
        let token = &content[range.clone()];
        if parse_kmark_comment_body(token).is_some() {
            return;
        }
        let line = starts.partition_point(|&start| start <= range.start);
        if is_page_break_token(token) {
            let end = starts.get(line).copied().unwrap_or(content.len());
            if is_page_break_line(&content[starts[line - 1]..end]) {
                breaks.push(line);
            }
            return;
        }
        let text =
            token[PAGE_BREAK_TOKEN_OPEN.len()..token.len() - PAGE_BREAK_TOKEN_CLOSE.len()].trim();
        if !text.is_empty() {
            notes.push((line, text));
        }
    });
    if notes.is_empty() {
        return result;
    }

    let mut blocks = Vec::new();
    for (page, ranges) in pages.iter().enumerate() {
        for &(start, end) in ranges {
            if start > 0 && start <= end {
                blocks.push(Block { start, end, page });
            }
        }
    }
    blocks.sort_unstable_by_key(|b| (b.start, b.page, b.end));
    for (line, text) in notes {
        let page = note_page(line, &breaks, &blocks, pages.len());
        result[page].push(text.replace("\r\n", "\n"));
    }
    result
}

fn note_page(line: usize, breaks: &[usize], blocks: &[Block], count: usize) -> usize {
    let section = breaks.partition_point(|&end| end < line);
    let from = breaks[..section].last().copied().unwrap_or(0);
    let to = breaks.get(section).copied().unwrap_or(usize::MAX);
    let pivot = blocks.partition_point(|b| b.start <= line);
    let previous = blocks[..pivot].last();
    let next = blocks.get(pivot);
    let local = previous.filter(|b| b.start > from);
    if let Some(block) = local.filter(|b| line <= b.end) {
        // Inline or inside a paragraph joined across a comment-only line.
        // Continuations retain the original block attributes. Pick just the first.
        let first = blocks[..pivot].partition_point(|b| b.start < block.start);
        return blocks[first].page;
    }
    if let Some(block) = next.filter(|b| b.start < to) {
        return block.page;
    }
    if let Some(block) = local {
        // End of the section: follow the last continuation, not the start.
        return block.page;
    }

    // No source block in this section. Consume any existing unanchored
    // sheets between its neighbours, but never synthesize a blank slide.
    let first = previous.map_or(0, |b| b.page + 1);
    let limit = next.map_or(count, |b| b.page);
    if first < limit {
        let first_section =
            previous.map_or(0, |b| breaks.partition_point(|&end| end < b.start) + 1);
        return (first + section.saturating_sub(first_section)).min(limit - 1);
    }
    limit.min(count - 1)
}

#[cfg(test)]
mod tests {
    use super::presenter_comments;

    #[test]
    fn trims_outer_space_and_keeps_plain_text_in_source_order() {
        let content = "<!-- first -->\r\n# 見出し <!-- いち --> <!-- 二 -->\r\n<!--\r\n  複数行\r\n\r\n  **本文** <b>HTML</b>\r\n-->\r\n次";
        let notes = presenter_comments(content, &[vec![(2, 2)], vec![(8, 8)]]);
        assert_eq!(notes[0], ["first", "いち", "二"]);
        assert_eq!(notes[1], ["複数行\n\n  **本文** <b>HTML</b>"]);
    }

    #[test]
    fn hides_directives_literals_escapes_and_unfinished_comments() {
        let content = concat!(
            "<!-- kmark color:red -->\n<!-- k\nfont_size:12pt\n-->\n<!-- } -->\n",
            "<!-- kmark { -->word<!-- k } -->\n<!-- -->\n",
            "\\<!-- escaped -->\n",
            "literal \x60<!-- inline code -->\x60 and $x<!-- inline math -->$\n\n",
            "~~~html\n<!-- fenced -->\n~~~\n\n",
            "    <!-- indented -->\n\n",
            "$$\n<!-- display math -->\n$$\n",
            "<!-- key point -->\n<!-- kmarking is text -->\n<!-- unfinished",
        );
        let notes = presenter_comments(content, &[vec![]]);
        assert_eq!(notes[0], ["key point", "kmarking is text"]);
    }

    #[test]
    fn selects_first_fragment_for_inline_notes_and_last_for_trailing_notes() {
        let content = concat!(
            "<!-- introduction -->\n",
            "Long\nparagraph <!-- inline -->\nlast line\n",
            "<!-- for next -->\n",
            "Other\nparagraph\n",
            "<!-- before break -->\n<!-- --- -->\n",
            "<!-- after break -->\nFinal\n<!-- end -->",
        );
        let pages = [
            vec![(2, 4)],
            vec![(2, 4)],
            vec![(6, 7)],
            vec![(6, 7)],
            vec![(11, 11)],
            vec![(11, 11)],
        ];
        let notes = presenter_comments(content, &pages);
        assert_eq!(notes[0], ["introduction", "inline"]);
        assert!(notes[1].is_empty());
        assert_eq!(notes[2], ["for next"]);
        assert_eq!(notes[3], ["before break"]);
        assert_eq!(notes[4], ["after break"]);
        assert_eq!(notes[5], ["end"]);
    }

    #[test]
    fn comments_follow_the_next_block_across_automatic_breaks_only() {
        let content = "A\n<!-- B -->\nB\n<!-- C -->\n<!-- --- -->\nD";
        let pages = [vec![(1, 1)], vec![(3, 3)], vec![(6, 6)]];
        let notes = presenter_comments(content, &pages);
        assert!(notes[0].is_empty());
        assert_eq!(notes[1], ["B", "C"]);
        assert!(notes[2].is_empty());
    }

    #[test]
    fn assigns_empty_sections_without_creating_sheets() {
        let content =
            "A\n<!-- --- -->\n<!-- blank -->\n<!-- --- -->\nB\n<!-- --- -->\n<!-- tail -->";
        let notes = presenter_comments(content, &[vec![(1, 1)], vec![], vec![(5, 5)]]);
        assert!(notes[0].is_empty());
        assert_eq!(notes[1], ["blank"]);
        assert_eq!(notes[2], ["tail"]);
        let notes = presenter_comments(content, &[vec![(1, 1)], vec![(5, 5)]]);
        assert_eq!(notes[1], ["blank", "tail"]);
        assert!(presenter_comments(content, &[]).is_empty());
        let notes = presenter_comments("<!-- a -->\n<!-- --- -->\n<!-- b -->", &[vec![], vec![]]);
        assert_eq!(notes[0], ["a"]);
        assert_eq!(notes[1], ["b"]);
    }
}
