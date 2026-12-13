//! Source delimiters are identified on parser events. Escapes, code, math,
//! URLs and intraword underscores keep CommonMark's original interpretation.
use super::{is_block_start_event, is_html_line_break, HtmlEmitter};
use pulldown_cmark::{Event, Tag, TagEnd};
use std::ops::Range;

/// Both formatting and rendering consume the same pairs. An incomplete
/// underline while typing must never suppress the rest of the paragraph.
#[derive(Default)]
pub(super) struct UnderlinePairs {
    openings: Vec<Range<usize>>,
    image_depth: usize,
    suppressed_html_depth: usize,
}

impl UnderlinePairs {
    /// Formatting and migration skip image labels and suppressed HTML text.
    pub(super) fn text_suppressed(&self) -> bool {
        self.image_depth != 0 || self.suppressed_html_depth != 0
    }

    pub(super) fn observe(
        &mut self,
        event: &Event<'_>,
        range: &Range<usize>,
    ) -> Option<[Range<usize>; 2]> {
        match event {
            Event::Start(Tag::Image { .. }) => self.image_depth += 1,
            Event::End(TagEnd::Image) => self.image_depth = self.image_depth.saturating_sub(1),
            Event::InlineHtml(raw) if self.image_depth == 0 => {
                if self.suppressed_html_depth == 0 {
                    match crate::underline_html_tag(raw) {
                        Some(true) => {
                            self.openings.push(range.clone());
                            return None;
                        }
                        Some(false) => return Some([self.openings.pop()?, range.clone()]),
                        None => {}
                    }
                }
                if !is_html_line_break(raw) {
                    update_suppression(&mut self.suppressed_html_depth, raw);
                }
            }
            _ if !self.openings.is_empty() && is_block_start_event(event) => self.openings.clear(),
            _ => {}
        }
        None
    }
}

/// Unsupported HTML is never copied into the output. Its text remains
/// suppressed consistently in the pairing pass and in the HTML emitter.
pub(super) fn update_suppression(depth: &mut usize, raw: &str) {
    let trimmed = raw.trim();
    if trimmed.starts_with("<!--") {
        return;
    }
    if trimmed.starts_with("</") {
        *depth = depth.saturating_sub(1);
    } else if trimmed.starts_with('<') && trimmed.ends_with('>') && !trimmed.ends_with("/>") {
        *depth += 1;
    }
}

