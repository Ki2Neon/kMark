//! Apply preference patches inside webStateStore's existing storage lock.
use kmark_contract::presenter_preferences::{
    PresenterPreferencesPatchPayload, StoredPresenterPreferences,
};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn presenter_preferences_json(
    current: Option<String>,
    patch: Option<String>,
) -> Result<String, String> {
    let mut stored: StoredPresenterPreferences = current
        .as_deref()
        .map(serde_json::from_str)
        .transpose()
        .map_err(|error| error.to_string())?
        .unwrap_or_default();
    if let Some(text) = patch {
        let changes: PresenterPreferencesPatchPayload =
            serde_json::from_str(&text).map_err(|error| error.to_string())?;
        stored = stored.update(changes);
    }
    serde_json::to_string(&stored).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};

    #[test]
    fn browser_defaults_round_trip_with_a_partial_update() {
        let stored = presenter_preferences_json(None, None).unwrap();
        let edited = presenter_preferences_json(
            Some(stored),
            Some(r#"{"listLayout":"grid","fit":"width"}"#.to_owned()),
        )
        .unwrap();
        let value: Value = serde_json::from_str(&edited).unwrap();
        assert_eq!(value["listLayout"], "grid");
        assert_eq!(value["listMode"], "thumbnails");
        assert_eq!(value["size"], "medium");
        assert_eq!(value["fit"], "width");
        assert_eq!(value["mode"], "up");
        assert_eq!(value["duration"], 600);
        assert_eq!(
            value["highlight"],
            json!({
                "durationMs": 450, "respectReducedMotion": false,
                "darkness": 65, "margin": 20, "shape": "rectangle"
            })
        );
        assert_eq!(
            value["laser"],
            json!({"color": "#FF3030", "size": 14, "mode": "hold"})
        );
        assert_eq!(
            value["bindings"],
            json!({
                "left": "interact", "middle": "laser", "right": "select"
            })
        );
        assert_eq!(
            presenter_preferences_json(Some(edited.clone()), None).unwrap(),
            edited
        );
    }

    #[test]
    fn stored_zoom_duration_survives_the_motion_preference_upgrade() {
        let defaults = presenter_preferences_json(None, None).unwrap();
        let mut legacy: Value = serde_json::from_str(&defaults).unwrap();
        legacy["highlight"] = json!({
            "durationMs": 830, "darkness": 29, "margin": 35, "shape": "ellipse"
        });
        let migrated = presenter_preferences_json(Some(legacy.to_string()), None).unwrap();
        legacy["highlight"]["respectReducedMotion"] = json!(false);
        assert_eq!(serde_json::from_str::<Value>(&migrated).unwrap(), legacy);
    }

    #[test]
    fn malformed_slot_is_rejected_for_backup_recovery() {
        let stored = presenter_preferences_json(None, None).unwrap();
        let mut value: Value = serde_json::from_str(&stored).unwrap();
        value["duration"] = json!(0);
        assert!(presenter_preferences_json(Some(value.to_string()), None).is_err());
        value["duration"] = json!(600);
        value["layout"] = Value::Null;
        assert!(presenter_preferences_json(Some(value.to_string()), None).is_err());
    }

    #[test]
    fn legacy_dock_preserves_custom_tabs_hidden_panels_and_timer() {
        let legacy = json!({
            "layout": {
                "root": {"kind":"tabs", "panels":["timer","current","slides"], "active":"slides"},
                "hidden":["timer"]
            },
            "listLayout":"grid", "listMode":"numbers", "size":"large", "fit":"width",
            "mode":"down", "duration":90
        });
        let migrated = presenter_preferences_json(Some(legacy.to_string()), None).unwrap();
        let value: Value = serde_json::from_str(&migrated).unwrap();
        assert_eq!(
            value["layout"]["root"]["children"][0],
            legacy["layout"]["root"]
        );
        assert_eq!(value["layout"]["hidden"], json!(["timer", "comments"]));
        assert_eq!(value["duration"], 90);
        assert_eq!(value["laser"]["size"], 14);
        assert_eq!(value["highlight"]["shape"], "rectangle");
        assert_eq!(value["bindings"]["middle"], "laser");
        assert_eq!(
            presenter_preferences_json(Some(migrated.clone()), None).unwrap(),
            migrated
        );
    }

    #[test]
    fn only_six_distinct_button_assignments_can_pass_ipc() {
        let actions = ["interact", "laser", "select"];
        let mut valid = 0;
        for left in actions {
            for middle in actions {
                for right in actions {
                    let patch = json!({"bindings": {"left":left, "middle":middle, "right":right}});
                    let result = presenter_preferences_json(None, Some(patch.to_string()));
                    let distinct = actions
                        .iter()
                        .all(|action| [left, middle, right].contains(action));
                    assert_eq!(result.is_ok(), distinct, "{patch}");
                    valid += usize::from(result.is_ok());
                }
            }
        }
        assert_eq!(valid, 6);
    }

    #[test]
    fn damaged_pointer_settings_trigger_slot_recovery() {
        let stored = presenter_preferences_json(None, None).unwrap();
        for (field, key, bad) in [
            ("highlight", "durationMs", json!(2001)),
            ("highlight", "margin", json!(81)),
            ("highlight", "darkness", json!(101)),
            ("highlight", "shape", json!("unknown")),
            ("laser", "size", json!(3)),
            ("laser", "size", json!(65)),
            ("laser", "color", json!("#123")),
            ("laser", "color", json!("#ZZ0000")),
            ("bindings", "right", json!("laser")),
        ] {
            let mut value: Value = serde_json::from_str(&stored).unwrap();
            value[field][key] = bad;
            assert!(
                presenter_preferences_json(Some(value.to_string()), None).is_err(),
                "{value}"
            );
        }
    }
}
