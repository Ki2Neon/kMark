//! Desktop adapter for exporting a reviewed, immutable snapshot of one document.

mod assets;
mod staging;
mod writer;

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};

use kmark_contract::{PortableExportReference, PortableExportRequest, PortableExportReview};
use tauri::{AppHandle, State, Window};
use tauri_plugin_dialog::{DialogExt, FilePath};

use staging::{prepare, PreparedExport};

/// The worker checks this between resources and during long transfers.
#[derive(Clone, Default)]
struct Cancellation(Arc<AtomicBool>);

impl Cancellation {
    fn check(&self) -> std::io::Result<()> {
        if self.0.load(Ordering::Relaxed) {
            return Err(std::io::Error::other("書き出しを中止しました。"));
        }
        Ok(())
    }
}

/// A closed window, a newer request, and explicit cancellation retire the same job.
struct WindowJob {
    id: String,
    cancellation: Cancellation,
    prepared: Option<PreparedExport>,
}

impl Drop for WindowJob {
    fn drop(&mut self) {
        self.cancellation.0.store(true, Ordering::Relaxed);
    }
}

#[derive(Default)]
pub(crate) struct ExportJobs {
    windows: Mutex<HashMap<String, WindowJob>>,
}

impl ExportJobs {
    fn begin(&self, label: &str, id: &str) -> Cancellation {
        let cancellation = Cancellation::default();
        let job = WindowJob {
            id: id.to_owned(),
            cancellation: cancellation.clone(),
            prepared: None,
        };
        let old = self
            .windows
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(label.to_owned(), job);
        drop(old);
        cancellation
    }

    fn put(&self, label: &str, id: &str, prepared: PreparedExport) -> bool {
        let mut windows = self.windows.lock().unwrap_or_else(|e| e.into_inner());
        let Some(job) = windows.get_mut(label).filter(|job| job.id == id) else {
            return false;
        };
        job.prepared = Some(prepared);
        true
    }

    /// Move the snapshot into the save task. A second invocation cannot write it
    /// concurrently. Cancellation or a write error returns it for another attempt.
    fn take(&self, label: &str, id: &str) -> Result<PreparedExport, String> {
        self.windows
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get_mut(label)
            .filter(|job| job.id == id)
            .and_then(|job| job.prepared.take())
            .ok_or_else(|| {
                "書き出しの準備が完了していません。再度書き出しを実行してください。".into()
            })
    }

    fn discard(&self, label: &str, id: &str) {
        let removed = {
            let mut windows = self.windows.lock().unwrap_or_else(|e| e.into_inner());
            if windows.get(label).is_some_and(|job| job.id == id) {
                windows.remove(label)
            } else {
                None
            }
        };
        drop(removed);
    }

    pub(crate) fn remove_window(&self, label: &str) {
        let removed = self
            .windows
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(label);
        drop(removed);
    }
}

fn dialog_path(selected: FilePath) -> Result<PathBuf, String> {
    selected.into_path().map_err(|error| error.to_string())
}

fn needs_base(reference: &PortableExportReference) -> bool {
    let source = reference.source.trim();
    reference.issue.is_none()
        && !source.is_empty()
        && !Path::new(source).is_absolute()
        && !source.starts_with(['/', '\\', '#'])
        && tauri::Url::parse(source).is_err()
}

fn prepare_with_dialog(
    app: AppHandle,
    request: PortableExportRequest,
    job_id: String,
    cancellation: Cancellation,
) -> Result<Option<(PreparedExport, PortableExportReview)>, String> {
    let base = match request
        .file_path
        .as_deref()
        .and_then(|path| Path::new(path).parent())
    {
        Some(folder) if !folder.as_os_str().is_empty() => Some(folder.to_owned()),
        _ if request.resources.iter().any(needs_base) => {
            let Some(folder) = app
                .dialog()
                .file()
                .set_title(
                    crate::commands::ui_language::current(&app)
                        .labels()
                        .base_folder,
                )
                .blocking_pick_folder()
            else {
                return Ok(None);
            };
            Some(dialog_path(folder)?)
        }
        _ => None,
    };
    prepare(request, base.as_deref(), job_id, cancellation).map(Some)
}

#[tauri::command]
pub async fn prepare_portable_export(
    app: AppHandle,
    window: Window,
    jobs: State<'_, ExportJobs>,
    job_id: String,
    request: PortableExportRequest,
) -> Result<Option<PortableExportReview>, String> {
    let label = window.label();
    let cancellation = jobs.begin(label, &job_id);
    let task_id = job_id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        prepare_with_dialog(app, request, task_id, cancellation)
    })
    .await
    .map_err(|error| error.to_string())
    .and_then(|result| result);
    match result {
        Ok(Some((prepared, review))) => Ok(jobs.put(label, &job_id, prepared).then_some(review)),
        result => {
            jobs.discard(label, &job_id);
            result.map(|_| None)
        }
    }
}

fn save_path(app: &AppHandle, title: &str) -> Result<Option<PathBuf>, String> {
    #[cfg(feature = "e2e")]
    if let Some(path) = crate::commands::e2e_diagnostics::portable_export_path() {
        return Ok(Some(path));
    }
    app.dialog()
        .file()
        .add_filter("HTML", &["html"])
        .set_file_name(format!("{title}.html"))
        .blocking_save_file()
        .map(dialog_path)
        .transpose()
}

