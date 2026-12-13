//! Web editor adapter. The core owns the parser, formatting rules and selection mapping.
use kmark_core::{FormatAction, FormatDocument, FormatRange, FormatScope};
use serde::Deserialize;
use serde_json::json;
use std::collections::BTreeMap;
use wasm_bindgen::prelude::*;

#[derive(Deserialize)]
struct Selection {
    anchor: usize,
    head: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Request {
    ranges: Vec<Selection>,
    main_index: usize,
    action: Option<String>,
    scope: Option<String>,
    #[serde(default)]
    values: BTreeMap<String, String>,
    #[serde(default)]
    keys: Vec<String>,
    #[serde(default)]
    columns: Vec<Option<usize>>,
    insert: Option<String>,
}

fn ratio_target(target: &kmark_core::RatioTarget) -> serde_json::Value {
    json!({"value":target.value,"count":target.count,"source":target.source,
        "direction":target.direction,"wrap":target.wrap})
}

#[wasm_bindgen]
pub struct WebKmarkFormat(FormatDocument);

#[wasm_bindgen]
impl WebKmarkFormat {
    #[wasm_bindgen(constructor)]
    pub fn new(markdown: String) -> Self {
        Self(FormatDocument::new(markdown))
    }

    pub fn with_syntax(markdown: String, underline: bool, double: bool) -> Self {
        Self(FormatDocument::new_with_syntax(
            markdown,
            kmark_core::MarkdownSyntax::new(underline, double),
        ))
    }

    pub fn legacy_italic_count(&self) -> usize {
        self.0.legacy_italic_count()
    }

    pub fn emphasis_spans_json(&self) -> String {
        super::stringify(&self.0.emphasis_spans())
    }

    pub fn query(&self, request: &str) -> Result<String, JsValue> {
        self.query_json(request).map_err(|e| JsValue::from_str(&e))
    }
}

impl WebKmarkFormat {
    fn query_json(&self, request: &str) -> Result<String, String> {
        let req: Request = serde_json::from_str(request).map_err(|e| e.to_string())?;
        let ranges: Vec<_> = req
            .ranges
            .into_iter()
            .map(|s| FormatRange {
                anchor: s.anchor,
                head: s.head,
            })
            .collect();
        let main = req.main_index;
        let action = match req.action.as_deref() {
            None => {
                let result = self.0.inspect(&ranges, main)?;
                let params: BTreeMap<_,_>=result.params.iter().map(|(key,p)| (*key,json!({
                    "value":p.value,"source":p.source,"mixed":p.mixed,"applicable":p.applicable
                }))).collect();
                return Ok(json!({"target":result.target,"targets":result.targets,"params":params,
                    "ratioTable":result.ratio_table.as_ref().map(ratio_target),
                    "ratioLayout":ratio_target(&result.ratio_layout),
                    "presets":result.presets,"hasPageScope":result.has_page_scope,"protected":result.protected,
                    "canType": result.can_type}).to_string());
            }
            Some("ratioWarnings") => {
                let warnings: Vec<_> = self.0.ratio_warnings().iter().map(|w|
                    json!({"start":w.start,"end":w.end,"expected":w.expected,"actual":w.actual})
                ).collect();
                return Ok(serde_json::Value::Array(warnings).to_string());
            }
            Some("set" | "tableColumns") => FormatAction::Set,
            Some("toggle") => FormatAction::Toggle,
            Some("clear") => FormatAction::Clear,
            Some("migrate") => FormatAction::Migrate,
            Some("migrateItalic") => FormatAction::MigrateItalic,
            Some("wrap") => FormatAction::Wrap,
            Some("insert") => FormatAction::Insert(req.insert.ok_or("missing_insert")?),
            _ => return Err("unknown_action".into()),
        };
        let scope = match req.scope.as_deref().unwrap_or("auto") {
            "auto" => FormatScope::Auto,
            "inline" => FormatScope::Inline,
            "block" => FormatScope::Block,
            "scope" => FormatScope::Scope,
            "page" => FormatScope::Page,
            "document" => FormatScope::Document,
            "section" => FormatScope::Section,
            "selection" => FormatScope::Selection,
            _ => return Err("unknown_scope".into()),
        };
        let result = if req.action.as_deref() == Some("tableColumns") {
            self.0.edit_table_columns(&ranges, main, &req.columns)
        } else {
            self.0
                .edit(&ranges, main, action, scope, req.values, req.keys)
        };
        let (changes, selection, error) = match result {
            Ok(edit) => (edit.changes, edit.ranges, None),
            Err(reason) => (vec![], ranges, Some(reason)),
        };
        let changes: Vec<_> = changes
            .iter()
            .map(|c| json!({"from":c.from,"to":c.to,"insert":c.insert}))
            .collect();
        let ranges: Vec<_> = selection
            .iter()
            .map(|s| json!({"anchor":s.anchor,"head":s.head}))
            .collect();
        Ok(json!({"changes":changes,"ranges":ranges,"mainIndex":main,"error":error}).to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn state_and_edit_are_utf16_addressed() {
        let index = WebKmarkFormat::new("😀**word**".into());
        let input = json!({"ranges":[{"anchor":4,"head":8}],"mainIndex":0});
        let state = index.query_json(&input.to_string()).unwrap();
        let state: serde_json::Value = serde_json::from_str(&state).unwrap();
        assert_eq!(state["params"]["font_weight"]["value"], "bold");
        let mut edit = input;
        edit["action"] = json!("toggle");
        edit["keys"] = json!(["font_weight"]);
        let output = index.query_json(&edit.to_string()).unwrap();
        let output: serde_json::Value = serde_json::from_str(&output).unwrap();
        assert_eq!(output["ranges"], json!([{"anchor":2,"head":6}]));
        let mut text: Vec<u16> = "😀**word**".encode_utf16().collect();
        for c in output["changes"].as_array().unwrap().iter().rev() {
            let offset = |key: &str| c[key].as_u64().unwrap() as usize;
            text.splice(
                offset("from")..offset("to"),
                c["insert"].as_str().unwrap().encode_utf16(),
            );
        }
        assert_eq!(String::from_utf16(&text).unwrap(), "😀word");
    }
}
