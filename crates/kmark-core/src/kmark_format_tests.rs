use super::*;

#[test]
fn index_excludes_code_and_maps_utf16() {
    let doc = FormatDocument::new(
        "前😀 **太字**\n\n`<!-- k color:red -->`\n\n<!-- k color:blue -->\n後".to_owned(),
    );
    assert_eq!(doc.markers.len(), 1);
    assert_eq!(doc.byte(3).unwrap(), "前😀".len());
    assert!(doc.byte(2).is_err());
    assert_eq!(doc.utf16(doc.byte(4).unwrap()), 4);
    assert_eq!(doc.markdown.len(), 1);
}

fn selected(s: &str, fragment: &str) -> FormatRange {
    let i = s.find(fragment).unwrap();
    FormatRange {
        anchor: s[..i].encode_utf16().count(),
        head: s[..i + fragment.len()].encode_utf16().count(),
    }
}

#[test]
fn details_only_offer_styles_defined_before_every_selection() {
    let s = "before\n\n<!-- k define:accent color:red -->\nbody";
    let doc = FormatDocument::new(s.into());
    let ranges = [selected(s, "before"), selected(s, "body")];
    let state = doc.inspect(&ranges, 1).unwrap();
    assert!(state.presets.is_empty());
    assert!(state.details().unavailable.contains(&"use"));
}

#[test]
fn details_partition_by_target_in_schema_order() {
    let inspect = |s: &str, fragment: &str| {
        FormatDocument::new(s.into())
            .inspect(&[selected(s, fragment)], 0)
            .unwrap()
            .details()
    };
    let text = inspect("body", "body");
    assert!(!text.available_groups.contains("table"));
    assert!(text.available.contains(&"ratio"));
    assert!(!text.table_ratio);
    assert!(text.unavailable.contains(&"use"));
    assert!(inspect("<!-- k define:demo color:red -->\nbody", "body")
        .available
        .contains(&"use"));
    let table = inspect("| A | B |\n| - | - |", "A");
    assert!(table.available_groups.contains("table"));
    assert!(table.table_ratio);
    let image = inspect("![pic](a.png)", "![pic](a.png)");
    assert!(image.available_groups.contains("image"));
    assert!(image.available.contains(&"margin"));
    assert!(image.available.contains(&"padding"));
    let video = inspect("![clip](a.mp4)", "![clip](a.mp4)");
    for target in [&image, &video] {
        for key in ["align", "valign", "margin_left", "padding_bottom"] {
            assert!(target.available.contains(&key), "{key}");
        }
        assert!(!target.available.contains(&"object_position"));
    }
    let mixed = inspect("body\n\n![pic](a.png)", "body\n\n![pic](a.png)");
    assert!(!mixed.available_groups.contains("image"));
    assert!(mixed.available.contains(&"width"));
    let protected = inspect("`code`", "od");
    assert!(protected.available_groups.is_empty());
    for details in [text, table, image, mixed, protected] {
        assert_eq!(
            details.available.len() + details.unavailable.len(),
            KMARK_PARAM_SPECS.len()
        );
        for partition in [details.available, details.unavailable] {
            let schema_order: Vec<_> = KMARK_PARAM_SPECS
                .iter()
                .map(|spec| spec.name)
                .filter(|key| partition.contains(key))
                .collect();
            assert_eq!(partition, schema_order);
        }
    }
}

fn apply(s: &str, edit: &FormatEdit) -> String {
    let doc = FormatDocument::new(s.to_owned());
    let mut result = s.to_owned();
    for c in edit.changes.iter().rev() {
        result.replace_range(
            doc.byte(c.from).unwrap()..doc.byte(c.to).unwrap(),
            &c.insert,
        );
    }
    result
}

#[test]
fn edits_from_mixed_content_share_the_head_but_keep_local_directives() {
    let source = "<!-- k width:80mm color:red -->\n# 見出し\n本文A\n<!-- k color:blue -->\n本文B\n![](x.png)\n## 次\n\n最後";
    let doc = FormatDocument::new(source.into());
    for word in ["見出し", "本文A", "本文B", "x.png", "次"] {
        let selection = selected(source, word);
        let caret = FormatRange {
            anchor: selection.anchor,
            head: selection.anchor,
        };
        let state = doc.inspect(&[caret], 0).unwrap();
        assert_eq!(
            state.params["width"].value.as_deref(),
            Some("80mm"),
            "{word}"
        );
        assert!(state.params["color"].applicable);
        if word != "x.png" {
            let color = if word == "本文B" { "blue" } else { "red" };
            assert_eq!(state.params["color"].value.as_deref(), Some(color));
        }
        let (text, _) = edit(
            source,
            caret,
            FormatAction::Set,
            FormatScope::Block,
            &[("width", "45mm")],
            &[],
        );
        assert_eq!(text, source.replace("80mm", "45mm"), "{word}");
    }
    let (local, _) = edit(
        source,
        selected(source, "color:blue"),
        FormatAction::Set,
        FormatScope::Block,
        &[("color", "green")],
        &[],
    );
    assert_eq!(local, source.replace("blue", "green"));
    let (both, _) = edit(
        source,
        selected(
            source,
            "見出し\n本文A\n<!-- k color:blue -->\n本文B\n![](x.png)\n## 次\n\n最後",
        ),
        FormatAction::Set,
        FormatScope::Block,
        &[("padding", "2mm")],
        &[],
    );
    assert_eq!(both.matches("padding:2mm").count(), 2, "{both}");
    assert!(both.contains("color:blue -->\n本文B"));
    let (clear, _) = edit(
        source,
        selected(source, "本文B"),
        FormatAction::Clear,
        FormatScope::Block,
        &[],
        &["width"],
    );
    assert_eq!(clear, source.replace("width:80mm ", ""));
}

#[test]
fn layout_selection_expands_to_an_entire_adjacent_block_including_nested_layout() {
    let content = "<!-- k color:red -->\r\n# A\r\n<!-- k { layout:row ratio:2:3 -->\r\n左\r\n\r\n右\r\n<!-- } -->\r\n説明";
    let source = format!("前\r\n\r\n{content}\r\n\r\n後");
    let doc = FormatDocument::new(source.clone());
    let output = doc
        .insert_block(
            &[selected(&source, "説明")],
            BlockInsert::Layout {
                rows: 1,
                columns: 2,
                vertical: false,
                label: "項目".into(),
            },
            Values::new(),
        )
        .unwrap();
    let edited = apply(&source, &output);
    assert_eq!(edited, format!("前\r\n\r\n<!-- kmark {{ layout:row ratio:1:1 -->\r\n{content}\r\n\r\n項目2\r\n<!-- kmark }} -->\r\n\r\n後"));
    assert!(FormatDocument::new(edited).ratio_warnings().is_empty());
    let (text, _) = edit(
        &source,
        selected(&source, "説明"),
        FormatAction::Set,
        FormatScope::Block,
        &[("color", "green")],
        &[],
    );
    assert_eq!(text, source.replace("red", "green"));
    let (inner, _) = edit(
        &source,
        selected(&source, "左"),
        FormatAction::Set,
        FormatScope::Block,
        &[("width", "25mm")],
        &[],
    );
    assert_eq!(
        inner,
        source.replace("左", "<!-- kmark width:25mm -->\r\n左")
    );
}

#[test]
fn table_and_media_controls_stay_local_in_a_decorated_block() {
    let source = "<!-- k width:80mm -->\n# 見出し\n![](video.mp4)\n| A | B |\n| - | - |\n| 1 | 2 |";
    for (at, key, value, line) in [
        ("A", "ratio", "2:3", "| A | B |"),
        ("video.mp4", "video_loop", "true", "![](video.mp4)"),
    ] {
        let (text, _) = edit(
            source,
            selected(source, at),
            FormatAction::Set,
            FormatScope::Block,
            &[(key, value)],
            &[],
        );
        assert_eq!(
            text,
            source.replace(line, &format!("<!-- kmark {key}:{value} -->\n{line}"))
        );
        let html = crate::render_markdown_preview(&text).html;
        assert_eq!(html.matches("width:80mm").count(), 1, "{html}");
        assert_eq!(html.matches("class=\"kmark-block\"").count(), 1, "{html}");
        assert!(
            html.contains(if key == "ratio" {
                "<colgroup>"
            } else {
                " loop"
            }),
            "{html}"
        );

        let (text, _) = edit(
            source,
            selected(source, at),
            FormatAction::Set,
            FormatScope::Block,
            &[("width", "44mm"), (key, value)],
            &[],
        );
        assert_eq!(
            text,
            source
                .replace("80mm", "44mm")
                .replace(line, &format!("<!-- kmark {key}:{value} -->\n{line}"))
        );
    }
}

#[test]
fn inserting_a_table_after_a_caret_does_not_split_the_current_source_block() {
    let source = "# A\nB\n![](x.png)\n\nLast";
    let doc = FormatDocument::new(source.into());
    let result = doc
        .insert_block(
            &[FormatRange { anchor: 2, head: 2 }],
            BlockInsert::Table {
                rows: 2,
                columns: 2,
                label: "Col".into(),
            },
            Values::new(),
        )
        .unwrap();
    let text = apply(source, &result);
    assert!(text.starts_with("# A\nB\n![](x.png)\n\n|"), "{text}");
    assert!(text.ends_with("\n\nLast"));
}

