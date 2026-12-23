use kmark_core::RecentFiles;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Runtime};

use super::{
    json_state_store::{load_json_state, update_json_state},
    JsonStateStoreError,
};
use crate::dto::{
    recent_file_from_payload, recent_file_payloads_from_recent_files, recent_files_from_payloads,
    RecentFilePayload,
};

const RECENT_FILES_SCOPE: &str = "recent_files";
const RECENT_FILES_FILE_NAME: &str = "recent-files.json";

/// The limit and entries are a single transaction, independent of any editor's
/// cached preferences. Accept both the old array and the new snapshot.
#[derive(Clone, Serialize, Deserialize)]
#[serde(untagged)]
enum StoredHistory {
    Snapshot {
        limit: usize,
        files: Vec<RecentFilePayload>,
    },
    Legacy(Vec<RecentFilePayload>),
}

impl StoredHistory {
    fn into_history(self) -> RecentFiles {
        match self {
            Self::Legacy(files) => recent_files_from_payloads(files),
            Self::Snapshot { limit, files } => RecentFiles::with_limit(
                files.into_iter().filter_map(recent_file_from_payload),
                limit,
            ),
        }
    }
}

pub fn load_recent_files<R: Runtime>(
    app: &AppHandle<R>,
) -> Result<RecentFiles, JsonStateStoreError> {
    let stored =
        load_json_state::<R, StoredHistory>(app, RECENT_FILES_SCOPE, RECENT_FILES_FILE_NAME)?;
    Ok(stored.map(StoredHistory::into_history).unwrap_or_default())
}

/// Read, reduce and write under the same cross-process lock. A limit change
/// replaces both generations so recovery cannot bring back discarded paths.
pub fn update_recent_files<R: Runtime>(
    app: &AppHandle<R>,
    replace_backup: bool,
    update: impl FnOnce(RecentFiles) -> RecentFiles,
) -> Result<RecentFiles, JsonStateStoreError> {
    let stored = update_json_state(
        app,
        RECENT_FILES_SCOPE,
        RECENT_FILES_FILE_NAME,
        replace_backup,
        |current: Option<StoredHistory>| {
            let history = update(current.map(StoredHistory::into_history).unwrap_or_default());
            StoredHistory::Snapshot {
                limit: history.limit(),
                files: recent_file_payloads_from_recent_files(&history),
            }
        },
    )?;
    Ok(stored.into_history())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_existing_arrays_and_preserves_limits_above_the_default_on_reload() {
        let old: StoredHistory = serde_json::from_str(
            r#"[{"fileName":"a.md","filePath":"/a.md"},{"fileName":"b.md","filePath":"/b.md"}]"#,
        )
        .unwrap();
        let history = old.into_history();
        assert_eq!(history.limit(), 100);
        assert_eq!(history.files()[1].file_path(), "/b.md");
        let stored = StoredHistory::Snapshot {
            limit: 120,
            files: (0..121)
                .map(|i| RecentFilePayload {
                    file_name: format!("{i}.md"),
                    file_path: format!("/{i}.md"),
                })
                .collect(),
        };
        let reloaded: StoredHistory =
            serde_json::from_slice(&serde_json::to_vec(&stored).unwrap()).unwrap();
        let history = reloaded.into_history();
        assert_eq!(history.limit(), 120);
        assert_eq!(history.files().len(), 120);
    }
}