#[tauri::command]
pub async fn save_portable_export(
    app: AppHandle,
    window: Window,
    jobs: State<'_, ExportJobs>,
    job_id: String,
    allow_missing: bool,
    allow_large: bool,
) -> Result<bool, String> {
    let label = window.label();
    let prepared = jobs.take(label, &job_id)?;
    let task = tauri::async_runtime::spawn_blocking(move || {
        let result = save_path(&app, prepared.title()).and_then(|path| {
            let Some(path) = path else { return Ok(false) };
            prepared.save(&path, allow_missing, allow_large)?;
            Ok(true)
        });
        (prepared, result)
    })
    .await;
    match task {
        Ok((prepared, result)) => {
            if matches!(result, Ok(true)) {
                jobs.discard(label, &job_id);
            } else {
                jobs.put(label, &job_id, prepared);
            }
            result
        }
        Err(error) => {
            jobs.discard(label, &job_id);
            Err(error.to_string())
        }
    }
}

#[tauri::command]
pub fn discard_portable_export(window: Window, jobs: State<'_, ExportJobs>, job_id: String) {
    jobs.discard(window.label(), &job_id);
}

#[cfg(test)]
#[path = "../../../tests/portable-export/fixture.rs"]
mod offline_fixture;

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn reference(id: &str, source: &str) -> PortableExportReference {
        PortableExportReference {
            id: id.into(),
            kind: "attachment".into(),
            source: source.into(),
            model_params: None,
            location: Some("5行".into()),
            issue: None,
        }
    }

    fn request(resources: Vec<PortableExportReference>) -> PortableExportRequest {
        PortableExportRequest {
            title: "資料".into(),
            file_path: None,
            html: "<p>資料</p>".into(),
            css: String::new(),
            runtime: String::new(),
            resources,
        }
    }

    #[test]
    fn asks_for_a_base_only_when_a_source_needs_one() {
        assert!(needs_base(&reference("a", "../添付.pdf")));
        assert!(needs_base(&reference("a", "photo.jpg")));
        for source in [
            "https://example.org/a",
            "file:///book.mov",
            "data:image/png;base64,AA==",
        ] {
            assert!(!needs_base(&reference("a", source)));
        }
        let mut failed = reference("a", "Diagram");
        failed.issue = Some("failed".into());
        assert!(!needs_base(&failed));
    }

    #[test]
    fn snapshots_are_private_to_each_window_and_cannot_be_reused_after_discard() {
        let jobs = ExportJobs::default();
        let first = jobs.begin("main", "first");
        let (old, _) = prepare(request(vec![]), None, "first".into(), first.clone()).unwrap();
        let current = jobs.begin("main", "current");
        assert!(first.check().is_err());
        assert!(!jobs.put("main", "first", old));
        let (prepared, _) =
            prepare(request(vec![]), None, "current".into(), current.clone()).unwrap();
        assert!(jobs.put("main", "current", prepared));
        assert!(jobs.take("other", "current").is_err());
        jobs.discard("main", "first");
        assert!(current.check().is_ok());
        let prepared = jobs.take("main", "current").unwrap();
        assert!(jobs.take("main", "current").is_err());
        assert!(jobs.put("main", "current", prepared));
        jobs.remove_window("main");
        assert!(current.check().is_err());
        assert!(jobs.take("main", "current").is_err());
    }

    #[test]
    fn captures_the_reviewed_bytes_once_and_keeps_missing_diagnostics_private() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path();
        fs::create_dir(dir.join("other")).unwrap();
        fs::write(dir.join("a.bin"), b"abc").unwrap();
        fs::write(dir.join("other/b.bin"), b"abc").unwrap();
        fs::write(dir.join("other/a.bin"), b"def").unwrap();
        let (prepared, review) = prepare(
            request(vec![
                reference("a", "a.bin"),
                reference("b", "other/b.bin"),
                reference("c", "other/a.bin"),
                reference("d", "other/missing.pdf"),
            ]),
            Some(dir),
            "test".into(),
            Default::default(),
        )
        .unwrap();
        assert_eq!(review.entries.len(), 4);
        assert!(review.entries[3].issue.is_some());
        assert_eq!(review.entries[3].location.as_deref(), Some("5行"));
        assert_eq!(review.total_bytes, 6);
        fs::write(dir.join("a.bin"), b"changed").unwrap();
        let out = dir.join("report.html");
        fs::write(&out, "old").unwrap();
        assert!(prepared.save(&out, false, false).is_err());
        assert_eq!(fs::read_to_string(&out).unwrap(), "old");
        prepared.save(&out, true, false).unwrap();
        let html = fs::read_to_string(&out).unwrap();
        assert_eq!(review.estimated_html_bytes, html.len() as u64);
        assert_eq!(html.matches(">YWJj</script>").count(), 1);
        assert_eq!(html.matches(">ZGVm</script>").count(), 1);
        assert!(html.contains("missing.pdf"));
        assert!(!html.contains("other/"));
        assert!(!html.contains(&dir.file_name().unwrap().to_string_lossy().to_string()));
    }
}
