//! History contains insertion settings and source references, never asset bytes.
use super::CommandErrorPayload;
use crate::infra::json_state_store::{load_json_state, update_json_state};
use kmark_contract::{
    reduce_format_history, FormatHistoryActionPayload as Action, FormatHistoryEntryPayload as Entry,
};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Runtime};

const SCOPE: &str = "format_history";
const FILE: &str = "format-history.json";

#[tauri::command]
pub async fn format_history<R: Runtime>(
    app: AppHandle<R>,
    action: Action,
) -> Result<Vec<Entry>, CommandErrorPayload> {
    tauri::async_runtime::spawn_blocking(move || {
        if matches!(action, Action::Load) {
            let entries = load_json_state(&app, SCOPE, FILE)?.unwrap_or_default();
            return Ok(reduce_format_history(entries, action));
        }
        let erase = matches!(action, Action::Remove { .. } | Action::Clear);
        let entries = update_json_state(&app, SCOPE, FILE, erase, |current| {
            reduce_format_history(current.unwrap_or_default(), action)
        })?;
        // A notification carries no paths. Each subscriber reloads the latest
        // committed state instead of relying on the order of emitted events.
        app.emit("format-history-changed", ())
            .map_err(|err| CommandErrorPayload::new("history_notify", err.to_string()))?;
        Ok(entries)
    })
    .await
    .map_err(|e| CommandErrorPayload::new("history_task", e.to_string()))?
}

fn resolve_local_asset(origin: Option<&str>, reference: &str) -> Option<PathBuf> {
    let bare = reference.split(['?', '#']).next()?;
    let path = if bare.starts_with("file:") {
        tauri::Url::parse(bare).ok()?.to_file_path().ok()?
    } else {
        let decoded = percent_encoding::percent_decode_str(bare)
            .decode_utf8()
            .ok()?;
        let path = Path::new(decoded.as_ref());
        if path.is_absolute() {
            path.to_owned()
        } else {
            let doc = Path::new(origin?);
            if !doc.is_absolute() {
                return None;
            }
            doc.parent()?.join(path)
        }
    };
    path.is_file().then_some(path)
}

#[tauri::command]
pub async fn resolve_history_asset(
    origin: Option<String>,
    reference: String,
) -> Result<Option<String>, CommandErrorPayload> {
    tauri::async_runtime::spawn_blocking(move || {
        resolve_local_asset(origin.as_deref(), &reference)
            .map(|path| path.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| CommandErrorPayload::new("history_asset", e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resolves_relative_to_recorded_document_without_searching_another_directory() {
        let root = tempfile::tempdir().unwrap();
        let doc = root.path().join("document.md");
        let image = root.path().join("image 1.png");
        std::fs::write(&image, b"content").unwrap();
        assert_eq!(
            resolve_local_asset(doc.to_str(), "image%201.png?x=1"),
            Some(image.clone())
        );
        assert_eq!(
            resolve_local_asset(None, image.to_str().unwrap()),
            Some(image)
        );
        assert!(resolve_local_asset(None, "image 1.png").is_none());
        assert!(resolve_local_asset(doc.to_str(), "missing.mp4").is_none());
    }
}
