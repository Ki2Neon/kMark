//! Editor-only source ranges. Convert byte positions once per directive.
use kmark_core::parse_kmark_directive;
use serde_json::{json, Value};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn kmark_parse_directive_json(body: &str) -> String {
    let tree = parse_kmark_directive(body);
    let mut positions = Vec::new();
    if !body.is_ascii() {
        let mut pos = 0;
        positions.resize(body.len() + 1, 0usize);
        for (byte, ch) in body.char_indices() {
            positions[byte] = pos;
            pos += ch.len_utf16();
        }
        positions[body.len()] = pos;
    }
    let at = |i: usize| positions.get(i).copied().unwrap_or(i);
    let nodes:Vec<_>=tree.nodes.into_iter().map(|n|{
        let mut node=json!({"key":n.key,"nameStart":at(n.name.start),"nameEnd":at(n.name.end),"end":at(n.end)});
        if let Some(v)=n.value {
            node["valueStart"]=Value::from(at(v.start));
            node["valueEnd"]=Value::from(at(v.end));
        }
        if let Some(i)=n.open{node["open"]=Value::from(at(i));}
        if let Some(i)=n.close{node["close"]=Value::from(at(i));}
        if let Some(i)=n.parent{node["parent"]=Value::from(i);}
        node
    }).collect();
    let comments: Vec<_> = tree
        .comments
        .iter()
        .map(|c| {
            json!({
                "start":at(c.span.start),"end":at(c.span.end),"closed":c.closed
            })
        })
        .collect();
    let errors: Vec<_> = tree
        .errors
        .iter()
        .map(|e| {
            json!({
                "start":at(e.span.start),"end":at(e.span.end),"message":e.message
            })
        })
        .collect();
    json!({"nodes":nodes,"comments":comments,"errors":errors}).to_string()
}

#[test]
fn ranges_are_utf16_including_parent_values_and_comments() {
    let text = "/*😀*/ page(margin:15mm(top:10mm))";
    let result: Value = serde_json::from_str(&kmark_parse_directive_json(text)).unwrap();
    assert_eq!(result["comments"][0]["end"], 6);
    assert_eq!(
        result["nodes"][1]["valueStart"],
        "/*😀*/ page(margin:".encode_utf16().count()
    );
    assert_eq!(result["nodes"][2]["key"], "page_margin_top");
    assert_eq!(result["nodes"][2]["parent"], 1);
    assert!(result["nodes"][2].get("open").is_none());
}
