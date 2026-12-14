use tauri::{AppHandle, Runtime, State};

use super::error::CommandErrorPayload;
use crate::{
    dto::DesktopLayoutPreferencesPayload, infra::persist_desktop_layout_preferences, AppState,
};
use kmark_core::DesktopLayoutPreferences;

#[tauri::command]
pub fn get_desktop_layout_preferences(
    state: State<'_, AppState>,
) -> Result<DesktopLayoutPreferencesPayload, CommandErrorPayload> {
    let desktop_layout_preferences = state
        .desktop_layout_preferences
        .lock()
        .map_err(|_| CommandErrorPayload::state_poisoned("desktop layout preferences"))?;

    Ok(DesktopLayoutPreferencesPayload::from(
        &*desktop_layout_preferences,
    ))
}

#[tauri::command]
pub fn set_desktop_layout_preferences<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    desktop_layout_preferences: DesktopLayoutPreferencesPayload,
) -> Result<DesktopLayoutPreferencesPayload, CommandErrorPayload> {
    let next_desktop_layout_preferences: DesktopLayoutPreferences =
        desktop_layout_preferences.into();

    // Persist the default for future windows only. Each open editor owns its divider.
    let mut current_desktop_layout_preferences = state
        .desktop_layout_preferences
        .lock()
        .map_err(|_| CommandErrorPayload::state_poisoned("desktop layout preferences"))?;
    persist_desktop_layout_preferences(&app, &next_desktop_layout_preferences)
        .map_err(CommandErrorPayload::from)?;
    *current_desktop_layout_preferences = next_desktop_layout_preferences;

    Ok(DesktopLayoutPreferencesPayload::from(
        &next_desktop_layout_preferences,
    ))
}
