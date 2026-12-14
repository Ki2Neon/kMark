//! Desktop adapter. Only the calling window's current session can supply
//! relative assets. File pickers never run while holding the library lock.
use super::{file_open::resolve_dialog_path, CommandErrorPayload};
use crate::{infra, AppState};
use fs2::FileExt;
use kmark_contract::{TemplateActionPayload as Action, TemplateResultPayload};
use kmark_templates::{Assets, MAX_BYTES};
use std::{
    fs::{self, File},
    io::{Read, Write},
    path::Path,
};
use tauri::{Manager, Window};
use tauri_plugin_dialog::DialogExt;

type Result<T> = std::result::Result<T, String>;

fn bounded_read(path: &Path) -> Result<Vec<u8>> {
    let file = File::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let mut buffer = Vec::new();
    if !file
        .metadata()
        .is_ok_and(|m| m.is_file() && m.len() <= MAX_BYTES as u64)
    {
        return Err("Invalid file or file too large".into());
    }
    file.take(MAX_BYTES as u64 + 1)
        .read_to_end(&mut buffer)
        .map_err(|e| e.to_string())?;
    if buffer.len() > MAX_BYTES {
        return Err("File too large".into());
    }
    Ok(buffer)
}

fn read_asset(base: Option<&Path>, name: &str) -> Result<Vec<u8>> {
    let root = base
        .ok_or_else(|| format!("Missing asset: {name}"))?
        .canonicalize()
        .map_err(|e| e.to_string())?;
    let path = root
        .join(name)
        .canonicalize()
        .map_err(|_| format!("Missing asset: {name}"))?;
    if !path.starts_with(root) {
        return Err(format!("Asset outside document directory: {name}"));
    }
    bounded_read(&path)
}

