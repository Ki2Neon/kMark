use kmark_contract::{reduce_format_history, FormatHistoryActionPayload};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn format_history_json(current: Option<String>, action: &str) -> Result<String, String> {
    let entries = match current {
        None => Vec::new(),
        Some(raw) => serde_json::from_str(&raw).map_err(|e| e.to_string())?,
    };
    let mutation: FormatHistoryActionPayload =
        serde_json::from_str(action).map_err(|e| e.to_string())?;
    serde_json::to_string(&reduce_format_history(entries, mutation)).map_err(|e| e.to_string())
}
