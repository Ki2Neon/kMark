//! Offline document samples. The source stores a request, never the expansion.
//! The renderer emits a fixed asset identifier. Only platform adapters resolve it.
use unicode_segmentation::UnicodeSegmentation;

pub(crate) const MAX_DUMMY_TEXT: u32 = 100_000;

/// Give CommonMark a nonempty inline object before it resolves lists,
/// emphasis and table cells. Its recorded byte range (never a text search)
/// identifies the object, so literal U+FFFC in the author's text is safe.
pub(crate) const INLINE_OBJECT: &str = "\u{fffc}";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub(crate) enum Language {
    #[default]
    Japanese,
    English,
    Korean,
    Vietnamese,
    SimplifiedChinese,
    TraditionalChinese,
}

impl Language {
    pub(crate) fn parse(code: &str) -> Option<Self> {
        match code {
            "ja" => Some(Self::Japanese),
            "en" => Some(Self::English),
            "vi" => Some(Self::Vietnamese),
            "ko" => Some(Self::Korean),
            "zh-Hans" => Some(Self::SimplifiedChinese),
            "zh-Hant" => Some(Self::TraditionalChinese),
            _ => None,
        }
    }

    fn sample(self) -> &'static str {
        match self {
            Self::Japanese => include_str!("../assets/dummy/ja.txt"),
            Self::English => include_str!("../assets/dummy/en.txt"),
            Self::Vietnamese => include_str!("../assets/dummy/vi.txt"),
            Self::Korean => include_str!("../assets/dummy/ko.txt"),
            Self::SimplifiedChinese => include_str!("../assets/dummy/zh-Hans.txt"),
            Self::TraditionalChinese => include_str!("../assets/dummy/zh-Hant.txt"),
        }
    }

    /// Count user-perceived characters so that old Hangul syllables stay intact.
    pub(crate) fn excerpt(self, count: u32) -> String {
        self.sample()
            .graphemes(true)
            .cycle()
            .take(count as usize)
            .collect()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Dummy {
    Text(u32),
    Image,
    Movie,
    Model,
}

impl Dummy {
    pub(crate) fn from_field(key: &str, value: &str) -> Option<Self> {
        match key {
            "dummy_text" => value
                .parse()
                .ok()
                .filter(|n| (1..=MAX_DUMMY_TEXT).contains(n))
                .map(Self::Text),
            "dummy_image" if value == "true" => Some(Self::Image),
            "dummy_movie" if value == "true" => Some(Self::Movie),
            "dummy_3d" if value == "true" => Some(Self::Model),
            _ => None,
        }
    }

    pub(crate) fn target(self) -> &'static str {
        match self {
            Self::Text(_) => "text",
            Self::Image => "image",
            Self::Movie => "video",
            Self::Model => "model",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{render_markdown_preview, render_markdown_preview_with_syntax, MarkdownSyntax};

    #[test]
    fn dummy_text_renders_at_the_directive_without_consuming_the_next_block() {
        let source = "<!-- k dummy_text:8 color:red -->\n<!-- k dummy_text:8(lang:ko) -->\nEnd";
        for (lang, code) in [
            (Language::English, "en"),
            (Language::SimplifiedChinese, "zh"),
        ] {
            let preview = render_markdown_preview_with_syntax(
                source,
                None,
                MarkdownSyntax::default().with_dummy_language(code),
            );
            assert!(preview.html.contains(&lang.excerpt(8)), "{}", preview.html);
            assert!(preview.html.contains(&Language::Korean.excerpt(8)));
            assert!(preview.html.contains("color:red"));
            assert!(preview.html.ends_with("End</p></div>"), "{}", preview.html);
        }
        assert!(render_markdown_preview("<!-- k dummy_text:8 -->")
            .html
            .contains(&Language::Japanese.excerpt(8)));
        assert!(
            render_markdown_preview("<!-- k dummy_text:8(lang:zh-Hant) -->")
                .html
                .contains(&Language::TraditionalChinese.excerpt(8))
        );
        for invalid in ["0", "-1", "100001", "1.3", "18446744073709551615"] {
            assert!(
                render_markdown_preview(&format!("<!-- k dummy_text:{invalid} -->"))
                    .html
                    .is_empty()
            );
        }
        assert!(
            !render_markdown_preview("~~~md\n<!-- k dummy_image:true -->\n~~~")
                .html
                .contains("<img")
        );
    }

    #[test]
    fn dummy_inline_text_obeys_markdown_structure_and_toc_language() {
        let source = concat!(
            "<!-- k toc:true -->\n\n# Title <!-- k dummy_text:5 -->\n\n",
            "- **<!-- k dummy_text:5 -->**\n- <!-- k dummy_text:2(lang:ja) -->\n\n",
            "> <!-- k dummy_text:5 color:red --> tail\n\n",
            "|A|B|\n|---|---|\n|<!-- k dummy_text:5 -->|a&amp;<!-- k dummy_text:5 -->b|\n\n",
            "before\u{fffc}<!-- k dummy_text:5 --><!-- k dummy_text:5 -->after",
        );
        let html = render_markdown_preview_with_syntax(
            source,
            None,
            MarkdownSyntax::default().with_dummy_language("en"),
        )
        .html;
        assert!(html.matches("Title Alice").count() >= 2, "{html}");
        for expected in [
            "<strong>Alice</strong>",
            "吾輩</li>",
            "color:red",
            ">Alice</span> tail",
            ">Alice</td>",
            "a&amp;Aliceb",
            "before\u{fffc}AliceAliceafter",
        ] {
            assert!(html.contains(expected), "{expected} missing in {html}");
        }
    }

    #[test]
    fn dummy_inline_media_keep_parent_structure_and_local_settings() {
        let source = concat!(
            "- <!-- k dummy_image:true width:20mm --> tail\n\n",
            "|A|B|\n|---|---|\n|<!-- k dummy_movie:true video_loop:true -->|<!-- k dummy_3d:true 3d_view:iso -->|",
        );
        let html = render_markdown_preview(source).html;
        for expected in [
            "<li",
            "<img",
            "width:20mm",
            " tail</li>",
            "<video",
            " loop",
            "data-kmark-model-view=\"iso\"",
            "kmark-dummy:gears.glb",
        ] {
            assert!(html.contains(expected), "{expected} missing in {html}");
        }
        assert!(!html.contains("<p"), "{html}");
        assert!(!html.contains(INLINE_OBJECT), "{html}");
    }

    #[test]
    fn dummy_inline_media_keep_direct_and_inherited_visual_settings() {
        let source = concat!(
            "<!-- k { layout:row ratio:1 -->\n",
            "<!-- k dummy_image:true width:30px --> <!-- k dummy_movie:true width:40px -->\n",
            "<!-- } -->\n\n",
            "1. First\n<!-- k width:120px -->\n2. <!-- k dummy_movie:true -->\n3. Last",
        );
        let html = render_markdown_preview(source).html;
        assert!(crate::FormatDocument::new(source.to_owned())
            .ratio_warnings()
            .is_empty());
        assert_eq!(
            html.matches("class=\"kmark-ratio-slot\"").count(),
            1,
            "{html}"
        );
        for style in ["width:30px", "width:40px", "width:120px"] {
            assert!(html.contains(style), "{style} missing in {html}");
        }
        assert!(!html.contains("<p>First"), "{html}");
    }

    #[test]
    fn dummy_inline_directives_are_literal_inside_code_and_math() {
        let html = render_markdown_preview(
            "a `<!-- k dummy_text:5(lang:en) -->` b\n\n$<!-- k dummy_movie:true -->$\n\n~~~md\n- <!-- k dummy_image:true -->\n~~~"
        ).html;
        assert!(
            !html.contains("Alice")
                && !html.contains("kmark-dummy:")
                && !html.contains(INLINE_OBJECT),
            "{html}"
        );
    }

    #[test]
    fn dummy_media_have_real_layout_slots_and_no_filesystem_references() {
        let source = "<!-- k { layout:row ratio:1:1:1 -->\n<!-- k dummy_image:true width:40mm -->\n\n<!-- k dummy_movie:true video_loop:true -->\n\n<!-- k dummy_3d:true 3d_view:iso -->\n<!-- } -->";
        let preview = render_markdown_preview_with_syntax(
            source,
            Some("C:/docs/test.md"),
            MarkdownSyntax::default(),
        );
        assert_eq!(
            preview.html.matches("class=\"kmark-ratio-slot\"").count(),
            3,
            "{}",
            preview.html
        );
        for value in [
            "kmark-dummy:coast.svg",
            "width:40mm",
            "kmark-dummy:sea.webm",
            " loop",
            "kmark-dummy:gears.glb",
            "data-kmark-model-view=\"iso\"",
        ] {
            assert!(
                preview.html.contains(value),
                "{value} missing in {}",
                preview.html
            );
        }
        assert!(!preview.html.contains("file:"));
        assert!(crate::FormatDocument::new(source.to_owned())
            .ratio_warnings()
            .is_empty());
    }

    #[test]
    fn bundled_text_lengths_and_grapheme_boundaries() {
        for (lang, count) in [
            (Language::Japanese, 3605),
            (Language::SimplifiedChinese, 4685),
            (Language::TraditionalChinese, 4685),
            (Language::Korean, 4718),
            (Language::Vietnamese, 585),
            (Language::English, 4010),
        ] {
            let sample = lang.sample();
            assert_eq!(sample.graphemes(true).count(), count, "{lang:?}");
            let excerpt = lang.excerpt(count as u32 + 32);
            assert_eq!(excerpt.strip_prefix(sample).unwrap(), lang.excerpt(32));
            assert_eq!(excerpt.graphemes(true).count(), count + 32);
        }
    }
}