fn atomic_write(path: &Path, data: &[u8], replace: bool) -> Result<()> {
    let parent = path.parent().ok_or("Missing destination")?;
    let mut file = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
    file.write_all(data)
        .and_then(|_| file.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    if replace {
        file.persist(path)
    } else {
        file.persist_noclobber(path)
    }
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Every application gets an independent directory. Roll back only our newly
/// created files on failure, never existing document or attachment paths.
fn materialize(path: &Path, content: &str, files: &Assets, insert: bool) -> Result<String> {
    let parent = path.parent().ok_or("Missing document directory")?;
    let folder = tempfile::Builder::new()
        .prefix("assets-")
        .tempdir_in(parent)
        .map_err(|e| e.to_string())?;
    let name = folder
        .path()
        .file_name()
        .and_then(|p| p.to_str())
        .ok_or("Invalid directory")?;
    let text = kmark_templates::rebase(content, name)?;
    for (key, data) in files {
        kmark_templates::checked_path(key)?;
        let target = folder.path().join(key);
        fs::create_dir_all(target.parent().unwrap()).map_err(|e| e.to_string())?;
        File::create_new(&target)
            .and_then(|mut f| f.write_all(data))
            .map_err(|e| e.to_string())?;
    }
    if !insert {
        atomic_write(path, text.as_bytes(), false)?
    }
    let _ = folder.keep();
    Ok(text)
}

fn run(
    window: Window,
    mut action: Action,
    version: String,
    session_id: Option<String>,
    revision: Option<u64>,
) -> Result<Option<TemplateResultPayload>> {
    let app = window.app_handle();
    let storage = infra::app_config_dir(app)
        .map_err(|e| e.to_string())?
        .join("templates");
    let session = if matches!(
        action,
        Action::Add { .. } | Action::Overwrite { .. } | Action::Apply { insert: true, .. }
    ) && session_id.is_some()
    {
        Some(
            window
                .state::<AppState>()
                .application
                .template_document_snapshot(
                    window.label(),
                    session_id.as_deref().ok_or("Missing session")?,
                    revision.ok_or("Missing revision")?,
                )
                .map_err(|e| e.to_string())?,
        )
    } else {
        None
    };
    if let (Some(current), Action::Add { content, .. } | Action::Overwrite { content, .. }) =
        (&session, &mut action)
    {
        content.clone_from(&current.content);
    }
    let doc = session
        .as_ref()
        .and_then(|s| s.file_path.as_deref())
        .map(Path::new);
    let import = matches!(action, Action::Import);
    let export = matches!(action, Action::Export { .. });
    let apply = if let Action::Apply { insert, .. } = &action {
        Some(*insert)
    } else {
        None
    };
    let mut archive = vec![];
    let mut output = None;
    if import || export {
        let picker = app.dialog().file().add_filter("ZIP", &["zip"]);
        let Some(file) = (if import {
            picker.blocking_pick_file()
        } else {
            picker.set_file_name("templates.zip").blocking_save_file()
        }) else {
            return Ok(None);
        };
        let file = resolve_dialog_path(file).map_err(|e| e.message().to_owned())?;
        if !has_extension(&file, "zip") {
            return Err("Expected .zip".into());
        }
        if import {
            archive = bounded_read(&file)?
        } else {
            output = Some(file)
        }
    }
    let mut outcome = {
        fs::create_dir_all(&storage).map_err(|e| e.to_string())?;
        let lock = File::options()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(storage.join("library.lock"))
            .map_err(|e| e.to_string())?;
        FileExt::lock_exclusive(&lock).map_err(|e| e.to_string())?;
        let path = storage.join("library.zip");
        let bytes = if path.try_exists().map_err(|e| e.to_string())? {
            bounded_read(&path)?
        } else {
            vec![]
        };
        let result = kmark_templates::execute(&bytes, &version, action, &archive, |name| {
            read_asset(doc.and_then(Path::parent), name)
        })?;
        if let Some(data) = &result.library {
            atomic_write(&path, data, true)?
        }
        result
    };
    if let (Some(data), Some(path)) = (outcome.export, output) {
        if path.parent().and_then(|dir| dir.canonicalize().ok()) == storage.canonicalize().ok() {
            return Err("Choose a directory outside the template library".into());
        }
        atomic_write(&path, &data, true)?;
    }
    if let Some(insert) = apply.filter(|_| !outcome.assets.is_empty()) {
        let result = &mut outcome.result;
        let target = if insert {
            doc.ok_or("Save the current document first")?.to_path_buf()
        } else {
            let name = &result
                .entries
                .iter()
                .find(|e| Some(&e.id) == result.selected.as_ref())
                .ok_or("Template not found")?
                .name;
            let Some(file) = app
                .dialog()
                .file()
                .add_filter("Markdown", &["md"])
                .set_file_name(format!("{name}.md"))
                .blocking_save_file()
            else {
                return Ok(None);
            };
            let path = resolve_dialog_path(file).map_err(|e| e.message().to_owned())?;
            if !has_extension(&path, "md") {
                return Err("Expected .md".into());
            }
            if path.exists() {
                return Err("Choose a new Markdown filename".into());
            }
            result.file_path = Some(path.to_string_lossy().into_owned());
            path
        };
        result.content = Some(materialize(
            &target,
            result.content.as_deref().unwrap_or_default(),
            &outcome.assets,
            insert,
        )?);
    }
    Ok(Some(outcome.result))
}

fn has_extension(path: &Path, extension: &str) -> bool {
    path.extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case(extension))
}

#[tauri::command]
pub async fn template_action(
    window: Window,
    action: Action,
    version: String,
    session_id: Option<String>,
    revision: Option<u64>,
) -> std::result::Result<Option<TemplateResultPayload>, CommandErrorPayload> {
    tauri::async_runtime::spawn_blocking(move || run(window, action, version, session_id, revision))
        .await
        .map_err(|e| CommandErrorPayload::new("template_worker", e.to_string()))?
        .map_err(|e| CommandErrorPayload::new("template_error", e))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nested_assets_keep_their_references_and_never_overwrite_existing_documents() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("工事.md");
        let assets = Assets::from([("photos/item.png".into(), vec![1, 2])]);
        let src = "![検査](photos/item.png)";
        let text = materialize(&path, src, &assets, false).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), text);
        let relative = text.split_once("](").unwrap().1.trim_end_matches(')');
        assert_eq!(read_asset(path.parent(), relative).unwrap(), vec![1, 2]);
        assert!(materialize(&path, "x", &assets, false).is_err());
        let insert = materialize(&path, src, &assets, true).unwrap();
        assert_ne!(insert, text);
        assert_eq!(fs::read_to_string(&path).unwrap(), text);
        assert_eq!(fs::read_dir(temp.path()).unwrap().count(), 3);
    }
}
