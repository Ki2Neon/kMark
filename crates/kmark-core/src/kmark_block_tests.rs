use crate::{render_markdown_preview, FormatDocument};

fn layout(body: &str, tracks: &str) -> String {
    format!("<!-- k {{ layout:row ratio:{tracks} -->\n{body}\n<!-- }} -->")
}

fn checked_grid(body: &str, count: usize) -> String {
    let source = layout(body, &vec!["1"; count].join(":"));
    let doc = FormatDocument::new(source.clone());
    assert!(doc.ratio_warnings().is_empty(), "{source}");
    let html = render_markdown_preview(&source).html;
    assert_eq!(
        html.matches("class=\"kmark-ratio-slot\"").count(),
        count,
        "{source}\n{html}"
    );
    html
}

#[test]
fn mixed_markdown_and_media_share_a_slot_without_losing_structure() {
    let body = concat!(
        "# 製品A\n![](a.png)\n説明\n| 項目 | 値 |\n| --- | --- |\n| 重量 | 100g |\n",
        "  \t\n\n",
        "# 製品B\n![](b.png) ![](c.mp4)\n![](part.glb)\n説明B",
    );
    let html = checked_grid(body, 2);
    assert_eq!(html.matches("class=\"kmark-block\"").count(), 2);
    assert_eq!(html.matches("<h1 ").count(), 2);
    assert_eq!(html.matches("<img ").count(), 2);
    for text in [
        "<table",
        "<td>100g</td>",
        "<video",
        "kmark-model-viewer",
        "説明B",
    ] {
        assert!(html.contains(text), "missing {text} in {html}");
    }
}

#[test]
fn one_outer_decoration_and_element_overrides_have_different_lifetimes() {
    let source = concat!(
        "<!-- k width:80mm border_size:1px padding:4mm color:red opacity:0.8 rotate:5 -->\n",
        "# Heading\nBefore\n<!-- k color:blue -->\nLocal\n",
        "<!-- k ratio:2:3 -->\n| A | B |\n| - | - |\n",
        "<!-- k video_loop:true -->\n![](a.mp4) ![](b.mp4)\n",
        "## Last\n\nOutside",
    );
    let html = render_markdown_preview(source).html;
    let (block, outside) = html.split_once("</div>").unwrap();
    for style in [
        "width:80mm",
        "border-width:1px",
        "padding:4mm",
        "opacity:0.8",
        "rotate(5deg)",
        " loop",
    ] {
        assert_eq!(block.matches(style).count(), 1, "{style}: {html}");
    }
    assert_eq!(block.matches("color:red").count(), 4, "{html}");
    assert_eq!(block.matches("color:blue").count(), 1);
    assert!(block.contains("color:blue;\">Local</p>"));
    assert!(block.contains("<col style=\"width:40%\""));
    assert!(outside.contains("Outside"));
    assert!(!outside.contains("style="));
}

#[test]
fn a_rule_consumes_its_own_style_and_respects_the_shared_box() {
    let html = checked_grid(
        "<!-- k width:40mm -->\n***\n\n<!-- k width:80mm -->\n# A\n<!-- k width:20mm -->\n***\nAfter",
        2,
    );
    let widths: Vec<_> = html
        .split("<hr ")
        .skip(1)
        .map(|part| part.split_once("/>").unwrap().0)
        .collect();
    assert_eq!(widths.len(), 2, "{html}");
    assert!(widths[0].contains("width:40mm"), "{html}");
    assert!(widths[1].contains("width:20mm"), "{html}");
    assert_eq!(html.matches("width:80mm").count(), 1, "{html}");
    assert_eq!(html.matches("width:20mm").count(), 1, "{html}");
}

#[test]
fn nested_layout_owns_its_internal_breaks_and_preserves_outer_siblings() {
    let inner = layout("A\n\nB", "1:2");
    for content in [
        format!("# Title\n{inner}\nCaption"),
        format!("{inner}\nCaption"),
    ] {
        let source = layout(
            &format!("<!-- k width:80mm color:red -->\n{content}\n\nZ"),
            "3:4",
        );
        let doc = FormatDocument::new(source.clone());
        assert!(doc.ratio_warnings().is_empty(), "{source}");
        let html = render_markdown_preview(&source).html;
        assert_eq!(
            html.matches("class=\"kmark-ratio-slot\"").count(),
            4,
            "{html}"
        );
        assert_eq!(html.matches("width:80mm").count(), 1);
        assert_eq!(html.matches("class=\"kmark-block\"").count(), 1);
        assert!(html.contains("data-kmark-tracks=\"3:4\""));
        assert!(html.contains("data-kmark-tracks=\"1:2\""));
        assert!(html.contains("color:red;\">Caption</p>"));
    }
    let unfinished = "# Title\n<!-- k { layout:row ratio:1:2 -->\nA\n\nB";
    let closed = format!("{unfinished}\n<!-- }} -->");
    assert_eq!(
        render_markdown_preview(unfinished).html,
        render_markdown_preview(&closed).html
    );
}

