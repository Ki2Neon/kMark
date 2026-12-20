use std::{
    collections::HashMap,
    io,
    path::{Path, PathBuf},
    sync::Mutex,
};

use chrono::Local;
use kmark_contract::{
    MemoFilePayload, SaveMemoDocumentRequestPayload, SavedMarkdownDocumentPayload,
};
use kmark_core::{EditorPreferences, StartupDocumentMode};
use tauri::{AppHandle, Manager, State, Window};
use tauri_plugin_dialog::DialogExt;
use tokio::sync::watch;

use super::{
    error::CommandErrorPayload,
    file_open::{
        check_disk_version, disk_version, resolve_dialog_path, saved_markdown_document_payload,
        update_markdown_document_watch_after_save,
    },
    recent_files::replace_recent_file_path,
};
use crate::{infra::memo_files, AppState, MAIN_WINDOW_LABEL};

type StartupMemoResult = Result<Option<MemoFilePayload>, CommandErrorPayload>;
type StartupMemoSender = watch::Sender<Option<StartupMemoResult>>;

/// Each editor launch owns its startup result, including repeated calls from its WebView.
pub(crate) struct StartupMemos {
    entries: Mutex<HashMap<String, StartupMemoSender>>,
}

impl Default for StartupMemos {
    fn default() -> Self {
        Self {
            entries: Mutex::new(HashMap::from([(
                MAIN_WINDOW_LABEL.to_owned(),
                watch::channel(None).0,
            )])),
        }
    }
}

impl StartupMemos {
    pub(crate) fn register(
        &self,
        window_label: &str,
    ) -> Result<StartupMemoSender, CommandErrorPayload> {
        let mut entries = self
            .entries
            .lock()
            .map_err(|_| CommandErrorPayload::state_poisoned("startup memos"))?;
        Ok(entries
            .entry(window_label.to_owned())
            .or_insert_with(|| watch::channel(None).0)
            .clone())
    }

    pub(crate) fn get(
        &self,
        window_label: &str,
    ) -> Result<Option<StartupMemoSender>, CommandErrorPayload> {
        let entries = self
            .entries
            .lock()
            .map_err(|_| CommandErrorPayload::state_poisoned("startup memos"))?;
        Ok(entries.get(window_label).cloned())
    }

    pub(crate) fn remove(&self, window_label: &str) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.remove(window_label);
        }
    }

    async fn result_for(&self, window_label: &str) -> StartupMemoResult {
        let Some(mut receiver) = self.get(window_label)?.map(|sender| sender.subscribe()) else {
            return Ok(None);
        };
        let result = receiver.wait_for(Option::is_some).await.map_err(|_| {
            CommandErrorPayload::new(
                "memo_startup_failed",
                "起動時のメモを取得できませんでした。",
            )
        })?;
        result.as_ref().cloned().unwrap_or(Ok(None))
    }
}

pub(crate) fn prepare_startup_memo(
    sender: StartupMemoSender,
    preferences: Option<&EditorPreferences>,
) {
    let Some(preferences) = preferences
        .filter(|preferences| preferences.startup_document_mode() == StartupDocumentMode::Memo)
    else {
        sender.send_replace(Some(Ok(None)));
        return;
    };
    let configured = preferences.memo_directory().map(str::to_owned);
    tauri::async_runtime::spawn_blocking(move || {
        let result =
            memo_files::resolve_memo_directory(configured.as_deref()).and_then(|directory| {
                let timestamp = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
                memo_files::create_memo(&directory, &timestamp).map_err(|error| {
                    io::Error::new(error.kind(), format!("{}: {error}", directory.display()))
                })
            });
        let result = result
            .map(|path| Some(memo_file_payload(&path)))
            .map_err(|error| {
                memo_io_error(
                    "memo_startup_failed",
                    "起動時のメモを作成できませんでした。",
                    error,
                )
            });
        sender.send_replace(Some(result));
    });
}

#[tauri::command]
pub async fn get_startup_memo(window: Window, state: State<'_, AppState>) -> StartupMemoResult {
    state.startup_memos.result_for(window.label()).await
}

