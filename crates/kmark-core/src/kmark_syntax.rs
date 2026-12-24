//! Parse one kMark directive without rewriting the editor's source.
//! Ranges use UTF-8 bytes. The Web adapter converts them to CodeMirror's UTF-16.
use crate::kmark_param_schema::is_kmark_group;
use std::ops::Range;

#[derive(Debug)]
pub struct DirectiveNode {
    pub key: String,
    pub name: Range<usize>,
    pub value: Option<Range<usize>>,
    pub parent: Option<usize>,
    pub open: Option<usize>,
    pub close: Option<usize>,
    pub end: usize,
}

#[derive(Debug)]
pub struct SyntaxComment {
    pub span: Range<usize>,
    pub closed: bool,
}

#[derive(Debug)]
pub struct SyntaxError {
    pub span: Range<usize>,
    pub message: &'static str,
}

#[derive(Debug, Default)]
pub struct DirectiveSyntax {
    pub nodes: Vec<DirectiveNode>,
    pub comments: Vec<SyntaxComment>,
    pub errors: Vec<SyntaxError>,
}

fn quote_end(bytes: &[u8], start: usize) -> Option<usize> {
    let mut i = start + 1;
    while i < bytes.len() {
        match bytes[i] {
            b'\\' => i += 2,
            c if c == bytes[start] => return Some(i + 1),
            _ => i += 1,
        }
    }
    None
}

fn comments(text: &str) -> Vec<SyntaxComment> {
    let b = text.as_bytes();
    let mut i = 0;
    let mut out = vec![];
    while i < b.len() {
        let start = i;
        match b[i] {
            b'\'' | b'"' => {
                i = quote_end(b, i).unwrap_or(b.len());
            }
            b'/' if b.get(i + 1) == Some(&b'*') => {
                let mut depth = 1;
                i += 2;
                while i < b.len() && depth != 0 {
                    if matches!(b[i], b'\'' | b'"') && i > 0 && b[i - 1] == b':' {
                        i = quote_end(b, i).unwrap_or(i + 1);
                    } else if b[i..].starts_with(b"/*") {
                        depth += 1;
                        i += 2;
                    } else if b[i..].starts_with(b"*/") {
                        depth -= 1;
                        i += 2;
                    } else {
                        i += 1;
                    }
                }
                out.push(SyntaxComment {
                    span: start..i,
                    closed: depth == 0,
                });
            }
            b'/' if b.get(i + 1) == Some(&b'/')
                && (i == 0
                    || b[i - 1].is_ascii_whitespace()
                    || matches!(b[i - 1], b'(' | b')' | b'{')) =>
            {
                i += 2;
                while i < b.len() && !matches!(b[i], b'\r' | b'\n') {
                    i += 1;
                }
                out.push(SyntaxComment {
                    span: start..i,
                    closed: true,
                });
            }
            _ => i += 1,
        }
    }
    out
}

fn masked(input: &str, comments: &[SyntaxComment]) -> String {
    let mut bytes = input.as_bytes().to_vec();
    for c in comments {
        for byte in &mut bytes[c.span.clone()] {
            if !matches!(*byte, b'\n' | b'\r') {
                *byte = b' ';
            }
        }
    }
    String::from_utf8(bytes).expect("only entire comment characters replaced")
}

pub(crate) fn mask_comments(input: &str) -> String {
    masked(input, &comments(input))
}

fn is_name(c: u8) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-')
}
fn name_end(b: &[u8], mut i: usize) -> usize {
    while i < b.len() && is_name(b[i]) {
        i += 1;
    }
    i
}

fn starts_field(text: &str, i: usize) -> bool {
    let b = text.as_bytes();
    if !b
        .get(i)
        .is_some_and(|c| c.is_ascii_alphabetic() || *c == b'_' || b[i..].starts_with(b"3d"))
    {
        return false;
    }
    let end = name_end(b, i);
    match b.get(end) {
        Some(b':') => !b[end..].starts_with(b"://"),
        Some(b'(') => !matches!(&text[i..end], "rgb" | "rgba" | "var"),
        _ => false,
    }
}

impl DirectiveSyntax {
    fn issue(&mut self, span: Range<usize>, message: &'static str) {
        self.errors.push(SyntaxError { span, message });
    }