#[test]
fn blanks_split_loose_lists_and_quotes_with_continuous_order_and_source_lines() {
    let html = checked_grid("4. first\n5. second\n\n6. third\n7. fourth", 2);
    assert_eq!(html.matches("<ol").count(), 2);
    assert!(html.contains("<ol start=\"4\">"));
    assert!(html.contains("<ol start=\"6\">"), "{html}");
    checked_grid(">\n> A\n>\n> B", 2);
    checked_grid(">\n\nB", 1);
    let quote = checked_grid("> 3. A\n> \n> 4. B", 2);
    assert_eq!(quote.matches("<blockquote").count(), 2);
    assert!(quote.contains("<ol start=\"4\">"), "{quote}");
    for n in [1, 3] {
        assert!(
            quote.contains(&format!(
                "<blockquote data-source-line-start=\"{n}\" data-source-line-end=\"{n}\""
            )),
            "{quote}"
        );
    }
    let nested = checked_grid("1. one\n   - a\n\n   - b\n2. two", 2);
    assert_eq!(nested.matches("<ul").count(), 2);
    assert_eq!(nested.matches("class=\"kmark-li-continuation\"").count(), 1);
    let direct = checked_grid("1. first\n\n<!-- k color:red -->\n2. second", 2);
    assert!(
        direct.contains("<ol start=\"2\" style=\"color:red;\">"),
        "{direct}"
    );
}

#[test]
fn a_blank_splits_lists_without_adding_paragraphs_to_their_items() {
    for body in [
        "- A\n- B\n\n- C\n- D",
        "1. A\n2. B\n \t\n3. C\n4. D",
        "- [x] A\n- [ ] B\n\n- [x] C\n- [ ] D",
        "- A\n  - B\n\n- C\n  - D",
        "- A\n  - B\n\n  - C\n- D",
        "> - A\n> - B\n>\n> - C\n> - D",
        "- A\n  ~~~\n  code\n  ~~~\n  end\n- B\n\n- C",
    ] {
        let html = checked_grid(body, 2);
        assert!(!html.contains("<p "), "{body}\n{html}");
    }
    let html =
        render_markdown_preview("<!-- k { font_size:1.5em -->\n- A\n- B\n\n- C\n- D\n<!-- } -->")
            .html;
    assert_eq!(html.matches("font-size:").count(), 2, "{html}");
}

#[test]
fn task_continuations_keep_the_gutter_without_repeating_the_checkbox() {
    let html = checked_grid("- [x] Parent\n  - A\n\n  - B\n\n  Detail\n- [ ] Next", 3);
    assert_eq!(html.matches("kmark-task-continuation").count(), 2, "{html}");
    assert_eq!(html.matches("markdown-task-checkbox").count(), 2, "{html}");
    assert_eq!(html.matches("data-checked=\"true\"").count(), 1, "{html}");
    assert!(html.contains(">Detail</li>"), "{html}");
}

#[test]
fn split_lists_keep_quoted_and_explicitly_styled_paragraphs() {
    let html = checked_grid(
        "- First\n  > Quote\n- **Strong**\n  <!-- k color:red -->\n  Detail\n\n- Last",
        2,
    );
    assert!(html.contains(">Quote</p></blockquote>"), "{html}");
    assert!(html.contains("<strong>Strong</strong>"), "{html}");
    assert!(html.contains("style=\"color:red;\">Detail</p>"), "{html}");
    assert_eq!(html.matches("color:red").count(), 1, "{html}");
    assert!(html.contains(">Last</li>"), "{html}");
}

#[test]
fn literal_empty_lines_and_hidden_notes_are_not_slots() {
    let body = concat!(
        "<!-- an ordinary note\n\nwith a second line -->\n\n",
        "<!-- k\nwidth:90mm\n\ncolor:green\n-->\n",
        "# H\n~~~txt\none\n\n<!-- --- -->\ntwo\n~~~\nTail\n\nLast",
    );
    for body in [body.into(), body.replace('\n', "\r\n")] {
        let html = checked_grid(&body, 2);
        assert_eq!(html.matches("width:90mm").count(), 1);
        assert!(html.contains("one\n\n"), "{html}");
        assert!(html.contains("&lt;!-- --- --&gt;"));
        assert!(!html.contains("ordinary note"));
    }
    checked_grid("> ~~~\n> example\n>\n> ~~~\n> After\n\nLast", 2);
    let indented = checked_grid("    one\n\n    two\n\nLast", 2);
    assert!(indented.contains("one\n\ntwo"), "{indented}");
}