#[tauri::command]
pub fn get_default_memo_directory() -> Result<String, CommandErrorPayload> {
    memo_files::default_memo_directory()
        .map(|directory| directory.to_string_lossy().into_owned())
        .map_err(|error| {
            memo_io_error(
                "memo_directory_failed",
                "既定のメモ保存先を取得できませんでした。",
                error,
            )
        })
}

#[tauri::command]
pub async fn choose_memo_directory(app: AppHandle) -> Result<Option<String>, CommandErrorPayload> {
    let selected =
        tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
            .await
            .map_err(|error| {
                CommandErrorPayload::with_detail(
                    "memo_dialog_failed",
                    "メモ保存先を選択できませんでした。",
                    error.to_string(),
                )
            })?;
    selected
        .map(resolve_dialog_path)
        .transpose()
        .map(|directory| directory.map(|path| path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn search_saved_memos(
    state: State<'_, AppState>,
    query: String,
) -> Result<Vec<MemoFilePayload>, CommandErrorPayload> {
    let directory = configured_directory(&state)?;
    let matches =
        tauri::async_runtime::spawn_blocking(move || memo_files::search_memos(&directory, &query))
            .await
            .map_err(|error| {
                CommandErrorPayload::with_detail(
                    "memo_search_failed",
                    "メモを検索できませんでした。",
                    error.to_string(),
                )
            })?;
    matches
        .map(|files| files.iter().map(|path| memo_file_payload(path)).collect())
        .map_err(|error| memo_io_error("memo_search_failed", "メモを検索できませんでした。", error))
}

#[tauri::command]
pub async fn is_managed_memo_path(
    state: State<'_, AppState>,
    path: String,
) -> Result<bool, CommandErrorPayload> {
    let directory = configured_directory(&state)?;
    tauri::async_runtime::spawn_blocking(move || {
        memo_files::is_managed_memo(&directory, Path::new(&path))
    })
    .await
    .map_err(|error| {
        CommandErrorPayload::with_detail(
            "memo_path_failed",
            "メモのパスを確認できませんでした。",
            error.to_string(),
        )
    })?
    .map_err(|error| {
        memo_io_error(
            "memo_path_failed",
            "メモのパスを確認できませんでした。",
            error,
        )
    })
}

#[tauri::command]
pub async fn save_memo_document(
    app: AppHandle,
    window: Window,
    request: SaveMemoDocumentRequestPayload,
) -> Result<SavedMarkdownDocumentPayload, CommandErrorPayload> {
    let window_label = window.label().to_owned();
    tauri::async_runtime::spawn_blocking(move || {
        persist_memo(&app, &app.state::<AppState>(), &window_label, request)
    })
    .await
    .map_err(|error| {
        CommandErrorPayload::with_detail(
            "memo_save_failed",
            "メモを保存できませんでした。",
            error.to_string(),
        )
    })?
}

fn persist_memo(
    app: &AppHandle,
    state: &AppState,
    window_label: &str,
    request: SaveMemoDocumentRequestPayload,
) -> Result<SavedMarkdownDocumentPayload, CommandErrorPayload> {
    let _gate = state
        .markdown_document_io_gate
        .lock()
        .map_err(|_| CommandErrorPayload::state_poisoned("markdown document I/O"))?;
    let (path, snapshot) = state
        .application
        .frontend_file_persistence_snapshot(&request.session_id, request.expected_revision)?;
    let memo = memo_files::memo_name_at_path(&path).map_err(memo_save_io_error)?;
    let directory = path.parent().ok_or_else(|| {
        CommandErrorPayload::new("memo_save_failed", "メモの保存先を取得できませんでした。")
    })?;
    let _directory_lock = memo_files::lock_memo_directory(directory).map_err(memo_save_io_error)?;

    let mut bytes = Vec::new();
    snapshot.write_to(&mut bytes).map_err(memo_save_io_error)?;
    let content = String::from_utf8(bytes).expect("editor persistence produces valid UTF-8");
    let saved_path = path.with_file_name(memo.filename(&content));

    memo_files::save_memo_contents(&path, &saved_path, &content, || {
        check_disk_version(
            &path,
            request.expected_disk_version.as_deref(),
            request.overwrite_expected_version.as_deref(),
        )
        .map_err(MemoSaveError::Source)
    })
    .map_err(|error| match error {
        MemoSaveError::Disk(error) => memo_save_io_error(error),
        MemoSaveError::Source(error) => error,
    })?;

    let version = disk_version(&content);
    let saved = saved_markdown_document_payload(&saved_path, version);
    state.application.mark_frontend_file_snapshot_persisted(
        &request.session_id,
        &path,
        &snapshot,
        saved.file_name.clone(),
        saved.file_path.clone(),
    )?;
    update_markdown_document_watch_after_save(
        state,
        window_label,
        &path,
        &saved_path,
        &saved.disk_version,
    );
    if saved_path != path {
        replace_recent_file_path(
            app,
            state,
            &path.to_string_lossy(),
            &saved.file_name,
            &saved.file_path,
        );
    }
    Ok(saved)
}

#[derive(Debug)]
enum MemoSaveError {
    Disk(io::Error),
    Source(CommandErrorPayload),
}

impl From<io::Error> for MemoSaveError {
    fn from(error: io::Error) -> Self {
        Self::Disk(error)
    }
}

pub(super) fn configured_directory(state: &AppState) -> Result<PathBuf, CommandErrorPayload> {
    let preferences = state
        .editor_preferences
        .lock()
        .map_err(|_| CommandErrorPayload::state_poisoned("editor preferences"))?;
    memo_files::resolve_memo_directory(preferences.memo_directory()).map_err(|error| {
        memo_io_error(
            "memo_directory_failed",
            "メモ保存先を取得できませんでした。",
            error,
        )
    })
}

fn memo_file_payload(path: &Path) -> MemoFilePayload {
    MemoFilePayload {
        file_name: path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned(),
        file_path: path.to_string_lossy().into_owned(),
    }
}

fn memo_save_io_error(error: io::Error) -> CommandErrorPayload {
    memo_io_error("memo_save_failed", "メモを保存できませんでした。", error)
}

fn memo_io_error(code: &str, message: &str, error: io::Error) -> CommandErrorPayload {
    CommandErrorPayload::with_detail(code, format!("{message} {error}"), error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::dto::EditorPreferencesPayload;
    use std::{fs, time::Duration};

    async fn wait_for_startup(memos: &StartupMemos, label: &str) -> Option<MemoFilePayload> {
        tokio::time::timeout(Duration::from_secs(5), memos.result_for(label))
            .await
            .expect("startup result completed")
            .expect("startup document loaded")
    }

    #[tokio::test]
    async fn tray_editor_startup_memos_are_cached_per_window() {
        let memos = StartupMemos::default();
        let directory = tempfile::tempdir().expect("create test memo directory");
        let tray_label = "tray-untitled-1";
        let untitled_label = "tray-untitled-2";
        let external_label = "tray-untitled-3";
        let untitled = EditorPreferences::default();
        let memo = EditorPreferences::from(EditorPreferencesPayload {
            startup_document_mode: "memo".to_owned(),
            memo_directory: Some(directory.path().to_string_lossy().into_owned()),
            ..EditorPreferencesPayload::from(&untitled)
        });

        prepare_startup_memo(
            memos.register(tray_label).expect("register tray memo"),
            Some(&memo),
        );
        prepare_startup_memo(
            memos
                .register(untitled_label)
                .expect("register untitled window"),
            Some(&untitled),
        );

        let memo = wait_for_startup(&memos, tray_label)
            .await
            .expect("tray memo exists");
        let repeated = wait_for_startup(&memos, tray_label)
            .await
            .expect("tray memo exists");
        assert_eq!(repeated.file_path, memo.file_path);
        assert_eq!(fs::read_to_string(&memo.file_path).expect("read memo"), "");
        assert_eq!(
            memo_files::search_memos(directory.path(), "")
                .unwrap()
                .len(),
            1
        );
        assert!(wait_for_startup(&memos, untitled_label).await.is_none());
        assert!(wait_for_startup(&memos, external_label).await.is_none());
        assert!(memos
            .get(MAIN_WINDOW_LABEL)
            .unwrap()
            .unwrap()
            .borrow()
            .is_none());

        memos.remove(tray_label);
        assert!(wait_for_startup(&memos, tray_label).await.is_none());
    }
}
