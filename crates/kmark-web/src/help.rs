use kmark_core::help::HelpIndex;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct WebHelpIndex(HelpIndex);

#[wasm_bindgen]
impl WebHelpIndex {
    #[wasm_bindgen(constructor)]
    pub fn new(json: &str) -> Result<WebHelpIndex, JsValue> {
        let rows = serde_json::from_str(json).map_err(|e| JsValue::from_str(&e.to_string()))?;
        Ok(Self(HelpIndex::new(rows)))
    }

    pub fn find(&self, query: &str) -> Vec<u32> {
        self.0.find(query)
    }
}
