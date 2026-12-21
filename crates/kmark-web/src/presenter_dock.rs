use kmark_contract::presenter_dock::{PresenterDockActionPayload, PresenterDockPayload};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn reduce_presenter_dock_json(layout: &str, action: &str) -> String {
    let layout = serde_json::from_str::<PresenterDockPayload>(layout).unwrap_or_default();
    let next = match serde_json::from_str::<PresenterDockActionPayload>(action) {
        Ok(action) => layout.reduce(action),
        Err(_) => layout.normalized(),
    };
    super::stringify(&next)
}