#[test]
fn layout_insertion_and_preview_share_source_blocks() {
    for (source, count) in [
        ("![絵😀](<a (1).png>) ![B](b.png)", 1),
        ("![](a.png)\ncaption\n\nParagraph", 2),
        ("![](a.png) ![](b.png)\ncaption\n\nC", 2),
        ("<!-- k width:5mm -->\n![](a.png) ![](b.png)", 1),
        ("[![](a.png)](x) [![](b.png)](y)", 1),
        ("<!-- k width:5mm -->\n<!-- k dummy_image:true -->\n\nB", 2),
        ("<!-- k dummy_image:true --> <!-- k dummy_movie:true -->", 1),
        ("![A](a.png) <!-- k dummy_3d:true -->", 1),
        (
            "# A\n![](a.png)\nCaption\n|a|b|\n|-|-|\n\n# B\n![](b.png)",
            2,
        ),
    ] {
        let expected = if count == 1 {
            format!("{source}\n\n項目2")
        } else {
            source.to_owned()
        };
        let doc = FormatDocument::new(source.into());
        let ranges = [selected(source, source)];
        assert_eq!(
            doc.inspect(&ranges, 0).unwrap().ratio_layout.count,
            count,
            "{source}"
        );
        let result = doc
            .insert_block(
                &ranges,
                BlockInsert::Layout {
                    rows: 1,
                    columns: 2,
                    vertical: false,
                    label: "項目".into(),
                },
                Values::new(),
            )
            .unwrap();
        let text = apply(source, &result);
        assert_eq!(
            text,
            format!("<!-- kmark {{ layout:row ratio:1:1 -->\n{expected}\n<!-- kmark }} -->")
        );
        assert!(
            FormatDocument::new(text.clone())
                .ratio_warnings()
                .is_empty(),
            "{text}"
        );
        let preview = crate::render_markdown_preview(&text);
        assert_eq!(
            preview.html.matches("class=\"kmark-ratio-slot\"").count(),
            2,
            "{text}"
        );
    }
}

fn edit(
    s: &str,
    r: FormatRange,
    action: FormatAction,
    scope: FormatScope,
    values: &[(&str, &str)],
    keys: &[&str],
) -> (String, FormatRange) {
    let doc = FormatDocument::new(s.to_owned());
    let output = doc
        .edit(
            &[r],
            0,
            action,
            scope,
            values
                .iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
            keys.iter().map(|v| v.to_string()).collect(),
        )
        .unwrap();
    (apply(s, &output), output.ranges[0])
}

fn decorate(s: &str, range: FormatRange, command: MarkdownCommand) -> (String, FormatRange) {
    edit(
        s,
        range,
        FormatAction::Markdown(command),
        FormatScope::Auto,
        &[],
        &[],
    )
}

#[test]
fn toolbar_lines_switch_prefixes_without_losing_content_or_direction() {
    use MarkdownCommand::*;
    let text = "はじめ\r\n  - [x] A😀\r\n  - B\r\n後";
    let mut reverse = selected(text, "  - [x] A😀\r\n  - B\r\n");
    std::mem::swap(&mut reverse.anchor, &mut reverse.head);
    let (list, range) = decorate(text, reverse, Ordered);
    assert_eq!(list, "はじめ\r\n  1. A😀\r\n  2. B\r\n後");
    assert!(range.head < range.anchor);
    let (plain, _) = decorate(&list, range, Ordered);
    assert_eq!(plain, "はじめ\r\n  A😀\r\n  B\r\n後");
    assert_eq!(
        decorate(text, reverse, Task).0,
        "はじめ\r\n  - [x] A😀\r\n  - [ ] B\r\n後"
    );
    for (command, expected) in [
        (Heading(6), "###### A"),
        (Quote, "> A"),
        (Task, "- [ ] A"),
        (Bullet, "- A"),
    ] {
        let (marked, selection) = decorate("A", selected("A", "A"), command);
        assert_eq!(marked, expected);
        assert_eq!(decorate(&marked, selection, command).0, "A");
    }
    let ordered = "1) A\n2) B";
    let (tasks, range) = decorate(ordered, selected(ordered, ordered), Task);
    assert_eq!(tasks, "1) [ ] A\n2) [ ] B");
    assert_eq!(decorate(&tasks, range, Task).0, ordered);
    assert_eq!(decorate("## A", selected("## A", "A"), Heading(1)).0, "# A");
}

#[test]
fn toolbar_wraps_text_and_places_carets_in_editable_fields() {
    use MarkdownCommand::*;
    let (code, selection) = decorate("A`B", selected("A`B", "A`B"), InlineCode);
    assert_eq!(code, "``A`B``");
    assert_eq!(decorate(&code, selection, InlineCode).0, "A`B");
    let (padded, selection) = decorate("`A", selected("`A", "`A"), InlineCode);
    assert_eq!(padded, "`` `A ``");
    assert_eq!(decorate(&padded, selection, InlineCode).0, "`A");
    let caret = |n| FormatRange { anchor: n, head: n };
    for (command, expected, pos) in [
        (Link, "[]()", 1),
        (InlineCode, "``", 1),
        (Fence, "```\n\n```", 3),
        (Rule, "---\n\n", 5),
    ] {
        assert_eq!(
            decorate("", caret(0), command),
            (expected.into(), caret(pos))
        );
    }
    assert_eq!(
        decorate("😀", selected("😀", "😀"), Link),
        ("[😀]()".into(), caret(5))
    );
    assert_eq!(decorate("before", caret(6), Rule).0, "before\n\n---\n\n");
    let s = "前abc後";
    assert_eq!(
        decorate(s, selected(s, "abc"), Fence),
        ("前\n```\nabc\n```\n後".into(), caret(5))
    );
}

#[test]
fn toolbar_deduplicates_lines_and_does_not_modify_code_blocks() {
    use MarkdownCommand::*;
    let s = "A B\n\n~~~js\nlet x = `literal`;\n~~~";
    let doc = FormatDocument::new(s.into());
    let run = |ranges: &[FormatRange], command| {
        doc.edit(
            ranges,
            0,
            FormatAction::Markdown(command),
            FormatScope::Auto,
            Values::new(),
            vec![],
        )
    };
    let edit = run(&[selected(s, "A"), selected(s, "B")], Bullet).unwrap();
    assert_eq!(apply(s, &edit), format!("- {s}"));
    assert_eq!(edit.ranges.len(), 2);
    assert!(run(&[selected(s, "literal")], InlineCode).is_err());
    for command in [Link, InlineCode, Bullet, Quote, Heading(2), Rule, Fence] {
        assert!(run(&[selected(s, "x")], command).is_err(), "{command:?}");
    }
}

fn syntax_toggle(
    s: &str,
    part: &str,
    syntax: crate::MarkdownSyntax,
    key: &str,
) -> (String, FormatRange) {
    let doc = FormatDocument::new_with_syntax(s.into(), syntax);
    let output = doc
        .edit(
            &[selected(s, part)],
            0,
            FormatAction::Toggle,
            FormatScope::Auto,
            Values::new(),
            vec![key.into()],
        )
        .unwrap();
    (apply(s, &output), output.ranges[0])
}

#[test]
fn underline_inspection_follows_the_parsed_delimiter_and_active_syntax() {
    let source = "_single_ __double__ *italic* **bold** <U>html</U> snake_case_here \\_escaped\\_";
    for syntax in [
        crate::MarkdownSyntax::default(),
        crate::MarkdownSyntax::new(true, true),
        crate::MarkdownSyntax::new(false, true),
    ] {
        let doc = FormatDocument::new_with_syntax(source.into(), syntax);
        let active = |part: &str, key: &str| {
            doc.inspect(&[selected(source, part)], 0).unwrap().params[key].source == "markdown"
        };
        assert_eq!(active("single", "underline"), syntax.underscore_underline);
        assert_eq!(active("single", "font_style"), !syntax.underscore_underline);
        assert_eq!(
            active("double", "underline"),
            syntax.double_underscore_underline
        );
        assert_eq!(
            active("double", "font_weight"),
            !syntax.double_underscore_underline
        );
        assert!(active("italic", "font_style"));
        assert!(active("bold", "font_weight"));
        assert!(active("html", "underline"));
        assert!(!active("case", "underline"));
        assert!(!active("escaped", "underline"));
    }
}

#[test]
fn underline_highlighting_keeps_utf16_delimiters_and_excludes_suppressed_content() {
    let s = "😀 _絵🎨_ __二重__ <U>下線</U> <code>_skip_</code> ![_alt_](path)";
    let expected = |part: &str, token| {
        let r = selected(s, part);
        (r.anchor, r.head, token)
    };
    let single = expected("_絵🎨_", "underline");
    let double = expected("__二重__", "underline");
    let italic = expected("_絵🎨_", "italic");
    let bold = expected("__二重__", "bold");
    let html = expected("<U>下線</U>", "underline");
    for (syntax, spans) in [
        (crate::MarkdownSyntax::default(), vec![single, bold, html]),
        (
            crate::MarkdownSyntax::new(true, true),
            vec![single, double, html],
        ),
        (
            crate::MarkdownSyntax::new(false, true),
            vec![italic, bold, html],
        ),
    ] {
        let doc = FormatDocument::new_with_syntax(s.into(), syntax);
        assert_eq!(doc.emphasis_spans(), spans);
        assert_eq!(doc.legacy_italic_count(), 1);
    }
}

#[test]
fn underline_html_must_be_paired_safe_and_local_to_one_block() {
    let source = "<u>first\n\nsecond</u>\n\n<u class=x>attr</u>\n\n<u>**nested**</u> end\n\n| <u>left | right</u> |\n|---|---|";
    let doc = FormatDocument::new(source.to_owned());
    for part in ["first", "second", "attr", "end", "left", "right"] {
        assert_eq!(
            doc.inspect(&[selected(source, part)], 0).unwrap().params["underline"].source,
            "default",
            "{part}"
        );
    }
    let r = selected(source, "nested");
    let state = doc.inspect(&[r], 0).unwrap();
    assert_eq!(state.params["underline"].source, "markdown");
    assert_eq!(state.params["font_weight"].source, "markdown");
    let (plain, r) = edit(source, r, FormatAction::Clear, FormatScope::Auto, &[], &[]);
    assert_eq!(plain, source.replace("<u>**nested**</u>", "nested"));
    assert_eq!(r, selected(&plain, "nested"));
}

