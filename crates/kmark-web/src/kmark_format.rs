//! Web editor adapter. The core owns the parser, formatting rules and selection mapping.
use kmark_contract::HistoryBlockPayload as Block;
use kmark_core::{FormatAction, FormatDocument, FormatRange, FormatScope, MarkdownCommand};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use wasm_bindgen::prelude::*;

#[derive(Deserialize)]
struct Selection {
    anchor: usize,
    head: usize,
}

#[derive(Deserialize)]
struct InsertGrid {
    kind: String,
    rows: usize,
    columns: usize,
    value: Option<String>,
    previous: Option<[usize; 2]>,
}

#[derive(Serialize, Deserialize)]
struct RatioSource {
    anchor: usize,
    table: bool,
    closed: bool,
    value: String,
    // Keep the full u64 identity across JavaScript's number boundary.
    slots: Vec<(Option<usize>, String)>,
}

impl From<kmark_core::RatioSource> for RatioSource {
    fn from(s: kmark_core::RatioSource) -> Self {
        Self {
            anchor: s.anchor,
            table: s.table,
            closed: s.closed,
            value: s.value,
            slots: s
                .slots
                .into_iter()
                .map(|(at, id)| (at, id.to_string()))
                .collect(),
        }
    }
}

impl RatioSource {
    fn into_core(self) -> Result<kmark_core::RatioSource, String> {
        Ok(kmark_core::RatioSource {
            anchor: self.anchor,
            table: self.table,
            closed: self.closed,
            value: self.value,
            slots: self
                .slots
                .into_iter()
                .map(|(at, id)| id.parse().map(|id| (at, id)))
                .collect::<Result<_, _>>()
                .map_err(|_| "invalid_ratio_slot")?,
        })
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Request {
    ranges: Vec<Selection>,
    main_index: usize,
    action: Option<String>,
    decoration: Option<String>,
    scope: Option<String>,
    #[serde(default)]
    values: BTreeMap<String, String>,
    #[serde(default)]
    keys: Vec<String>,
    #[serde(default)]
    columns: Vec<Option<usize>>,
    insert: Option<String>,
    block: Option<Block>,
    grid: Option<InsertGrid>,
    #[serde(default)]
    sources: Vec<RatioSource>,
}

fn ratio_target(target: &kmark_core::RatioTarget) -> serde_json::Value {
    json!({"value":target.value,"count":target.count,"source":target.source,
        "direction":target.direction,"wrap":target.wrap,
        "equalValue":kmark_core::RatioTarget::equal_value(target.count)})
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

    pub fn edit_tables_json(&self) -> String {
        let tables: Vec<_> = self
            .0
            .edit_tables()
            .into_iter()
            .map(|table| {
                let rows: Vec<_> = table
                    .rows
                    .into_iter()
                    .map(|r| (r.line_start, r.first_boundary, r.pipes, r.tabs))
                    .collect();
                (table.columns, rows)
            })
            .collect();
        super::stringify(&tables)
    }

    pub fn query(&self, request: &str) -> Result<String, JsValue> {
        self.query_json(request).map_err(|e| JsValue::from_str(&e))
    }
}

#[wasm_bindgen]
pub fn edit_table_padding(columns: usize, distances: &mut [f64]) {
    kmark_core::table_format::table_padding(columns, distances);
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
                let details = result.details();
                let params: BTreeMap<_,_>=result.params.iter().map(|(key,p)| (*key,json!({
                    "value":p.value,"source":p.source,"mixed":p.mixed,"applicable":p.applicable
                }))).collect();
                return Ok(json!({"target":result.target,"targets":result.targets,"params":params,
                    "details":{"available":details.available,"unavailable":details.unavailable,
                        "availableGroups":details.available_groups,"tableRatio":details.table_ratio},
                    "ratioTable":result.ratio_table.as_ref().map(ratio_target),
                    "ratioLayout":ratio_target(&result.ratio_layout),
                    "presets":result.presets,"hasPageScope":result.has_page_scope,"protected":result.protected,
                    "canType": result.can_type}).to_string());
            }
            Some("ratioDefault") => {
                let at = ranges.get(main).ok_or("missing_position")?.head;
                return Ok(json!(self.0.ratio_default_at(at)).to_string());
            }
            Some("insertRatio") => {
                let grid = req.grid.ok_or("missing_grid")?;
                return Ok(json!(FormatDocument::insert_ratio(
                    &grid.kind,
                    grid.rows,
                    grid.columns,
                    grid.value.as_deref(),
                    grid.previous
                ))
                .to_string());
            }
            Some("ratioSources") => {
                let sources: Vec<_> = self
                    .0
                    .ratio_sources()
                    .into_iter()
                    .map(RatioSource::from)
                    .collect();
                return Ok(super::stringify(&sources));
            }
            Some("syncRatios") => {
                let sources = req
                    .sources
                    .into_iter()
                    .map(RatioSource::into_core)
                    .collect::<Result<_, _>>()?;
                let (changes, pending) = self.0.sync_ratios(sources);
                let changes: Vec<_> = changes
                    .into_iter()
                    .map(|c| {
                        json!({
                            "from":c.from, "to":c.to, "insert":c.insert
                        })
                    })
                    .collect();
                return Ok(json!({"changes":changes,"pending":pending}).to_string());
            }
            Some("ratioWarnings") => {
                let warnings: Vec<_> = self.0.ratio_warnings().iter().map(|w|
                    json!({"start":w.start,"end":w.end,"expected":w.expected,"actual":w.actual})
                ).collect();
                return Ok(serde_json::Value::Array(warnings).to_string());
            }
            Some("set" | "tableColumns" | "insertBlock") => FormatAction::Set,
            Some("toggle") => FormatAction::Toggle,
            Some("markdown") => FormatAction::Markdown(match req.decoration.as_deref() {
                Some("bullet") => MarkdownCommand::Bullet,
                Some("ordered") => MarkdownCommand::Ordered,
                Some("task") => MarkdownCommand::Task,
                Some("quote") => MarkdownCommand::Quote,
                Some("inlineCode") => MarkdownCommand::InlineCode,
                Some("fence") => MarkdownCommand::Fence,
                Some("link") => MarkdownCommand::Link,
                Some("rule") => MarkdownCommand::Rule,
                Some(level @ ("h1" | "h2" | "h3" | "h4" | "h5" | "h6")) => {
                    MarkdownCommand::Heading(level.as_bytes()[1] - b'0')
                }
                _ => return Err("unknown_decoration".into()),
            }),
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
        let result = if req.action.as_deref() == Some("insertBlock") {
            self.0.insert_block(
                &ranges,
                req.block.ok_or("missing_block")?.into(),
                req.values,
            )
        } else if req.action.as_deref() == Some("tableColumns") {
            self.0.edit_table_columns(&ranges, main, &req.columns)
        } else {
            self.0
                .edit(&ranges, main, action, scope, req.values, req.keys)
        };
        let (changes, selection, applied, error) = match result {
            Ok(edit) => (edit.changes, edit.ranges, edit.applied, None),
            Err(reason) => (vec![], ranges, None, Some(reason)),
        };
        let applied = applied.map(|(scope, values)| {
            let scope = match scope {
                FormatScope::Auto => "auto",
                FormatScope::Inline => "inline",
                FormatScope::Block => "block",
                FormatScope::Scope => "scope",
                FormatScope::Page => "page",
                FormatScope::Document => "document",
                FormatScope::Section => "section",
                FormatScope::Selection => "selection",
            };
            json!({"scope":scope,"values":values})
        });
        let changes: Vec<_> = changes
            .iter()
            .map(|c| json!({"from":c.from,"to":c.to,"insert":c.insert}))
            .collect();
        let ranges: Vec<_> = selection
            .iter()
            .map(|s| json!({"anchor":s.anchor,"head":s.head}))
            .collect();
        Ok(json!({"changes":changes,"ranges":ranges,"mainIndex":main,"applied":applied,"error":error}).to_string())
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
        assert_eq!(state["details"]["tableRatio"], false);
        assert!(state["details"]["availableGroups"]
            .as_array()
            .unwrap()
            .contains(&json!("text")));
        let mut edit = input;
        edit["action"] = json!("toggle");
        edit["keys"] = json!(["font_weight"]);
        let output = index.query_json(&edit.to_string()).unwrap();
        let output: serde_json::Value = serde_json::from_str(&output).unwrap();
        assert_eq!(
            output["applied"],
            json!({"scope":"inline","values":{"font_weight":"normal"}})
        );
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

    #[test]
    fn only_repeatable_parameters_are_returned() {
        let index = WebKmarkFormat::new("body".into());
        let query = |input: serde_json::Value| {
            let mut input = input;
            input["ranges"] = json!([{"anchor":0,"head":0}]);
            input["mainIndex"] = json!(0);
            let output = index.query_json(&input.to_string()).unwrap();
            serde_json::from_str::<serde_json::Value>(&output).unwrap()
        };
        let typed = query(
            json!({"action":"insert","insert":"private text","values":{"color":"red","font_weight":"bold"}}),
        );
        assert_eq!(
            typed["applied"],
            json!({"scope":"inline","values":{"color":"red","font_weight":"bold"}})
        );
        let page = query(
            json!({"action":"set","scope":"document","values":{"page_direction":"landscape"}}),
        );
        assert_eq!(
            page["applied"],
            json!({"scope":"document","values":{"page_direction":"horizontal"}})
        );
        for action in [
            json!({"action":"clear"}),
            json!({"action":"set","values":{"define":"demo"}}),
            json!({"action":"set","values":{"use":"not_defined"}}),
            json!({"action":"wrap"}),
            json!({"action":"migrate"}),
            json!({"action":"migrateItalic"}),
        ] {
            assert!(query(action)["applied"].is_null());
        }
    }
}

/// Marker and indentation edits are relative to the post-input buffer.
#[wasm_bindgen]
pub fn sync_markdown_lists_json(markdown: &str) -> String {
    format_changes_json(kmark_core::sync_markdown_lists(markdown))
}

#[wasm_bindgen]
pub fn sync_markdown_tables_json(markdown: &str, ranges: &str, on_insert: bool) -> String {
    let ranges = serde_json::from_str::<Vec<super::TableFormatLineRangeInput>>(ranges)
        .unwrap_or_default()
        .into_iter()
        .map(kmark_core::TableFormatLineRange::from)
        .collect::<Vec<_>>();
    format_changes_json(kmark_core::table_format::sync_markdown_tables(
        markdown, &ranges, on_insert,
    ))
}

fn format_changes_json(changes: Vec<kmark_core::FormatChange>) -> String {
    let changes: Vec<_> = changes
        .into_iter()
        .map(|c| json!({ "from": c.from, "to": c.to, "insert": c.insert }))
        .collect();
    super::stringify(&changes)
}
