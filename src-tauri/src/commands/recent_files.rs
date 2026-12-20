use kmark_core::RecentFile;
use tauri::{AppHandle, Runtime, State};

use super::error::CommandErrorPayload;
use crate::{
    dto::{recent_file_from_payload, recent_file_payloads_from_recent_files, RecentFilePayload},
    infra::persist_recent_files,
    AppState,
};

#[tauri::command]
pub fn get_recent_files(
    state: State<'_, AppState>,
    query: Option<String>,
) -> Result<Vec<RecentFilePayload>, CommandErrorPayload> {
    let recent_files = state
        .recent_files
        .lock()
        .map_err(|_| CommandErrorPayload::state_poisoned("recent files"))?;

    Ok(recent_files
        .search(query.as_deref().unwrap_or_default())
        .map(Into::into)
        .collect())
}

#[tauri::command]
pub fn record_recent_file<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    recent_file: RecentFilePayload,
) -> Result<Vec<RecentFilePayload>, CommandErrorPayload> {
    let recent_file = recent_file_from_payload(recent_file).ok_or_else(|| {
        CommandErrorPayload::new("invalid_recent_file", "recent file requires a file path")
    })?;

    let next_recent_files = {
        let mut current_recent_files = state
            .recent_files
            .lock()
            .map_err(|_| CommandErrorPayload::state_poisoned("recent files"))?;
        let next_recent_files = current_recent_files.record(recent_file);
        persist_recent_files(&app, &next_recent_files).map_err(CommandErrorPayload::from)?;
        *current_recent_files = next_recent_files.clone();
        next_recent_files
    };

    Ok(recent_file_payloads_from_recent_files(&next_recent_files))
}

pub(crate) fn replace_recent_file_path<R: Runtime>(
    app: &AppHandle<R>,
    state: &AppState,
    previous_path: &str,
    new_file_name: &str,
    new_path: &str,
) {
    let Some(renamed) = RecentFile::new(new_file_name, new_path) else {
        return;
    };
    let Ok(mut recent_files) = state.recent_files.lock() else {
        eprintln!(
            "failed to update recent files after memo rename: recent files state lock poisoned"
        );
        return;
    };
    let Some(updated) = recent_files.replace_path(previous_path, renamed) else {
        return;
    };

    if let Err(error) = persist_recent_files(app, &updated) {
        eprintln!("failed to persist recent files after memo rename: {error}");
    }
    *recent_files = updated;
}