impl HtmlEmitter<'_> {
    /// Start and End share a single parser range, including both delimiters.
    pub(super) fn is_underline(&self, range: &Range<usize>, width: usize) -> bool {
        self.content
            .get(range.start..range.start + width)
            .is_some_and(|token| self.syntax.underline_delimiter(token))
    }

    pub(super) fn set_source_underline(&mut self, open: bool) {
        if open {
            self.source_underline_depth += 1;
        } else {
            self.source_underline_depth = self.source_underline_depth.saturating_sub(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::{
        render_markdown_preview, render_markdown_preview_with_model_resolver_and_syntax,
        render_markdown_preview_with_syntax, render_portable_markdown_preview_with_syntax,
        PreviewRenderCache, PreviewRenderChange,
    };
    use crate::{
        EditorDocument, EditorMutationBatch, EditorTextChange, EditorTransaction, MarkdownSyntax,
    };
    use std::collections::HashMap;

    #[test]
    fn only_parser_recognized_underscores_obey_the_selected_syntax() {
        let source = "_one_ __two__ *three* **four** <u>five</u> 字_中_字 a__b__c";
        for (syntax, expected) in [
            (MarkdownSyntax::default(), "<u>one</u> <strong>two</strong>"),
            (MarkdownSyntax::new(true, true), "<u>one</u> <u>two</u>"),
            (
                MarkdownSyntax::new(false, true),
                "<em>one</em> <strong>two</strong>",
            ),
        ] {
            let preview = render_markdown_preview_with_syntax(source, None, syntax);
            assert!(preview.html.contains(expected), "{}", preview.html);
            assert!(preview
                .html
                .contains("<em>three</em> <strong>four</strong> <u>five</u> 字_中_字 a__b__c"));
            assert_eq!(
                preview,
                render_portable_markdown_preview_with_syntax(source, syntax)
            );
            assert_eq!(
                preview,
                render_markdown_preview_with_model_resolver_and_syntax(
                    source,
                    None,
                    |_, _| None,
                    syntax
                )
            );
        }
    }

    #[test]
    fn link_and_inline_override_preserve_unselected_underlined_text() {
        for source in [
            "_a<!-- k { underline:false -->b<!-- } -->c_",
            "<u>a<!-- k { underline:false -->b<!-- } -->c</u>",
        ] {
            let html = render_markdown_preview(source).html;
            assert!(html.contains("<u>a</u>b<u>c</u>"), "{html}");
        }
        let html =
            render_markdown_preview("<u>before [label](https://example.org) after</u> plain").html;
        assert!(
            html.contains("<u>before </u><a ") && html.contains("</a><u> after</u> plain"),
            "{html}"
        );
        let html =
            render_markdown_preview("<!-- k underline:false -->\n_before_ <u>after</u>").html;
        assert!(
            !html.contains("<u>") && !html.contains("text-decoration:underline"),
            "{html}"
        );
    }

    #[test]
    fn rejected_tags_and_unclosed_pairs_never_leak_to_another_block() {
        let html = render_markdown_preview(
            "one <u>orphan\n\ntwo</u> three\n\n<u onclick='bad()'>unsafe</u> ok <U>valid</U>\n\n| A | B |\n| - | - |\n| <u>left | right</u> |\n| _ok_ | normal |",
        ).html;
        assert!(
            html.contains("one orphan") && html.contains("two three"),
            "{html}"
        );
        assert!(
            !html.contains("onclick") && !html.contains("unsafe"),
            "{html}"
        );
        assert!(html.contains(" ok <u>valid</u>"), "{html}");
        assert!(html.contains("<td>left</td><td>right</td>"), "{html}");
        assert!(html.contains("<td><u>ok</u></td><td>normal</td>"), "{html}");
    }

    #[test]
    fn pair_index_excludes_image_labels_and_unsupported_html_contents() {
        let source = "ok ![alt](a.png) <code>hidden</code> <u>shown</u> end";
        let mut pairs = super::UnderlinePairs::default();
        let mut suppressed = Vec::new();
        for (event, range) in pulldown_cmark::Parser::new(source).into_offset_iter() {
            pairs.observe(&event, &range);
            if let pulldown_cmark::Event::Text(text) = event {
                if pairs.text_suppressed() {
                    suppressed.push(text.to_string());
                }
            }
        }
        assert_eq!(suppressed, ["alt", "hidden"]);
        assert!(!pairs.text_suppressed());
    }

    #[test]
    fn escaped_markers_code_math_and_image_labels_do_not_start_underlines() {
        let source = "\\_plain\\_ `_code_ <u>x</u>` $x_i$ ![_alt_](a.png) end\n\n```text\n_u_ <u>abc</u>\n```";
        let html = render_markdown_preview(source).html;
        assert!(!html.contains("<u>"), "{html}");
        assert!(
            html.contains("_plain_") && html.contains("&lt;u&gt;abc&lt;/u&gt;"),
            "{html}"
        );
        assert!(html.contains("alt=\"alt\""), "{html}");
    }

    #[test]
    fn patches_reuse_the_selected_syntax_and_switches_invalidate_the_entire_cache() {
        let source = "_first_\n<!-- --- -->\n_second_";
        let standard = MarkdownSyntax::new(false, false);
        let mut doc = EditorDocument::from_external_text(source, 1, false);
        let assets = HashMap::new();
        let (mut cache, _) =
            PreviewRenderCache::with_asset_resolver_and_syntax(&doc, None, |_, _| None, standard);
        let offset = source.find("second").unwrap() as u64;
        let batch = EditorMutationBatch {
            client_id: "syntax".into(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: offset,
                    to_utf16: offset + 6,
                    insert: "after".into(),
                }],
            }],
        };
        let impact = doc.single_change_impact(&batch);
        doc.apply_mutation_batch(&batch).unwrap();
        assert!(cache
            .patch_with_cached_assets_and_syntax(
                &doc,
                impact.as_ref(),
                None,
                MarkdownSyntax::default()
            )
            .is_none());
        let PreviewRenderChange::Patch(patch) = cache.update(&doc, impact.as_ref(), None, &assets)
        else {
            panic!("a local edit with unchanged syntax should patch")
        };
        assert!(patch.pages[0].html.contains("<em>after</em>"));
        let PreviewRenderChange::Full { preview, .. } =
            cache.update_with_syntax(&doc, None, None, &assets, MarkdownSyntax::default())
        else {
            panic!("a settings-only change must refresh every section")
        };
        assert_eq!(preview, render_markdown_preview(&doc.canonical_text()));
        assert_eq!(preview.html.matches("<u>").count(), 2);
    }
}
