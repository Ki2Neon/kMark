//! Private notes are resolved in the editing window on both deployment targets.

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn presenter_comments_json(content: &str, pages_json: &str) -> Result<String, JsValue> {
    let pages = serde_json::from_str::<Vec<Vec<(usize, usize)>>>(pages_json)
        .map_err(|e| JsValue::from_str(&format!("invalid_presenter_page_ranges:{e}")))?;
    Ok(super::stringify(&kmark_core::presenter_comments(
        content, &pages,
    )))
}

#[cfg(test)]
mod tests {
    #[test]
    fn returns_one_list_per_physical_sheet() {
        let json =
            super::presenter_comments_json("A\n<!-- note -->\nB", "[[[1,1]],[[3,3]]]").unwrap();
        assert_eq!(json, r#"[[],["note"]]"#);
    }
}