#[test]
fn underline_toolbar_round_trip_in_both_modes_and_inside_words() {
    let default = crate::MarkdownSyntax::default();
    let standard = crate::MarkdownSyntax::new(false, false);
    for (s, word, syntax, expected) in [
        ("a word!", "word", default, "a _word_!"),
        ("a word!", "word", standard, "a <u>word</u>!"),
        ("word", "word", standard, "<u>word</u>"),
        ("本文後", "本文", default, "<u>本文</u>後"),
        ("前本文後", "本文", default, "前<u>本文</u>後"),
        ("abc", "b", default, "a<u>b</u>c"),
        ("*word*!", "word", default, "*_word_*!"),
    ] {
        let (actual, r) = syntax_toggle(s, word, syntax, "underline");
        assert_eq!(actual, expected);
        assert_eq!(r, selected(&actual, word));
        assert_eq!(
            syntax_toggle(&actual, word, syntax, "underline"),
            (s.to_owned(), selected(s, word))
        );
    }
    for s in ["_abc_", "<u>abc</u>", "__abc__"] {
        let (actual, r) =
            syntax_toggle(s, "b", crate::MarkdownSyntax::new(true, true), "underline");
        assert_eq!(actual, "<u>a</u>b<u>c</u>");
        assert_eq!(r, selected(&actual, "b"));
    }
    assert_eq!(
        syntax_toggle("_word_", "word", standard, "font_style").0,
        "word"
    );
    assert_eq!(
        syntax_toggle("__word__", "word", default, "font_weight").0,
        "word"
    );
}

#[test]
fn underline_pending_off_and_explicit_panel_value() {
    for source in ["_ab_", "<u>ab</u>"] {
        let pos = selected(source, "b").anchor;
        let (result, r) = edit(
            source,
            FormatRange {
                anchor: pos,
                head: pos,
            },
            FormatAction::Insert("x".into()),
            FormatScope::Auto,
            &[("underline", "false")],
            &[],
        );
        assert_eq!(result, "<u>a</u>x<u>b</u>");
        assert_eq!(r.head, selected(&result, "x").head);
    }
    let (result, _) = edit(
        "",
        FormatRange { anchor: 0, head: 0 },
        FormatAction::Insert("text".into()),
        FormatScope::Auto,
        &[("underline", "true")],
        &["underline"],
    );
    assert_eq!(
        result,
        "<!-- kmark { underline:true -->text<!-- kmark } -->"
    );
}

#[test]
fn legacy_italic_migration_is_explicit_parser_driven_and_idempotent() {
    let source = "😀 _italics_ __bold__ [ _label_ ](dest_with_underscores) snake_case_x \\_plain\\_ `_code_` $_math_$ ![_alt_](file) <!-- k color:_red_ -->\n\n*_ambiguous_*\n\n```\n_fenced_\n```";
    for syntax in [
        crate::MarkdownSyntax::default(),
        crate::MarkdownSyntax::new(false, false),
    ] {
        let doc = FormatDocument::new_with_syntax(source.into(), syntax);
        assert_eq!(doc.legacy_italic_count(), 2);
        let range = selected(source, "italics");
        let result = doc
            .edit(
                &[range],
                0,
                FormatAction::MigrateItalic,
                FormatScope::Auto,
                Values::new(),
                vec![],
            )
            .unwrap();
        let converted = apply(source, &result);
        assert_eq!(result.ranges, vec![range]);
        assert_eq!(
            converted,
            source
                .replace("_italics_", "*italics*")
                .replace("_label_", "*label*")
        );
        assert_eq!(
            FormatDocument::new_with_syntax(converted, syntax).legacy_italic_count(),
            0
        );
    }
}

#[test]
fn markdown_mixed_toggle_and_clear_preserve_selection() {
    let source = "**機器** ABC";
    let doc = FormatDocument::new(source.to_owned());
    let range = selected(source, "機器");
    let state = doc.inspect(&[selected(source, "機器** ABC")], 0).unwrap();
    assert!(state.params["font_weight"].mixed);
    let (styled, r) = edit(
        source,
        range,
        FormatAction::Toggle,
        FormatScope::Auto,
        &[],
        &["font_weight"],
    );
    assert_eq!(styled, "機器 ABC");
    assert_eq!(r, selected(&styled, "機器"));
    let (unwrapped, restored) = edit(
        source,
        range,
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &[],
    );
    assert_eq!((unwrapped, restored), (styled, r));
    let (whole, _) = edit(
        source,
        selected(source, "機器** ABC"),
        FormatAction::Toggle,
        FormatScope::Auto,
        &[],
        &["font_weight"],
    );
    assert_eq!(whole, "**機器 ABC**");
}

#[test]
fn merged_markdown_maps_both_selection_directions_inside_the_replacement_pair() {
    for (source, key, expected, body) in [
        ("_abc_ def", "underline", "_abc def_", "abc def"),
        ("a _b_", "underline", "_a b_", "a b"),
        ("<u>a</u> b", "underline", "_a b_", "a b"),
        ("a <u>b</u>", "underline", "_a b_", "a b"),
        (
            "_絵🎨_ と _文字_",
            "underline",
            "_絵🎨 と 文字_",
            "絵🎨 と 文字",
        ),
        ("**abc** def", "font_weight", "**abc def**", "abc def"),
        ("a *b*", "font_style", "*a b*", "a b"),
        ("~~a~~ b ~~c~~", "strike", "~~a b c~~", "a b c"),
    ] {
        let direction = |r: FormatRange, reverse| {
            if reverse {
                FormatRange {
                    anchor: r.head,
                    head: r.anchor,
                }
            } else {
                r
            }
        };
        for reverse in [false, true] {
            let (actual, selection) = edit(
                source,
                direction(selected(source, source), reverse),
                FormatAction::Toggle,
                FormatScope::Auto,
                &[],
                &[key],
            );
            assert_eq!(actual, expected, "{source}");
            assert_eq!(
                selection,
                direction(selected(expected, body), reverse),
                "{source}"
            );
            let (plain, restored) = edit(
                &actual,
                selection,
                FormatAction::Toggle,
                FormatScope::Auto,
                &[],
                &[key],
            );
            assert_eq!(plain, body);
            assert_eq!(restored, direction(selected(body, body), reverse));
        }
    }
}

