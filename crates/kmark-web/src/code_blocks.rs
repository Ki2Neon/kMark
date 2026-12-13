//! Translate the immutable Markdown index to the editor's UTF-16 offsets.
use kmark_core::code_blocks::{code_blocks, language_defaults, Indent};
use serde::Serialize;
use wasm_bindgen::prelude::*;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct IndentPayload {
    use_tabs: bool,
    width: usize,
}

impl From<Indent> for IndentPayload {
    fn from(indent: Indent) -> Self {
        Self {
            use_tabs: indent.use_tabs,
            width: indent.width,
        }
    }
}

#[derive(Serialize)]
struct Line {
    from: usize,
    to: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Block<'a> {
    from: usize,
    language: &'a str,
    info_from: usize,
    info_to: usize,
    body_from: usize,
    lines: Vec<Line>,
    body_to: usize,
    to: usize,
    closed: bool,
    fence: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    indent: Option<IndentPayload>,
}

#[wasm_bindgen]
pub fn code_blocks_json(source: &str) -> String {
    // Ranges are walked in source order. No full-document lookup array.
    let (mut byte, mut pos) = (0usize, 0usize);
    let mut at = |offset| {
        pos += source[byte..offset].encode_utf16().count();
        byte = offset;
        pos
    };
    let blocks: Vec<_> = code_blocks(source)
        .into_iter()
        .map(|block| Block {
            from: at(block.source.start),
            language: &source[block.info.clone()],
            info_from: at(block.info.start),
            info_to: at(block.info.end),
            body_from: at(block.body.start),
            lines: block
                .lines
                .into_iter()
                .map(|line| Line {
                    from: at(line.start),
                    to: at(line.end),
                })
                .collect(),
            body_to: at(block.body.end),
            to: at(block.source.end),
            closed: block.closed,
            fence: block.fence,
            indent: block.indent.map(Into::into),
        })
        .collect();
    serde_json::to_string(&blocks).expect("serializable code block offsets")
}

#[wasm_bindgen]
pub fn code_language_defaults_json(language: &str) -> String {
    let defaults = language_defaults(language);
    let mut comments = serde_json::Map::new();
    if let Some(line) = defaults.line_comment {
        comments.insert("line".into(), line.into());
    }
    if let Some((open, close)) = defaults.block_comment {
        comments.insert(
            "block".into(),
            serde_json::json!({ "open": open, "close": close }),
        );
    }
    serde_json::json!({ "indent": IndentPayload::from(defaults.indent), "comments": comments })
        .to_string()
}

#[test]
fn list_ending_with_blank_lines_preserves_monotonic_offsets() {
    let source = "- ```js\n  body\n\nnext";
    let blocks: serde_json::Value = serde_json::from_str(&code_blocks_json(source)).unwrap();
    let blank = source.find("\nnext").unwrap();
    assert_eq!(blocks[0]["to"], blank);
    assert_eq!(blocks[0]["lines"][1]["to"], blank);
}

#[test]
fn utf16_ranges_include_surrogate_pairs_and_preserve_crlf() {
    let source = "😀\r\n> ```  ts title\r\n> x😀\r\n> ```\r\n\r\n    ABC";
    let blocks: serde_json::Value = serde_json::from_str(&code_blocks_json(source)).unwrap();
    let at = |text| source[..source.find(text).unwrap()].encode_utf16().count();
    assert_eq!(blocks[0]["from"], 4);
    assert_eq!(blocks[0]["infoFrom"], at("ts title"));
    assert_eq!(blocks[0]["infoTo"], at(" title"));
    assert_eq!(blocks[0]["bodyFrom"], at("x😀"));
    assert_eq!(blocks[0]["bodyTo"], at("> ```\r"));
    assert_eq!(blocks[0]["lines"][0]["to"], at("x😀") + 3);
    assert_eq!(blocks[1]["to"], source.encode_utf16().count());
    assert_eq!(blocks[1]["bodyFrom"], at("ABC"));
}