    fn value_at(&mut self, text: &str, mut i: usize, group: bool) -> Range<usize> {
        let b = text.as_bytes();
        let after_colon = i;
        while i < b.len() && matches!(b[i], b' ' | b'\t') {
            i += 1;
        }
        if i != after_colon && starts_field(text, i) {
            return after_colon..after_colon;
        }
        let start = i;
        let mut end = i;
        let mut parens = 0;
        while i < b.len() {
            match b[i] {
                b'\'' | b'"' => {
                    if let Some(to) = quote_end(b, i) {
                        i = to;
                    } else {
                        self.issue(i..text.len(), "閉じ引用符が必要");
                        return start..text.len();
                    }
                }
                b'(' if parens == 0
                    && group
                    && (i == start || !matches!(&text[start..i], "var" | "rgb" | "rgba"))
                    && (i + 1 == b.len()
                        || b[i + 1].is_ascii_whitespace()
                        || b[i + 1] == b')'
                        || !b[i + 1].is_ascii_digit()
                        || b.get(name_end(b, i + 1)) == Some(&b':')) =>
                {
                    break
                }
                b'(' => {
                    parens += 1;
                    i += 1;
                }
                b')' if parens == 0 => break,
                b')' => {
                    parens -= 1;
                    i += 1;
                }
                b'\n' | b'\r' if parens == 0 => break,
                c if c.is_ascii_whitespace() && parens == 0 => {
                    i += 1;
                    while i < b.len() && matches!(b[i], b' ' | b'\t') {
                        i += 1;
                    }
                    if matches!(b.get(i), None | Some(b')' | b'}' | b'\r' | b'\n'))
                        || starts_field(text, i)
                    {
                        break;
                    }
                    continue;
                }
                _ => i += 1,
            }
            end = i;
        }
        if parens != 0 {
            self.issue(start..end, "値の閉じ括弧が必要");
        }
        if start == end {
            after_colon..after_colon
        } else {
            start..end
        }
    }

    // Iterative traversal keeps malformed deep input off the call stack.
    fn scan(&mut self, text: &str) {
        let b = text.as_bytes();
        let mut stack = Vec::<usize>::new();
        let mut i = 0;
        while i < b.len() {
            match b[i] {
                b')' => {
                    if let Some(index) = stack.pop() {
                        let group = &mut self.nodes[index];
                        group.close = Some(i);
                        group.end = i + 1;
                    } else {
                        self.issue(i..i + 1, "対応する開き括弧がない");
                    }
                    i += 1;
                }
                c if is_name(c) => {
                    let begin = i;
                    i = name_end(b, i);
                    let name = begin..i;
                    let parent = stack.last().copied();
                    let key = match parent {
                        Some(id) if self.nodes[id].key.len() < 128 => {
                            format!("{}_{}", self.nodes[id].key, &text[name.clone()])
                        }
                        Some(_) => String::new(),
                        None => text[name.clone()].to_owned(),
                    };
                    let value = if b.get(i) == Some(&b':') {
                        let span = self.value_at(text, i + 1, is_kmark_group(&key));
                        i = span.end;
                        Some(span)
                    } else {
                        None
                    };
                    let open = (b.get(i) == Some(&b'(')).then_some(i);
                    if open.is_some() {
                        stack.push(self.nodes.len());
                        i += 1;
                    }
                    self.nodes.push(DirectiveNode {
                        key,
                        name,
                        value,
                        parent,
                        open,
                        close: None,
                        end: if open.is_some() { b.len() } else { i },
                    });
                }
                b'(' => {
                    self.issue(i..i + 1, "グループ名が必要");
                    i += 1;
                }
                _ => i += 1,
            }
        }
        for id in stack {
            let at = self.nodes[id].open.unwrap();
            self.issue(at..at + 1, "閉じ括弧が必要");
        }
    }

    /// Source byte ranges of active, fully qualified settings. Used by
    /// document packaging to rewrite a resource without flattening groups.
    pub fn value_ranges<'a>(
        &'a self,
        input: &'a str,
        key: &'a str,
    ) -> impl Iterator<Item = Range<usize>> + 'a {
        self.active(input)
            .filter(move |(node, _)| node.key == key)
            .filter_map(|(node, _)| node.value.clone())
    }

    /// Retain source order. A group in progress is available to completion
    /// without leaking its settings into the rendered page.
    pub(crate) fn active<'a>(
        &'a self,
        input: &'a str,
    ) -> impl Iterator<Item = (&'a DirectiveNode, &'a str)> {
        let mut skip_to = 0;
        self.nodes.iter().filter_map(move |n| {
            if n.name.start < skip_to {
                return None;
            }
            if n.open.is_some() && (n.close.is_none() || !is_kmark_group(&n.key)) {
                skip_to = n.end;
                return None;
            }
            let value = n.value.clone()?;
            let raw = &input[value.clone()];
            if n.parent.is_some()
                && crate::kmark_param_schema::param_spec(&n.key).is_none_or(|s| s.name != n.key)
            {
                return None;
            }
            if raw.starts_with(['\'', '"']) && quote_end(raw.as_bytes(), 0).is_none() {
                return None;
            }
            Some((n, raw))
        })
    }
}