#[test]
fn media_do_not_repeat_an_ancestor_box_or_give_their_border_to_a_caption() {
    for source in [
        "<!-- k width:50px border_size:2px -->\n- ![](a)\n- ![](b)",
        "<!-- k width:50px border_size:2px -->\n> ![](a)\n> ![](b)",
        "# Head\n<!-- k width:50px border_size:2px -->\n![](a)\ncaption",
        "<!-- k { width:50px border_size:2px -->\n- ![](a)\n- ![](b)\n<!-- } -->",
    ] {
        let html = render_markdown_preview(source).html;
        assert_eq!(html.matches("width:50px").count(), 1, "{html}");
        assert_eq!(html.matches("border-width:2px").count(), 1, "{html}");
    }
}

#[test]
fn an_override_between_items_styles_only_the_next_item_and_preserves_one_list() {
    let source = "# Title\n1. one\n<!-- k color:red -->\n2. two\n3. three";
    let html = checked_grid(source, 1);
    assert_eq!(html.matches("<ol").count(), 1);
    let items: Vec<_> = html.split("<li ").skip(1).collect();
    assert_eq!(items.len(), 3);
    assert!(!items[0].contains("color:red"));
    assert!(items[1].contains("color:red"), "{html}");
    assert!(!items[2].contains("color:red"));
    let doc = FormatDocument::new(source.to_owned());
    for (marker, expected) in [("one", None), ("two", Some("red")), ("three", None)] {
        let anchor = source.find(marker).unwrap();
        let state = doc
            .inspect(
                &[crate::FormatRange {
                    anchor,
                    head: anchor,
                }],
                0,
            )
            .unwrap();
        assert_eq!(state.params["color"].value.as_deref(), expected, "{marker}");
    }
}

#[test]
fn outdated_media_ratios_warn_without_rewriting_or_losing_content() {
    for body in ["![](a.png) ![](b.png)", "![](a.png)\n![](b.png)"] {
        let source = layout(body, "1:1");
        let doc = FormatDocument::new(source.clone());
        let warnings = doc.ratio_warnings();
        assert_eq!(warnings.len(), 1);
        assert_eq!((warnings[0].expected, warnings[0].actual), (1, 2));
        assert!(doc.ratio_sources().is_empty());
        let html = render_markdown_preview(&source).html;
        assert!(!html.contains("data-kmark-ratio="));
        assert_eq!(html.matches("<img ").count(), 2);
        assert_eq!(html.matches("class=\"kmark-block\"").count(), 1);
    }
}

#[test]
fn explicit_page_break_always_ends_a_source_block_and_its_formatting() {
    let source = "<!-- k color:red padding:3mm -->\n# First\nText\n<!-- --- -->\n# Second\nAfter";
    let pages = render_markdown_preview(source).page_htmls;
    assert_eq!(pages.len(), 2);
    assert_eq!(pages[0].matches("color:red").count(), 2);
    assert_eq!(pages[0].matches("padding:3mm").count(), 1);
    assert!(!pages[1].contains("color:red"));
    assert!(!pages[1].contains("padding:3mm"));
    assert!(pages[1].contains("data-source-line-start=\"4\""));
}

#[test]
fn a_grouped_toc_is_flushed_inside_its_own_block() {
    let html = checked_grid("<!-- k toc:true -->\n<!-- k color:red -->\n# Next", 1);
    assert_eq!(html.matches("<nav ").count(), 1);
    assert!(html.contains("class=\"kmark-block\"><nav "), "{html}");
    assert!(html.contains("color:red;"), "{html}");
    let html = checked_grid("<!-- k toc:true -->\n\n# H\nText", 2);
    assert!(html.find("<nav ").unwrap() < html.find("class=\"kmark-block\"").unwrap());
}

#[test]
fn definition_lists_and_footnotes_split_without_duplicating_targets() {
    let definitions = checked_grid("Term\n: first\n\nOther\n: second", 2);
    assert_eq!(definitions.matches("<dl ").count(), 2);
    let continued = checked_grid("Term\n: first\n\n    continued", 2);
    assert_eq!(continued.matches("<dd ").count(), 2);
    let notes = checked_grid("note[^1]\n\n[^1]: start\n\n    continued", 3);
    for part in [
        "id=\"fn-1\"",
        "class=\"footnote-backreference\"",
        "class=\"footnote-definition-label\"",
        "continued",
    ] {
        assert_eq!(notes.matches(part).count(), 1, "{notes}");
    }
    let links = checked_grid("First\n\n[abc]: https://example.org\n\n[link][abc]", 2);
    assert!(links.contains("href=\"https://example.org"));
}
