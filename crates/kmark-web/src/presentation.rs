//! The browser owner supplies one monotonic time origin for the session.

use kmark_contract::presentation::{
    reduce_presentation, PresentationActionPayload, PresentationStatePayload,
};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn reduce_presentation_json(
    state_json: String,
    action_json: String,
    now_ms: f64,
) -> Result<String, JsValue> {
    let state = serde_json::from_str::<Option<PresentationStatePayload>>(&state_json)
        .map_err(|error| JsValue::from_str(&format!("invalid_presentation_state:{error}")))?
        .unwrap_or_default();
    let action = serde_json::from_str::<PresentationActionPayload>(&action_json)
        .map_err(|error| JsValue::from_str(&format!("invalid_presentation_action:{error}")))?;
    if !(0.0..=kmark_contract::MAX_JAVASCRIPT_SAFE_INTEGER as f64).contains(&now_ms) {
        return Err(JsValue::from_str("invalid_presentation_clock"));
    }
    Ok(crate::stringify(&reduce_presentation(
        state,
        action,
        now_ms as u64,
    )))
}

#[cfg(test)]
mod tests {
    use super::reduce_presentation_json;
    use serde_json::{json, Value};

    #[test]
    fn browser_round_trips_timer_and_edited_source_anchors() {
        let actions = [
            json!({"type":"pages","generation":1,"anchors":[1, 4]}),
            json!({"type":"configure","mode":"down","duration":30}),
            json!({"type":"project","active":true}),
            json!({"type":"step","delta":1}),
            json!({"type":"shift","changes":[{"start":1,"end":1,"inserted":3}]}),
            json!({"type":"pages","generation":2,"anchors":[1, 4, 7]}),
            json!({"type":"tick"}),
        ];
        let mut state = "null".to_owned();
        for (index, action) in actions.iter().enumerate() {
            state =
                reduce_presentation_json(state, action.to_string(), index as f64 * 500.0 + 0.25)
                    .unwrap();
        }
        let result: Value = serde_json::from_str(&state).unwrap();
        assert_eq!(result["index"], 2);
        assert_eq!(
            result["timer"],
            json!({
                "mode": "down", "duration": 30, "elapsedMs": 1500,
                "startedAtMs": 3000, "autoStart": false,
            })
        );
    }
}