#[test]
fn escaped_kmark_fallback_cannot_inject_visible_comments() {
    for (source, part) in [(r"C:\Temp", "Temp"), (r"A\_B", "_B"), (r"C:\Temp", r"C:\")] {
        let doc = FormatDocument::new(source.to_owned());
        for (action, values, keys) in [
            (
                FormatAction::Toggle,
                Values::new(),
                vec!["underline".into()],
            ),
            (
                FormatAction::Set,
                Values::from([("color".into(), "red".into())]),
                vec![],
            ),
        ] {
            let result = doc.edit(
                &[selected(source, part)],
                0,
                action,
                FormatScope::Auto,
                values,
                keys,
            );
            assert_eq!(
                result.unwrap_err(),
                "バックスラッシュで書式記号が無効になるため、選択範囲を変更してください",
                "{source}"
            );
        }
    }
}

#[test]
fn kmark_wrappers_allow_paired_backslashes_and_guard_the_typed_closing_boundary() {
    let path = r"C:\\Temp";
    let (actual, r) = edit(
        path,
        selected(path, "Temp"),
        FormatAction::Set,
        FormatScope::Auto,
        &[("color", "red")],
        &[],
    );
    assert_eq!(
        actual,
        r"C:\\<!-- kmark { color:red -->Temp<!-- kmark } -->"
    );
    assert_eq!(r, selected(&actual, "Temp"));
    assert_eq!(
        FormatDocument::new(actual).inspect(&[r], 0).unwrap().params["color"]
            .value
            .as_deref(),
        Some("red")
    );

    let doc = FormatDocument::new(String::new());
    let insert = |s: &str| {
        doc.edit(
            &[FormatRange { anchor: 0, head: 0 }],
            0,
            FormatAction::Insert(s.into()),
            FormatScope::Auto,
            Values::from([("color".into(), "red".into())]),
            vec![],
        )
    };
    assert_eq!(
        insert(r"end\").unwrap_err(),
        "バックスラッシュで書式記号が無効になるため、選択範囲を変更してください"
    );
    assert_eq!(
        apply("", &insert(r"end\\").unwrap()),
        r"<!-- kmark { color:red -->end\\<!-- kmark } -->"
    );
}

#[test]
fn merged_html_in_standard_mode_maps_each_selection_independently() {
    let source = "<u>abc</u> def\n\nghi <u>jkl</u>";
    let doc =
        FormatDocument::new_with_syntax(source.into(), crate::MarkdownSyntax::new(false, false));
    let first = selected(source, "<u>abc</u> def");
    let reverse = |r: FormatRange| FormatRange {
        anchor: r.head,
        head: r.anchor,
    };
    let last = reverse(selected(source, "ghi <u>jkl</u>"));
    let result = doc
        .edit(
            &[first, last],
            1,
            FormatAction::Toggle,
            FormatScope::Auto,
            Values::new(),
            vec!["underline".into()],
        )
        .unwrap();
    let text = apply(source, &result);
    assert_eq!(text, "<u>abc def</u>\n\n<u>ghi jkl</u>");
    assert_eq!(
        result.ranges,
        vec![
            selected(&text, "abc def"),
            reverse(selected(&text, "ghi jkl"))
        ]
    );
}

#[test]
fn markdown_outer_whitespace_neither_breaks_delimiters_nor_prevents_toggle_off() {
    let toggle = |s: &str, r| {
        edit(
            s,
            r,
            FormatAction::Toggle,
            FormatScope::Auto,
            &[],
            &["font_weight"],
        )
    };
    let source = "A word B";
    let range = selected(source, " word ");
    let (styled, r) = toggle(source, range);
    assert_eq!(styled, "A **word** B");
    assert_eq!(toggle(&styled, r), (source.to_owned(), range));
    let separated = "**one** **two**";
    assert_eq!(
        toggle(separated, selected(separated, separated)).0,
        "one two"
    );
    let (spaces, _) = toggle(source, selected(source, " "));
    assert!(spaces.contains("font_weight:bold"), "{spaces}");
}

#[test]
fn markdown_toolbar_round_trip_and_partial_split() {
    for (key, token) in [("font_weight", "**"), ("font_style", "*"), ("strike", "~~")] {
        let source = "前a中c後";
        let range = selected(source, "a中c");
        let toggle = |s: &str, r| edit(s, r, FormatAction::Toggle, FormatScope::Auto, &[], &[key]);
        let (styled, r) = toggle(source, range);
        assert_eq!(styled, format!("前{token}a中c{token}後"));
        assert_eq!(r, selected(&styled, "a中c"));
        assert_eq!(toggle(&styled, r), (source.to_owned(), range));
        let (partial, part) = toggle(&styled, selected(&styled, "中"));
        assert_eq!(partial, format!("前{token}a{token}中{token}c{token}後"));
        assert_eq!(part, selected(&partial, "中"));
    }
}

#[test]
fn markdown_nested_clear_and_explicit_parameter_edits_are_distinct() {
    let s = "***本文***";
    let r = selected(s, "本文");
    let (bold, _) = edit(
        s,
        r,
        FormatAction::Toggle,
        FormatScope::Auto,
        &[],
        &["font_style"],
    );
    assert_eq!(bold, "**本文**");
    let (italic, _) = edit(
        s,
        r,
        FormatAction::Toggle,
        FormatScope::Auto,
        &[],
        &["font_weight"],
    );
    assert_eq!(italic, "*本文*");
    let (plain, _) = edit(s, r, FormatAction::Clear, FormatScope::Auto, &[], &[]);
    assert_eq!(plain, "本文");
    let (panel, range) = edit(
        s,
        r,
        FormatAction::Set,
        FormatScope::Auto,
        &[("font_weight", "normal")],
        &[],
    );
    assert!(panel.contains("font_weight:normal"));
    let (original, _) = edit(
        &panel,
        range,
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &["font_weight"],
    );
    assert_eq!(original, s);
    let (cleared, _) = edit(
        &panel,
        range,
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &[],
    );
    assert_eq!(cleared, "本文");
}

#[test]
fn markdown_selection_preserves_syntax_escapes_and_direction() {
    let source = "前😀 [link](https://a) `code` 後";
    let doc = FormatDocument::new(source.into());
    let range = FormatRange {
        anchor: source.encode_utf16().count(),
        head: 0,
    };
    let output = doc
        .edit(
            &[range],
            0,
            FormatAction::Toggle,
            FormatScope::Auto,
            Values::new(),
            vec!["font_weight".into()],
        )
        .unwrap();
    assert_eq!(
        apply(source, &output),
        "**前😀** [**link**](https://a) `code` **後**"
    );
    assert!(output.ranges[0].anchor > output.ranges[0].head);
}

#[test]
fn markdown_falls_back_when_delimiters_or_inherited_style_prevent_formatting() {
    for (s, part) in [
        ("a,b", ","),
        ("<!-- k font_weight:normal -->\n本文", "本文"),
    ] {
        let (styled, r) = edit(
            s,
            selected(s, part),
            FormatAction::Toggle,
            FormatScope::Auto,
            &[],
            &["font_weight"],
        );
        assert!(styled.contains("font_weight:bold"), "{styled}");
        assert_eq!(
            FormatDocument::new(styled).inspect(&[r], 0).unwrap().params["font_weight"]
                .value
                .as_deref(),
            Some("bold")
        );
    }
}

#[test]
fn markdown_typing_keeps_carets_inside_and_respects_explicit_values() {
    let source = "前後";
    let r = FormatRange { anchor: 1, head: 1 };
    let insert = |keys: &[&str]| {
        edit(
            source,
            r,
            FormatAction::Insert("仮名".into()),
            FormatScope::Auto,
            &[
                ("font_weight", "bold"),
                ("font_style", "italic"),
                ("underline", "true"),
            ],
            keys,
        )
    };
    let (styled, caret) = insert(&[]);
    assert_eq!(styled, "前<u>***仮名***</u>後");
    assert_eq!(caret.head, selected(&styled, "仮名").head);
    assert_eq!(caret.head, caret.anchor);
    let (panel, _) = insert(&["font_weight"]);
    assert_eq!(
        panel,
        "前<!-- kmark { font_weight:bold --><u>*仮名*</u><!-- kmark } -->後"
    );
}

#[test]
fn markdown_pending_off_splits_or_moves_the_existing_delimiter() {
    for (pos, expected) in [(2, "x**ab**"), (3, "**a**x**b**"), (4, "**ab**x")] {
        let r = FormatRange {
            anchor: pos,
            head: pos,
        };
        let (actual, cursor) = edit(
            "**ab**",
            r,
            FormatAction::Insert("x".into()),
            FormatScope::Auto,
            &[("font_weight", "normal")],
            &[],
        );
        assert_eq!(actual, expected);
        assert_eq!(cursor.head, selected(&actual, "x").head);
        assert_eq!(cursor.anchor, cursor.head);
    }
}

#[test]
fn markdown_toggle_combines_marks_and_joins_around_a_selection() {
    let mut source = "**a**b**c**".to_string();
    let mut r = selected(&source, "b");
    for (key, expected) in [
        ("font_weight", "**abc**"),
        ("font_style", "***abc***"),
        ("strike", "***~~abc~~***"),
    ] {
        (source, r) = edit(
            &source,
            r,
            FormatAction::Toggle,
            FormatScope::Auto,
            &[],
            &[key],
        );
        assert_eq!(source, expected);
        if key == "font_weight" {
            assert_eq!(r, selected(&source, "b"));
            r = selected(&source, "abc");
        } else {
            assert_eq!(r, selected(&source, "abc"));
        }
    }
    let (plain, range) = edit(&source, r, FormatAction::Clear, FormatScope::Auto, &[], &[]);
    assert_eq!(plain, "abc");
    assert_eq!(range, selected(&plain, "abc"));
}

#[test]
fn markdown_partial_clear_preserves_neighbors_even_next_to_punctuation() {
    for (source, word, remainder) in [
        ("**a,b**", "a", ",b"),
        ("__abc__", "b", "c"),
        ("***abc***", "b", "a"),
    ] {
        let (actual, r) = edit(
            source,
            selected(source, word),
            FormatAction::Clear,
            FormatScope::Auto,
            &[],
            &[],
        );
        let doc = FormatDocument::new(actual.clone());
        assert_eq!(
            doc.inspect(&[r], 0).unwrap().params["font_weight"].source,
            "default",
            "{actual}"
        );
        assert_eq!(
            doc.inspect(&[selected(&actual, remainder)], 0)
                .unwrap()
                .params["font_weight"]
                .value
                .as_deref(),
            Some("bold"),
            "{actual}"
        );
    }
}

#[test]
fn short_comment_partial_clear_preserves_neighbors_and_other_keys() {
    let source = "前<!-- k { color:red font_weight:bold -->abc<!-- } -->後";
    let at = selected(source, "abc").anchor + 1;
    let (edited, r) = edit(
        source,
        FormatRange {
            anchor: at,
            head: at + 1,
        },
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &["color"],
    );
    assert_eq!(r.anchor, selected(&edited, "b<!--").anchor);
    let doc = FormatDocument::new(edited.clone());
    assert_eq!(
        doc.inspect(&[r], 0).unwrap().params["color"].value,
        None,
        "{edited}"
    );
    assert_eq!(
        doc.inspect(&[r], 0).unwrap().params["font_weight"]
            .value
            .as_deref(),
        Some("bold")
    );
    assert_eq!(
        doc.inspect(&[selected(&edited, "a<!--")], 0)
            .unwrap()
            .params["color"]
            .value
            .as_deref(),
        Some("red")
    );
    assert_eq!(
        doc.inspect(&[selected(&edited, "c<!--")], 0)
            .unwrap()
            .params["color"]
            .value
            .as_deref(),
        Some("red")
    );
}

#[test]
fn explicit_page_scope_stays_inside_current_section_and_reuses_marker() {
    let s = "A\n<!-- --- -->\nB\n<!-- --- -->\nC";
    let (edited, r) = edit(
        s,
        selected(s, "B"),
        FormatAction::Set,
        FormatScope::Section,
        &[("page_direction", "horizontal")],
        &[],
    );
    assert_eq!(r, selected(&edited, "B"));
    let (changed, _) = edit(
        &edited,
        r,
        FormatAction::Set,
        FormatScope::Auto,
        &[("page_direction", "vertical")],
        &[],
    );
    assert_eq!(changed.matches("page_direction:").count(), 1, "{changed}");
    assert!(!changed.contains("horizontal"));
    let pages = super::super::render_markdown_preview(&edited).pages;
    assert_eq!(pages.len(), 3, "{edited}");
    assert_eq!(pages[1].page_style.width.value, "297mm");
    assert_eq!(pages[2].page_style.width.value, "210mm");
}

#[test]
fn formatted_typing_is_one_change_with_caret_inside() {
    let source = "前後";
    let r = FormatRange { anchor: 1, head: 1 };
    let (result, cursor) = edit(
        source,
        r,
        FormatAction::Insert("文字".into()),
        FormatScope::Auto,
        &[("color", "red")],
        &[],
    );
    assert_eq!(cursor.head, selected(&result, "文字").head);
    assert_eq!(cursor.head, cursor.anchor);
    assert!(result.ends_with("文字<!-- kmark } -->後"));
}

#[test]
fn migration_is_contextual_idempotent_and_respects_code() {
    let input="<!-- k w:45 align:center bg:red -->\n![図](image.png)\n\n<!-- k orientation:landscape -->\nabc\n\n~~~\n<!-- k w:12 -->\n~~~";
    let cursor = FormatRange { anchor: 0, head: 0 };
    let (output, _) = edit(
        input,
        cursor,
        FormatAction::Migrate,
        FormatScope::Auto,
        &[],
        &[],
    );
    assert!(
        output.contains("width:45 align:center block_background:red"),
        "{output}"
    );
    assert!(output.contains("page_direction:horizontal"), "{output}");
    assert!(output.contains("<!-- k w:12 -->"));
    assert_eq!(
        edit(
            &output,
            cursor,
            FormatAction::Migrate,
            FormatScope::Auto,
            &[],
            &[]
        )
        .0,
        output
    );
}

#[test]
fn reapplying_direct_style_is_idempotent() {
    let input = "前後";
    let args = [("font_family", "Yu Gothic")];
    let (once, r) = edit(
        input,
        selected(input, "前"),
        FormatAction::Set,
        FormatScope::Auto,
        &args,
        &[],
    );
    let (twice, r2) = edit(&once, r, FormatAction::Set, FormatScope::Auto, &args, &[]);
    assert_eq!(once, twice);
    assert_eq!(r, r2);
    assert!(once.contains("font_family:\"Yu Gothic\""));
}

#[test]
fn definitions_persist_without_editing_the_definition() {
    let input = "<!-- k define:hero color:blue -->\n<!-- --- -->\n<!-- k use:hero -->\n本文";
    let r = selected(input, "本文");
    let index = FormatDocument::new(input.to_owned());
    let state = index.inspect(&[r], 0).unwrap();
    assert_eq!(state.presets, ["hero"]);
    assert_eq!(state.params["color"].source, "preset");
    let (changed, _) = edit(
        input,
        r,
        FormatAction::Set,
        FormatScope::Block,
        &[("color", "red")],
        &[],
    );
    assert!(changed.contains("define:hero color:blue"));
    assert!(changed.contains("use:hero color:red"));
}

#[test]
fn dummy_inline_targets_are_independent_in_tables_and_lists() {
    let source = concat!(
        "| A | B |\n|---|---|\n",
        "| <!-- k dummy_image:true width:10mm --> | <!-- k dummy_3d:true 3d_view:iso --> |\n\n",
        "- **<!-- k dummy_text:5(lang:en) color:red -->** tail",
    );
    let doc = FormatDocument::new(source.to_owned());
    let model = selected(source, "<!-- k dummy_3d:true 3d_view:iso -->");
    let state = doc.inspect(&[model], 0).unwrap();
    assert_eq!(state.target, "model");
    assert_eq!(state.params["dummy_3d"].value.as_deref(), Some("true"));
    assert_eq!(state.params["3d_view"].value.as_deref(), Some("iso"));
    assert_ne!(state.params["width"].value.as_deref(), Some("10mm"));
    let (edited, _) = edit(
        source,
        model,
        FormatAction::Set,
        FormatScope::Block,
        &[("3d_camera_zoom", "2")],
        &["3d_view"],
    );
    assert_eq!(edited, source.replace("3d_view:iso", "3d_camera_zoom:2"));
    let text = selected(source, "dummy_text:5");
    let state = doc.inspect(&[text], 0).unwrap();
    assert_eq!(state.target, "text");
    assert_eq!(state.params["font_weight"].value.as_deref(), Some("bold"));
    assert_eq!(state.params["color"].value.as_deref(), Some("red"));
    let (edited, _) = edit(
        source,
        text,
        FormatAction::Set,
        FormatScope::Auto,
        &[("color", "blue")],
        &[],
    );
    assert_eq!(edited, source.replace("color:red", "color:blue"));
    let (cleared, _) = edit(
        source,
        text,
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &[],
    );
    assert_eq!(cleared, source.replace(" color:red", ""));
    assert_eq!(
        doc.inspect(&[selected(source, "tail")], 0).unwrap().params["color"].source,
        "default"
    );
}

#[test]
fn dummy_text_can_be_formatted_alongside_authored_text() {
    let source = "前<!-- k dummy_text:6(lang:ja) -->後";
    let (edited, _) = edit(
        source,
        selected(source, source),
        FormatAction::Set,
        FormatScope::Auto,
        &[("color", "red")],
        &[],
    );
    let html = crate::render_markdown_preview(&edited).html;
    assert_eq!(html.matches("color:red").count(), 3, "{edited} => {html}");
    assert!(edited.contains("dummy_text:6(lang:ja)"), "{edited}");
    assert!(html.contains("吾輩"), "{html}");
}

#[test]
fn dummy_fields_stay_local_while_content_edits_target_the_shared_block() {
    let source = "<!-- k dummy_image:true width:20mm -->\n<!-- k dummy_movie:true video_loop:true -->\nAfter";
    let doc = FormatDocument::new(source.to_owned());
    let video = selected(source, "dummy_movie");
    let state = doc.inspect(&[video], 0).unwrap();
    assert_eq!(state.target, "video");
    assert_eq!(state.params["video_loop"].value.as_deref(), Some("true"));
    assert_ne!(state.params["width"].source, "direct");
    let (changed, _) = edit(
        source,
        video,
        FormatAction::Set,
        FormatScope::Block,
        &[("width", "25mm")],
        &[],
    );
    assert!(changed.contains("dummy_image:true width:20mm"), "{changed}");
    assert!(
        changed.contains("dummy_movie:true video_loop:true width:25mm"),
        "{changed}"
    );
    let (changed, _) = edit(
        source,
        selected(source, "After"),
        FormatAction::Set,
        FormatScope::Block,
        &[("color", "red")],
        &[],
    );
    assert!(
        changed == format!("<!-- kmark color:red -->\n{source}"),
        "{changed}"
    );
}

#[test]
fn all_public_parameters_round_trip_their_own_example_values() {
    let mut failures = Vec::new();
    for s in KMARK_PARAM_SPECS {
        let doc = FormatDocument::new(s.examples[0].to_owned());
        let Some(token) = doc
            .markers
            .iter()
            .flat_map(|m| &m.tokens)
            .find(|t| t.key == s.name)
        else {
            failures.push(format!("missing example {}", s.name));
            continue;
        };
        let source = match s.group {
            "table" => "| A |\n| - |\n| B |",
            "layout" if s.name == "ratio" => "| A | B |\n| - | - |\n| C | D |",
            "image" => "![x](a.png)",
            "video" => "![x](v.mp4)",
            "model" => "![x](x.glb)",
            "heading" => "# 表題",
            "mermaid" => "~~~mermaid\ngraph LR\nA --> B\n~~~",
            "toc" => "<!-- kmark toc:true -->\n# A",
            "dummy" => s.examples[0],
            "style" => s.examples[0],
            _ => "本文",
        };
        let base = FormatDocument::new(source.to_owned());
        let r = if s.group == "text" {
            selected(source, "本文")
        } else if s.name == "use" {
            let p = source.encode_utf16().count() - 1;
            FormatRange { anchor: p, head: p }
        } else {
            FormatRange { anchor: 0, head: 0 }
        };
        let state = base.inspect(&[r], 0).unwrap();
        if !state.params[s.name].applicable {
            failures.push(format!("not available {} for {}", s.name, state.target));
        }
        let outcome = base.edit(
            &[r],
            0,
            FormatAction::Set,
            FormatScope::Auto,
            Values::from([(s.name.to_owned(), token.value.clone())]),
            Vec::new(),
        );
        match outcome {
            Err(msg) => failures.push(format!("{} {msg}", s.name)),
            Ok(patch) => {
                let result = apply(source, &patch);
                if s.name == "define" {
                    assert!(result.contains("define:"));
                    continue;
                }
                let next = FormatDocument::new(result.clone());
                let state = next.inspect(&patch.ranges, 0).unwrap();
                if state.params[s.name].value.as_ref() != Some(&token.value)
                    || state.params[s.name].source == "default"
                {
                    failures.push(format!("{} not reflected: {result}", s.name));
                }
            }
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn clear_outer_key_inside_inner_keeps_inner_on_both_sides() {
    let s="<!-- kmark { underline:true -->X<!-- kmark { font_weight:bold -->YZ<!-- kmark } -->Q<!-- kmark } -->";
    let (result, r) = edit(
        s,
        selected(s, "Y"),
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &["underline"],
    );
    assert_eq!(r, selected(&result, "Y"));
    let doc = FormatDocument::new(result.clone());
    for ch in ["Y", "Z"] {
        let state = doc.inspect(&[selected(&result, ch)], 0).unwrap();
        assert_eq!(
            state.params["font_weight"].value.as_deref(),
            Some("bold"),
            "{result}"
        );
        assert_eq!(
            state.params["underline"].value.as_deref(),
            Some(if ch == "Y" { "false" } else { "true" }),
            "{result}"
        );
    }
}

#[test]
fn inspector_does_not_leak_unclosed_inline_or_style_code() {
    let s = "<!-- kmark { underline:true -->X\n\nY\n\n[link](https://host)";
    let doc = FormatDocument::new(s.to_owned());
    let state = doc.inspect(&[selected(s, "Y")], 0).unwrap();
    assert_eq!(state.params["underline"].value.as_deref(), Some("false"));
    for (substring, can_type) in [("host", false), ("link", true), ("underline", false)] {
        let at = selected(s, substring).anchor;
        assert_eq!(
            doc.inspect(
                &[FormatRange {
                    anchor: at,
                    head: at
                }],
                0
            )
            .unwrap()
            .can_type,
            can_type
        );
    }
}

#[test]
fn page_selection_crossing_scope_preserves_unselected_styles() {
    let s = "<!-- kmark { underline:true -->\nX\n\nY\n<!-- kmark } -->\n\nZ";
    let r = FormatRange {
        anchor: selected(s, "Y").anchor,
        head: s.len(),
    };
    let (result, _) = edit(
        s,
        r,
        FormatAction::Set,
        FormatScope::Selection,
        &[("page_direction", "horizontal")],
        &[],
    );
    let doc = FormatDocument::new(result.clone());
    let z = doc.inspect(&[selected(&result, "Z")], 0).unwrap();
    assert_eq!(
        z.params["underline"].value.as_deref(),
        Some("false"),
        "{result}"
    );
    assert_eq!(
        z.params["page_direction"].value.as_deref(),
        Some("horizontal"),
        "{result}"
    );
    let x = doc.inspect(&[selected(&result, "X")], 0).unwrap();
    assert_eq!(
        x.params["page_direction"].value.as_deref(),
        Some("vertical")
    );
    let rendered = super::super::render_markdown_preview(&result);
    assert_eq!(rendered.pages.len(), 2, "{result}");
}

#[test]
fn mixed_media_and_grouped_toc_inspect_each_target() {
    let s = "<!-- k width:24mm -->\n![](a.png)\n\n<!-- k width:80mm -->\n![](b.png)";
    let index = FormatDocument::new(s.into());
    let state = index.inspect(&[selected(s, s)], 0).unwrap();
    assert!(state.params["width"].mixed);
    assert!(state.params["width"].applicable);
    assert!(index
        .edit(
            &[selected(s, s)],
            0,
            FormatAction::Set,
            FormatScope::Auto,
            Values::from([("3d_convert".into(), "force".into())]),
            Vec::new()
        )
        .is_err());
    let toc = "<!-- k toc:true -->\n<!-- k toc_ordered:true -->\n# Heading";
    let doc = FormatDocument::new(toc.into());
    let state = doc.inspect(&[selected(toc, "toc:true")], 0).unwrap();
    assert_eq!(state.target, "toc");
    assert_eq!(state.params["toc_ordered"].value.as_deref(), Some("true"));
    assert_ne!(
        doc.inspect(&[selected(toc, "Heading")], 0).unwrap().params["toc_ordered"].source,
        "direct"
    );
}

#[test]
fn spacing_edges_inspect_edit_and_clear_without_changing_the_parent() {
    for field in ["margin", "padding"] {
        let source = format!("<!-- k {field}:10mm(left:6mm) -->\n<!-- k {{ layout:row ratio:1:2 {field}:1px 2px 3px -->\nA\n\nB\n<!-- }} -->");
        let left = format!("{field}_left");
        let inspect = |text: &str, at: &str| {
            FormatDocument::new(text.into())
                .inspect(&[selected(text, at)], 0)
                .unwrap()
        };
        let state = inspect(&source, "A");
        for (side, expected) in [
            ("top", "1px"),
            ("right", "2px"),
            ("bottom", "3px"),
            ("left", "2px"),
        ] {
            let edge = &state.params[format!("{field}_{side}").as_str()];
            assert_eq!(edge.value.as_deref(), Some(expected));
            assert_eq!(edge.source, "parent");
        }
        assert_eq!(
            inspect(&source, "6mm").params[left.as_str()]
                .value
                .as_deref(),
            Some("6mm")
        );
        let (changed, _) = edit(
            &source,
            selected(&source, "2px"),
            FormatAction::Set,
            FormatScope::Block,
            &[(&left, "5mm")],
            &[],
        );
        assert_eq!(changed, source.replace("3px", "3px(left:5mm)"));
        assert_eq!(
            inspect(&changed, "B").params[left.as_str()]
                .value
                .as_deref(),
            Some("5mm")
        );
        let (cleared, _) = edit(
            &changed,
            selected(&changed, "5mm"),
            FormatAction::Clear,
            FormatScope::Block,
            &[],
            &[&left],
        );
        assert_eq!(cleared, source);
    }
}

#[test]
fn spacing_inspection_follows_sides_axes_shorthand_and_presets() {
    let table = "| A |\n| - |\n| B |";
    for fields in [
        "table_cell_padding_x:4px table_cell_padding:1px",
        "table_cell_padding_x:4px -->\n<!-- k table_cell_padding:1px",
        "table(cell(padding:1px(x:4px)))",
    ] {
        let source = format!("<!-- k {fields} table_cell_padding_left:8px -->\n{table}");
        let state = FormatDocument::new(source.clone())
            .inspect(&[selected(&source, "B")], 0)
            .unwrap();
        for (dir, expected) in [
            ("x", "4px"),
            ("y", "1px"),
            ("left", "8px"),
            ("right", "4px"),
            ("top", "1px"),
            ("bottom", "1px"),
        ] {
            let key = format!("table_cell_padding_{dir}");
            assert_eq!(
                state.params[&*key].value.as_deref(),
                Some(expected),
                "{fields} {dir}"
            );
        }
    }
    let source = "<!-- k define:box padding_x:12px padding_left:18px padding_top:9px -->\n\n<!-- k use:box padding(x:4px) -->\nBody";
    let range = selected(source, "Body");
    let state = FormatDocument::new(source.into())
        .inspect(&[range], 0)
        .unwrap();
    assert_eq!(state.params["padding_top"].source, "preset");
    assert_eq!(state.params["padding_left"].value.as_deref(), Some("4px"));
    let (cleared, range) = edit(
        source,
        range,
        FormatAction::Clear,
        FormatScope::Block,
        &[],
        &["padding_x"],
    );
    let state = FormatDocument::new(cleared).inspect(&[range], 0).unwrap();
    assert_eq!(state.params["padding_x"].value.as_deref(), Some("12px"));
    assert_eq!(state.params["padding_left"].value.as_deref(), Some("18px"));
    assert_eq!(state.params["padding_right"].value.as_deref(), Some("12px"));
}

#[test]
fn asymmetric_shorthand_replaces_the_parent_axis_in_the_inspector() {
    let source =
        "<!-- k { padding_x:8px -->\n<!-- k padding:1px 2px 3px 4px -->\nBody\n<!-- k } -->";
    let state = FormatDocument::new(source.into())
        .inspect(&[selected(source, "Body")], 0)
        .unwrap();
    assert_eq!(state.params["padding_x"].value, None);
    assert_eq!(state.params["padding_left"].value.as_deref(), Some("4px"));
    assert_eq!(state.params["padding_right"].value.as_deref(), Some("2px"));
}

#[test]
fn implicit_layout_edits_target_the_prelude_or_opener_instead_of_the_first_child() {
    for directive in ["gap:4px", "wrap:true"] {
        let source = format!(
            "<!-- k padding:8px -->\n<!-- k {{ {directive} padding:2px -->\nA\n\nB\n<!-- }} -->"
        );
        for field in ["8px", "2px"] {
            for scope in [FormatScope::Auto, FormatScope::Block] {
                let (changed, _) = edit(
                    &source,
                    selected(&source, field),
                    FormatAction::Set,
                    scope,
                    &[("padding", "10px")],
                    &[],
                );
                assert_eq!(changed, source.replace(field, "10px"));
            }
        }
    }
}

#[test]
fn layout_box_and_child_values_stay_independent_during_edits() {
    let source = "<!-- k padding:8mm height:120mm align:right -->\n<!-- k { layout:row ratio:1:1 padding:2mm align:center valign:center -->\nA\n\n<!-- k padding:4mm -->\nB\n<!-- } -->";
    let doc = FormatDocument::new(source.into());
    let a = doc.inspect(&[selected(source, "A")], 0).unwrap();
    assert_eq!(a.params["padding"].value.as_deref(), Some("2mm"));
    assert_eq!(a.params["align"].value.as_deref(), Some("center"));
    assert_eq!(a.params["height"].value, None);
    let b = doc.inspect(&[selected(source, "B")], 0).unwrap();
    assert_eq!(b.params["padding"].value.as_deref(), Some("4mm"));
    assert_eq!(b.params["valign"].value.as_deref(), Some("center"));

    let (result, range) = edit(
        source,
        selected(source, "B"),
        FormatAction::Clear,
        FormatScope::Block,
        &[],
        &["padding"],
    );
    let state = FormatDocument::new(result.clone())
        .inspect(&[range], 0)
        .unwrap();
    assert_eq!(state.params["padding"].value.as_deref(), Some("2mm"));
    let (changed, _) = edit(
        &result,
        selected(&result, "A"),
        FormatAction::Set,
        FormatScope::Scope,
        &[("padding", "3mm"), ("gap", "4mm")],
        &[],
    );
    assert!(
        changed.starts_with("<!-- k padding:8mm height:120mm align:right -->"),
        "{changed}"
    );
    assert!(
        changed.lines().nth(1).unwrap().contains("padding:3mm"),
        "{changed}"
    );
    assert!(
        changed.lines().nth(1).unwrap().contains("gap:4mm"),
        "{changed}"
    );
    for (key, new_value) in [("8mm", "9mm"), ("2mm", "6mm")] {
        let (edited, _) = edit(
            source,
            selected(source, key),
            FormatAction::Set,
            FormatScope::Block,
            &[("padding", new_value)],
            &[],
        );
        assert_eq!(edited, source.replace(key, new_value));
    }
}

#[test]
fn layout_prelude_ratio_stays_with_layout_when_editing_children() {
    let source =
        "<!-- k ratio:1:2 -->\n<!-- k { padding:3px -->\n| A | B |\n| --- | --- |\n\nC\n<!-- } -->";
    let doc = FormatDocument::new(source.into());
    let state = doc.inspect(&[selected(source, "A")], 0).unwrap();
    assert_eq!(state.ratio_layout.value.as_deref(), Some("1:2"));
    assert_eq!(state.ratio_table.unwrap().value, None);
    assert_eq!(state.params["ratio"].value, None);
    assert_eq!(state.ratio_layout.source, "scope");
}

#[test]
fn clearing_the_last_child_style_preserves_a_layout_declared_above() {
    let source = "<!-- k ratio:1:2 -->\n<!-- k { padding:3px -->\nA\n\nB\n<!-- } -->";
    let (result, range) = edit(
        source,
        selected(source, "A\n\nB"),
        FormatAction::Clear,
        FormatScope::Scope,
        &[],
        &["padding"],
    );
    let doc = FormatDocument::new(result.clone());
    let state = doc.inspect(&[range], 0).unwrap();
    assert_eq!(state.ratio_layout.value.as_deref(), Some("1:2"), "{result}");
    assert_eq!(state.ratio_layout.count, 2);
    assert_eq!(state.params["padding"].value, None);
}

#[test]
fn nested_layout_consumes_outer_box_without_leaking_it_to_grandchildren() {
    let source = "<!-- k { layout:col ratio:1:1 padding:3mm align:center layout_align:right layout_valign:bottom -->\n<!-- k { layout:row(valign:top) ratio:1:1 -->\nA\n\nB\n<!-- } -->\n\nC\n<!-- } -->";
    let doc = FormatDocument::new(source.into());
    let a = doc.inspect(&[selected(source, "A")], 0).unwrap();
    assert_eq!(a.params["padding"].value, None);
    assert_eq!(a.params["align"].value.as_deref(), Some("center"));
    assert_eq!(a.params["layout_align"].value.as_deref(), Some("right"));
    assert_eq!(a.params["layout_valign"].value.as_deref(), Some("top"));
    let c = doc.inspect(&[selected(source, "C")], 0).unwrap();
    assert_eq!(c.params["padding"].value.as_deref(), Some("3mm"));
    assert_eq!(c.params["layout_valign"].value.as_deref(), Some("bottom"));
}

#[test]
fn editing_slot_placement_preserves_content_alignment_and_layout_boundaries() {
    let source = "<!-- k align:right height:120px -->\n<!-- k { layout:row(align:left valign:bottom) ratio:1:1 align:center -->\nA\n\nB\n<!-- } -->";
    let (local, selection) = edit(
        source,
        selected(source, "B"),
        FormatAction::Set,
        FormatScope::Auto,
        &[("layout_align", "right")],
        &[],
    );
    assert!(
        local.contains("<!-- kmark layout_align:right -->\nB"),
        "{local}"
    );
    let doc = FormatDocument::new(local.clone());
    let state = doc.inspect(&[selection], 0).unwrap();
    for (key, expected) in [
        ("align", "center"),
        ("layout_align", "right"),
        ("layout_valign", "bottom"),
    ] {
        assert_eq!(
            state.params[key].value.as_deref(),
            Some(expected),
            "{local}"
        );
    }
    let (reset, _) = edit(
        &local,
        selection,
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &["layout_align"],
    );
    assert_eq!(reset, source);
    let (common, _) = edit(
        source,
        selected(source, "row"),
        FormatAction::Set,
        FormatScope::Auto,
        &[("layout_valign", "center")],
        &[],
    );
    assert_eq!(common, source.replace("valign:bottom", "valign:center"));
}

#[test]
fn migration_never_reinterprets_layout_and_content_alignment() {
    let source = "<!-- k { layout:row(align:right valign:center) layout_align:left layout_valign:bottom block_align:center block_valign:top layout_ratio:1:2 table_ratio:1:2 valign:top -->\n本文\n<!-- } -->";
    let (result, _) = edit(
        source,
        selected(source, "本文"),
        FormatAction::Migrate,
        FormatScope::Auto,
        &[],
        &[],
    );
    assert_eq!(result, source);
}

#[test]
fn repeated_scope_commands_replace_and_clear_the_same_boundaries() {
    for (scope, key, value) in [
        (FormatScope::Selection, "page_direction", "horizontal"),
        (FormatScope::Scope, "color", "red"),
    ] {
        let source = "before\n\n本文";
        let r = selected(source, "本文");
        let (once, r1) = edit(source, r, FormatAction::Set, scope, &[(key, value)], &[]);
        let (again, r2) = edit(&once, r1, FormatAction::Set, scope, &[(key, value)], &[]);
        assert_eq!(once, again);
        let (cleared, r3) = edit(&again, r2, FormatAction::Clear, scope, &[], &[key]);
        assert_eq!(source, cleared);
        assert_eq!(r, r3);
    }
}

#[test]
fn wrap_shortcut_places_cursor_inside_each_inserted_marker() {
    let source = "# **先頭**\r\n\r\n末尾";
    let ranges = [selected(source, "**先頭**"), selected(source, "末尾")];
    let output = FormatDocument::new(source.into())
        .edit(
            &ranges,
            0,
            FormatAction::Wrap,
            FormatScope::Auto,
            Values::new(),
            Vec::new(),
        )
        .unwrap();
    let result = apply(source, &output);
    let doc = FormatDocument::new(result.clone());
    for r in output.ranges {
        assert_eq!(r.anchor, r.head);
        assert!(
            result[..doc.byte(r.head).unwrap()].ends_with("<!-- kmark { "),
            "{result}"
        );
    }
}

#[test]
fn migration_preserves_canonical_align_in_presets_and_invalid_inline_align() {
    let source =
        "<!-- k align:right -->\n<!-- k define:s -->\n段落<!-- k { align:left -->語<!-- } -->";
    let (result, _) = edit(
        source,
        selected(source, "語"),
        FormatAction::Migrate,
        FormatScope::Auto,
        &[],
        &[],
    );
    assert_eq!(result, source);
    let input = "<!-- k { define:invalid underline:true -->\n内容\n<!-- } -->";
    let state = FormatDocument::new(input.into())
        .inspect(&[selected(input, "内容")], 0)
        .unwrap();
    assert!(state.presets.is_empty());
    assert_eq!(state.params["underline"].value.as_deref(), Some("true"));
}

#[test]
fn document_page_edits_are_persistent_without_braces_and_reuse_the_first_directive() {
    for scope in [FormatScope::Auto, FormatScope::Document] {
        let s = "<!-- k { color:blue -->\r\n本文😀\r\n<!-- k } -->\r\n";
        let (changed, position) = edit(
            s,
            selected(s, "本文😀"),
            FormatAction::Set,
            scope,
            &[("page_margin", "15mm")],
            &[],
        );
        assert_eq!(
            changed,
            format!("<!-- kmark page_margin:15mm -->\r\n\r\n{s}")
        );
        assert_eq!(position, selected(&changed, "本文😀"));
        let (updated, position) = edit(
            &changed,
            position,
            FormatAction::Set,
            FormatScope::Document,
            &[("page_margin", "8mm")],
            &[],
        );
        assert_eq!(updated, changed.replace("15mm", "8mm"));
        assert_eq!(position, selected(&updated, "本文😀"));
        let extended = format!("{updated}\r\n<!-- --- -->\r\n追記");
        let state = FormatDocument::new(extended.clone())
            .inspect(&[selected(&extended, "追記")], 0)
            .unwrap();
        assert_eq!(state.params["page_margin"].value.as_deref(), Some("8mm"));
        assert_eq!(state.params["color"].source, "default");
    }
}

#[test]
fn document_page_unwraps_only_the_outer_page_scope() {
    for suffix in ["", "\n", "\n\n"] {
        let inner = "<!-- k { color:red -->\n本文\n<!-- k } -->";
        let s = format!("<!-- k {{ page(margin:9mm size:A4) -->\n{inner}\n<!-- k }} -->{suffix}");
        let (result, pos) = edit(
            &s,
            selected(&s, "本文"),
            FormatAction::Set,
            FormatScope::Document,
            &[("page_margin", "15mm")],
            &[],
        );
        assert_eq!(
            result,
            format!("<!-- k page(margin:15mm size:A4) -->\n\n{inner}{suffix}")
        );
        assert_eq!(pos, selected(&result, "本文"));
    }
}

#[test]
fn document_page_separates_the_requested_field_from_a_mixed_outer_scope() {
    let s = "<!-- k { page_margin:9mm page_size:A4 layout:row -->\n本文\n\n次\n<!-- k } -->";
    let (result, pos) = edit(
        s,
        selected(s, "本文"),
        FormatAction::Set,
        FormatScope::Document,
        &[("page_margin", "15mm")],
        &[],
    );
    assert_eq!(
        result,
        format!(
            "<!-- kmark page_margin:15mm -->\n\n{}",
            s.replace(" page_margin:9mm", "")
        )
    );
    assert_eq!(pos, selected(&result, "本文"));
}

#[test]
fn document_page_keeps_the_scope_of_a_previous_chained_style() {
    let s = "<!-- k color:red -->\n<!-- k { page_margin:9mm -->\n本文\n\n次\n<!-- k } -->";
    let (result, pos) = edit(
        s,
        selected(s, "本文"),
        FormatAction::Set,
        FormatScope::Document,
        &[("page_margin", "15mm")],
        &[],
    );
    assert_eq!(pos, selected(&result, "本文"));
    assert!(!result.contains("9mm"));
    let state = FormatDocument::new(result.clone())
        .inspect(&[selected(&result, "次")], 0)
        .unwrap();
    assert_eq!(
        state.params["color"].value.as_deref(),
        Some("red"),
        "{result}"
    );
    assert_eq!(state.params["page_margin"].value.as_deref(), Some("15mm"));
}

#[test]
fn document_page_preserves_annotations_when_an_existing_value_is_reapplied() {
    let s = "<!-- k /* open */ { page_margin:15mm -->\n本文\n<!-- k } /* close */ -->";
    let (result, pos) = edit(
        s,
        selected(s, "本文"),
        FormatAction::Set,
        FormatScope::Document,
        &[("page_margin", "15mm")],
        &[],
    );
    assert_eq!(pos, selected(&result, "本文"));
    assert!(result.contains("/* open */") && result.contains("/* close */"));
    assert!(!result.contains(['{', '}']), "{result}");
}

#[test]
fn default_document_page_updates_later_overrides_but_keeps_other_fields() {
    let s = "本文\n<!-- k { page_font_size:9pt page_margin:8mm -->\n次\n<!-- k } -->";
    let (result, pos) = edit(
        s,
        selected(s, "本文"),
        FormatAction::Set,
        FormatScope::Auto,
        &[("page_font_size", "14pt")],
        &[],
    );
    assert_eq!(
        result,
        format!(
            "<!-- kmark page_font_size:14pt -->\n\n{}",
            s.replace("9pt", "14pt")
        )
    );
    assert_eq!(pos, selected(&result, "本文"));
}

#[test]
fn explicit_page_command_overrides_internal_settings_without_changing_following_pages() {
    let s = "A\n\n<!-- k page_direction:horizontal page_margin:8mm -->\nB\n\nC";
    for scope in [FormatScope::Document, FormatScope::Selection] {
        let (result, r) = edit(
            s,
            selected(s, "B"),
            FormatAction::Set,
            scope,
            &[("page_direction", "vertical")],
            &[],
        );
        assert_eq!(r, selected(&result, "B"));
        let doc = FormatDocument::new(result.clone());
        for ch in ["B", "C"] {
            let state = doc.inspect(&[selected(&result, ch)], 0).unwrap();
            let expected = if ch == "C" && scope == FormatScope::Selection {
                "horizontal"
            } else {
                "vertical"
            };
            assert_eq!(
                state.params["page_direction"].value.as_deref(),
                Some(expected),
                "{result}"
            );
            assert_eq!(
                state.params["page_margin"].value.as_deref(),
                Some("8mm"),
                "{result}"
            );
        }
        let preview = super::super::render_markdown_preview(&result);
        let expected = if scope == FormatScope::Selection {
            "297mm"
        } else {
            "210mm"
        };
        assert_eq!(
            preview.pages.last().unwrap().page_style.width.value,
            expected,
            "{result}"
        );
    }
}

#[test]
fn clear_full_direct_paragraph_preserves_outer_style_and_unrelated_keys() {
    let s = "<!-- k { underline:true -->\n<!-- k underline:false align:center -->\n**本文**\n<!-- } -->";
    let (result, r) = edit(
        s,
        selected(s, "本文"),
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &[],
    );
    assert_eq!(result, s.replace(" underline:false", "").replace("**", ""));
    assert_eq!(r, selected(&result, "本文"));
    let state = FormatDocument::new(result).inspect(&[r], 0).unwrap();
    assert_eq!(state.params["underline"].value.as_deref(), Some("true"));
    assert_eq!(state.params["font_weight"].source, "default");
}

#[test]
fn incomplete_inline_directive_after_media_never_indexes_backwards() {
    let s = " 😀`~~~![](img.png)-->段落   ![](img.png)\r\n<!-- k use:test -->\t <!-- k define:test color:red --><!-- k { \t";
    let doc = FormatDocument::new(s.into());
    let range = FormatRange {
        anchor: 79,
        head: 46,
    };
    let result = doc.inspect(&[range], 0).unwrap();
    assert_eq!(result.params["use"].source, "default");
    assert!(doc.layers.iter().all(|l| l.range.start <= l.range.end));
}

#[test]
fn hierarchy_edit_preserves_unrelated_comments_nesting_and_utf16_selection() {
    let s = "<!-- kmark\r\n  page(\r\n    margin:15mm(top:10mm /* bottom:30mm */)\r\n    // header:false\r\n    header:true(left:\"😀\")\r\n  )\r\n-->\r\n本文";
    let r = selected(s, "本文");
    let inspect = FormatDocument::new(s.into()).inspect(&[r], 0).unwrap();
    assert_eq!(
        inspect.params["page_margin_top"].value.as_deref(),
        Some("10mm")
    );
    assert_eq!(inspect.params["page_margin_bottom"].source, "parent");
    assert_eq!(
        inspect.params["page_margin_bottom"].value.as_deref(),
        Some("15mm")
    );
    let (changed, pos) = edit(
        s,
        r,
        FormatAction::Set,
        FormatScope::Auto,
        &[("page_margin_top", "8mm")],
        &[],
    );
    assert_eq!(changed, s.replace("top:10mm", "top:8mm"));
    assert_eq!(pos, selected(&changed, "本文"));
    let (extended, pos) = edit(
        &changed,
        pos,
        FormatAction::Set,
        FormatScope::Auto,
        &[("page_margin_right", "4mm")],
        &[],
    );
    assert!(
        extended.contains("right:4mm") && !extended.contains("page_margin_right"),
        "{extended}"
    );
    let (removed, pos) = edit(
        &extended,
        pos,
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &["page_margin"],
    );
    assert!(
        removed.contains("margin(top:8mm") && removed.contains("/* bottom:30mm */"),
        "{removed}"
    );
    assert_eq!(pos, selected(&removed, "本文"));
}

#[test]
fn group_edits_preserve_parent_and_inline_source() {
    let s = "<!-- k page(margin:12mm(top:4mm)) -->\nX";
    let (result, pos) = edit(
        s,
        selected(s, "X"),
        FormatAction::Clear,
        FormatScope::Auto,
        &[],
        &["page_margin_top"],
    );
    assert_eq!(result, "<!-- k page(margin:12mm) -->\nX");
    assert_eq!(pos, selected(&result, "X"));
    let (inserted, _) = edit(
        &result,
        pos,
        FormatAction::Set,
        FormatScope::Auto,
        &[("page_margin_top", "1mm")],
        &[],
    );
    assert_eq!(inserted, "<!-- k page(margin:12mm(top:1mm)) -->\nX");
    let s = "A<!-- k { font(size:12pt weight:bold) -->文字<!-- } -->B";
    let (inline, pos) = edit(
        s,
        selected(s, "文字"),
        FormatAction::Set,
        FormatScope::Auto,
        &[("font_weight", "normal")],
        &[],
    );
    assert_eq!(inline, s.replace("weight:bold", "weight:normal"));
    assert_eq!(pos, selected(&inline, "文字"));
}

#[test]
fn multiline_chain_and_definition_retain_scope_boundaries() {
    let s="<!-- k\n font(size:12pt weight:bold)\n-->\n<!-- k define:main -->\n<!-- k use:main -->\n<!-- k\n color:red\n-->\n本文\n\n外";
    let r = selected(s, "本文");
    let doc = FormatDocument::new(s.into());
    let state = doc.inspect(&[r], 0).unwrap();
    assert_eq!(state.params["font_weight"].value.as_deref(), Some("bold"));
    assert_eq!(state.params["color"].value.as_deref(), Some("red"));
    assert_ne!(
        doc.inspect(&[selected(s, "外")], 0).unwrap().params["color"]
            .value
            .as_deref(),
        Some("red")
    );
    let (result, after) = edit(
        s,
        r,
        FormatAction::Set,
        FormatScope::Block,
        &[("color", "blue")],
        &[],
    );
    assert_eq!(result, s.replace("color:red", "color:blue"));
    assert_eq!(after, selected(&result, "本文"));
}

#[test]
fn inspector_resolves_children_with_their_parent_defaults_and_comments() {
    let s = "<!-- kmark page(margin:15mm(top:10mm)) -->\n本文";
    let state = FormatDocument::new(s.into())
        .inspect(&[selected(s, "本文")], 0)
        .unwrap();
    assert_eq!(
        state.params["page_margin_top"].value.as_deref(),
        Some("10mm")
    );
    assert_eq!(
        state.params["page_margin_bottom"].value.as_deref(),
        Some("15mm")
    );
    assert_eq!(state.params["page_margin_bottom"].source, "parent");
    let s = "<!-- kmark table(cell(padding:1px /* 縦 */ 2px(x:3px))) -->\n| A |\n| - |\n| B |";
    let state = FormatDocument::new(s.into())
        .inspect(&[selected(s, "B")], 0)
        .unwrap();
    assert_eq!(
        state.params["table_cell_padding_y"].value.as_deref(),
        Some("1px")
    );
    assert_eq!(
        state.params["table_cell_padding_x"].value.as_deref(),
        Some("3px")
    );
    let (edited, pos) = edit(
        s,
        selected(s, "B"),
        FormatAction::Set,
        FormatScope::Block,
        &[("table_cell_padding", "4px")],
        &[],
    );
    assert!(
        edited.contains("/* 縦 */") && edited.contains("x:3px"),
        "{edited}"
    );
    let state = FormatDocument::new(edited).inspect(&[pos], 0).unwrap();
    assert_eq!(
        state.params["table_cell_padding_y"].value.as_deref(),
        Some("4px")
    );
}

#[test]
fn updating_multiline_group_reuses_indent_and_keeps_disabled_scope() {
    let s = "<!-- kmark\n  font(size:11pt)\n-->\n本文";
    let (result, _) = edit(
        s,
        selected(s, "本文"),
        FormatAction::Set,
        FormatScope::Block,
        &[("color", "red")],
        &[],
    );
    assert_eq!(result, s.replace("\n-->", "\n  color:red\n-->"));
    let s = "<!-- kmark // 保存対象\n  { font(weight:bold)\n-->\n本文\n<!-- k } // おわり -->";
    let (result, _) = edit(
        s,
        selected(s, "本文"),
        FormatAction::Clear,
        FormatScope::Scope,
        &[],
        &["font_weight"],
    );
    assert!(
        result.contains("// 保存対象") && result.contains("// おわり"),
        "{result}"
    );
}

#[test]
fn a_preset_on_a_nested_layout_keeps_the_ratio_and_styles_the_outer_block() {
    let source = "<!-- k define:pair width:120px color:red ratio:2:3 -->\n\n<!-- k use:pair -->\n<!-- k { -->\nA\n\nB\n<!-- } -->\nCaption";
    let doc = FormatDocument::new(source.into());
    let child = doc.inspect(&[selected(source, "A")], 0).unwrap();
    assert_eq!(child.ratio_layout.value.as_deref(), Some("2:3"));
    assert_eq!(child.ratio_layout.count, 2);
    assert_eq!(child.ratio_layout.source, "preset");
    let caption = doc.inspect(&[selected(source, "Caption")], 0).unwrap();
    assert_eq!(caption.params["width"].value.as_deref(), Some("120px"));
    assert_eq!(caption.params["color"].value.as_deref(), Some("red"));
    assert_eq!(caption.ratio_layout.value, None);
    let html = crate::render_markdown_preview(source).html;
    assert_eq!(html.matches("width:120px").count(), 1);
    assert!(html.contains("data-kmark-tracks=\"2:3\""));
}
