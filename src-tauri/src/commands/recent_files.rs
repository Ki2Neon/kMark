use kmark_contract::RecentFileLimitPayload;
use kmark_core::{RecentFile, MAX_RECENT_FILES, MIN_RECENT_FILES};
use tauri::{AppHandle, Emitter, Runtime};

use super::error::CommandErrorPayload;
use crate::{
    dto::{recent_file_from_payload, RecentFilePayload},
    infra::{load_recent_files, update_recent_files, JsonStateStoreError},
};

async fn history_task<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, JsonStateStoreError> + Send + 'static,
) -> Result<T, CommandErrorPayload> {
    tauri::async_runtime::spawn_blocking(operation)
        .await
        .map_err(|error| CommandErrorPayload::new("history_task", error.to_string()))?
        .map_err(Into::into)
}

// Only invalidate local views. Other processes read the same store on open/focus.
fn notify_change<R: Runtime>(app: &AppHandle<R>) {
    if let Err(error) = app.emit("recent-files-changed", ()) {
        eprintln!("failed to notify file history change: {error}");
    }
}

#[tauri::command]
pub async fn get_recent_files<R: Runtime>(
    app: AppHandle<R>,
    query: Option<String>,
) -> Result<Vec<RecentFilePayload>, CommandErrorPayload> {
    history_task(move || {
        Ok(load_recent_files(&app)?
            .search(query.as_deref().unwrap_or_default())
            .map(Into::into)
            .collect())
    })
    .await
}

#[tauri::command]
pub async fn record_recent_file<R: Runtime>(
    app: AppHandle<R>,
    recent_file: RecentFilePayload,
) -> Result<(), CommandErrorPayload> {
    let file = recent_file_from_payload(recent_file).ok_or_else(|| {
        CommandErrorPayload::new("invalid_recent_file", "recent file requires a file path")
    })?;
    history_task(move || {
        update_recent_files(&app, false, |history| history.record(file))?;
        notify_change(&app);
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn get_recent_file_limit<R: Runtime>(
    app: AppHandle<R>,
) -> Result<RecentFileLimitPayload, CommandErrorPayload> {
    history_task(move || Ok((&load_recent_files(&app)?).into())).await
}

#[tauri::command]
pub async fn set_recent_file_limit<R: Runtime>(
    app: AppHandle<R>,
    limit: usize,
) -> Result<RecentFileLimitPayload, CommandErrorPayload> {
    if !(MIN_RECENT_FILES..=MAX_RECENT_FILES).contains(&limit) {
        return Err(CommandErrorPayload::new(
            "invalid_history_limit",
            "invalid file history limit",
        ));
    }
    history_task(move || {
        let updated = update_recent_files(&app, true, |mut history| {
            history.set_limit(limit);
            history
        })?;
        notify_change(&app);
        Ok((&updated).into())
    })
    .await
}

pub(crate) fn replace_recent_file_path<R: Runtime>(
    app: &AppHandle<R>,
    previous_path: &str,
    new_file_name: &str,
    new_path: &str,
) {
    let Some(renamed) = RecentFile::new(new_file_name, new_path) else {
        return;
    };
    match update_recent_files(app, false, |history| {
        history
            .replace_path(previous_path, renamed)
            .unwrap_or(history)
    }) {
        Ok(_) => notify_change(app),
        Err(error) => eprintln!("failed to persist recent files after memo rename: {error}"),
    }
}