pub fn parse_kmark_directive(input: &str) -> DirectiveSyntax {
    let mut parsed = DirectiveSyntax::default();
    if input.contains('/') {
        parsed.comments = comments(input);
        if let Some(last) = parsed.comments.last().filter(|c| !c.closed) {
            parsed.issue(last.span.clone(), "コメントの末尾に */ が必要");
        }
    }
    if parsed.comments.is_empty() {
        parsed.scan(input);
    } else {
        parsed.scan(&masked(input, &parsed.comments));
    }
    parsed
}

// A comment between two components of a box value behaves as whitespace.
// Keep quoted text such as "A   /* literal */" byte for byte.
pub(crate) fn decoded_spacing(raw: &str) -> std::borrow::Cow<'_, str> {
    if raw.contains("/*") && !raw.starts_with(['\'', '"']) {
        std::borrow::Cow::Owned(
            mask_comments(raw)
                .split_ascii_whitespace()
                .collect::<Vec<_>>()
                .join(" "),
        )
    } else {
        std::borrow::Cow::Borrowed(raw)
    }
}

pub(crate) fn pairs(input: &str) -> Vec<(String, String)> {
    let syntax = parse_kmark_directive(input);
    syntax
        .active(input)
        .map(|(node, raw)| (node.key.clone(), decoded_spacing(raw).into_owned()))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn check(src: &str, want: &[(&str, &str)]) {
        assert_eq!(
            pairs(src),
            want.iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect::<Vec<_>>(),
            "{src}"
        );
    }
    #[test]
    fn ratio_is_a_standalone_key_only() {
        check(
            "layout:col ratio:1: 80px: 2",
            &[("layout", "col"), ("ratio", "1: 80px: 2")],
        );
        check("ratio:1, /* disabled */ 2", &[("ratio", "1, 2")]);
        check("ratio:1: /* disabled */ 2", &[("ratio", "1: 2")]);
        check(
            "layout:col(ratio:1:2) gap:4px",
            &[("layout", "col"), ("gap", "4px")],
        );
        for source in ["layout(ratio:1:2)", "table(ratio:1:2)", "font(ratio:1:2)"] {
            check(source, &[]);
        }
        check("table(ratio:1:2 fit:page)", &[("table_fit", "page")]);
    }

    #[test]
    fn layout_placement_works_alongside_retired_ratio_and_block_keys() {
        let source = "layout:row(align:left ratio:1:2 valign:top) block(align:right valign:bottom background:red)";
        let tree = parse_kmark_directive(source);
        for key in [
            "layout_align",
            "layout_valign",
            "layout_ratio",
            "block_align",
            "block_valign",
        ] {
            assert!(tree.nodes.iter().any(|node| node.key == key));
        }
        check(
            source,
            &[
                ("layout", "row"),
                ("layout_align", "left"),
                ("layout_valign", "top"),
                ("block_background", "red"),
            ],
        );
        check(
            "layout(align:right valign:bottom) ratio:1:2",
            &[
                ("layout_align", "right"),
                ("layout_valign", "bottom"),
                ("ratio", "1:2"),
            ],
        );
    }

    #[test]
    fn markup_flattens_without_losing_order_or_compound_values() {
        check(" { page(size:16:9 margin:15mm(top:10mm) header:true(font(size:10pt) left:\"{page} / {total}\"))\r\n3d(camera(position:1, 2, 3)) padding:1px 2px color:rgb(10, 20, 30)",&[
            ("page_size","16:9"),("page_margin","15mm"),("page_margin_top","10mm"),
            ("page_header","true"),("page_header_font_size","10pt"),("page_header_left","\"{page} / {total}\""),
            ("3d_camera_position","1, 2, 3"),("padding","1px 2px"),("color","rgb(10, 20, 30)")]);
    }
    #[test]
    fn comments_preserve_strings_urls_and_offsets() {
        let src="font(size:11pt /* 日本語 /*nested*/ weight:bold */) // test\r\nvideo_poster:https://a/b.png page_header_left:\"//😀/*x*/\"";
        check(
            src,
            &[
                ("font_size", "11pt"),
                ("video_poster", "https://a/b.png"),
                ("page_header_left", "\"//😀/*x*/\""),
            ],
        );
        let syntax = parse_kmark_directive(src);
        assert_eq!(syntax.comments.len(), 2);
        assert_eq!(&src[syntax.nodes[2].name.clone()], "video_poster");
        assert_eq!(mask_comments(src).len(), src.len());
    }
    #[test]
    fn partial_input_retains_ranges_without_executing_unclosed_group() {
        let s = "color:red page(margin:5mm(top:";
        check(s, &[("color", "red")]);
        let syntax = parse_kmark_directive(s);
        assert_eq!(syntax.errors.len(), 2);
        assert_eq!(syntax.nodes[3].value, Some(s.len()..s.len()));
        assert_eq!(syntax.nodes[3].parent, Some(2));
        assert_eq!(syntax.nodes[1].end, s.len());
    }
}
