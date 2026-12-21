//! Settings apply to future presenter windows. Do not broadcast another
//! window's layout while it is being used for a presentation.
use super::{presentation::validate_presenter, CommandErrorPayload};
use crate::infra::json_state_store::{load_json_state, update_json_state};
use kmark_contract::presenter_preferences::{
    PresenterPreferencesPatchPayload, PresenterPreferencesPayload, StoredPresenterPreferences,
};
use tauri::{AppHandle, Webview, Window};

const SCOPE: &str = "presenter_preferences";
const FILE: &str = "presenter-preferences.json";

async fn preferences(
    app: AppHandle,
    patch: Option<PresenterPreferencesPatchPayload>,
) -> Result<PresenterPreferencesPayload, CommandErrorPayload> {
    tauri::async_runtime::spawn_blocking(move || {
        let stored: StoredPresenterPreferences = match patch {
            Some(patch) => update_json_state(
                &app,
                SCOPE,
                FILE,
                false,
                |old: Option<StoredPresenterPreferences>| old.unwrap_or_default().update(patch),
            )?,
            None => load_json_state(&app, SCOPE, FILE)?.unwrap_or_default(),
        };
        Ok(stored.0)
    })
    .await
    .map_err(|err| CommandErrorPayload::new("presenter_preferences_task", err.to_string()))?
}

#[tauri::command]
pub async fn get_presenter_preferences(
    app: AppHandle,
    window: Window,
    webview: Webview,
) -> Result<PresenterPreferencesPayload, CommandErrorPayload> {
    validate_presenter(&window, &webview)?;
    preferences(app, None).await
}

#[tauri::command]
pub async fn update_presenter_preferences(
    app: AppHandle,
    window: Window,
    webview: Webview,
    patch: PresenterPreferencesPatchPayload,
) -> Result<PresenterPreferencesPayload, CommandErrorPayload> {
    validate_presenter(&window, &webview)?;
    preferences(app, Some(patch)).await
}
