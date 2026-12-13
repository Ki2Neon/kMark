use serde::Serialize;
use tauri::{Manager, State, WebviewWindow};

use crate::AppState;

/// The isolated desktop test selects a destination without showing an OS dialog.
pub(crate) fn portable_export_path() -> Option<std::path::PathBuf> {
    if std::env::var("KMARK_E2E_PORTABLE_EXPORT").as_deref() != Ok("1") {
        return None;
    }
    Some(std::path::PathBuf::from(std::env::var_os("KMARK_E2E_DATA_DIR")?).join("portable.html"))
}

/// Keep WebView2 active on unattended Windows desktops. This only emulates the
/// top-level window's activation. DOM focus and selection remain editor-driven.
#[cfg(windows)]
pub(crate) fn enable_background_input(window: &WebviewWindow) -> tauri::Result<()> {
    use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
    use windows::core::w;

    window.with_webview(|platform| {
        let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|status, _| {
            if let Err(error) = status {
                eprintln!("WebView2 focus emulation failed: {error}");
            }
            Ok(())
        }));
        // SAFETY: with_webview runs on the owning UI thread. WebView2 takes
        // a reference to the callback and both parameter strings are static.
        let result = unsafe {
            platform.controller().CoreWebView2().and_then(|view| {
                view.CallDevToolsProtocolMethod(
                    w!("Emulation.setFocusEmulationEnabled"),
                    w!(r#"{"enabled":true}"#),
                    &handler,
                )
            })
        };
        if let Err(error) = result {
            eprintln!("WebView2 focus emulation unavailable: {error}");
        }
    })
}

/// Read the live setting so a working DOM fallback cannot conceal a failed
/// WebView2 initialization. This command exists only in Windows E2E builds.
#[cfg(windows)]
#[tauri::command]
pub async fn get_e2e_default_context_menus_enabled(window: WebviewWindow) -> Result<bool, String> {
    let (sender, receiver) = tokio::sync::oneshot::channel();
    window
        .with_webview(move |platform| {
            let mut enabled = windows::core::BOOL::default();
            // SAFETY: the controller remains on the UI thread and the output
            // pointer is valid until the synchronous property read returns.
            let result = unsafe {
                platform
                    .controller()
                    .CoreWebView2()
                    .and_then(|view| view.Settings())
                    .and_then(|settings| settings.AreDefaultContextMenusEnabled(&mut enabled))
            };
            let _ = sender.send(
                result
                    .map(|()| enabled.as_bool())
                    .map_err(|e| e.to_string()),
            );
        })
        .map_err(|e| e.to_string())?;
    receiver.await.map_err(|e| e.to_string())?
}

/// Read-only state projected from the live application. No test may mutate Core state through it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct E2eDebugSnapshot {
    instance_id: String,
    app_config_dir: Option<String>,
    window_visible: Option<bool>,
    session_id: Option<String>,
    document_revision: Option<u64>,
    preview_revision: Option<u64>,
    last_operation_id: Option<String>,
    last_operation_revision: Option<u64>,
    dirty: Option<bool>,
    active_document: Option<String>,
    pending_jobs: usize,
}

#[tauri::command]
pub fn get_e2e_debug_snapshot(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> E2eDebugSnapshot {
    let session = state.application.session_for_window(window.label());
    let session_id = session.as_ref().map(|session| session.session_id.clone());
    let preview_revision = session_id
        .as_deref()
        .and_then(|session_id| state.application.preview_revision(session_id));
    let last_operation = session_id
        .as_deref()
        .and_then(|session_id| state.application.last_applied_batch(session_id));
    E2eDebugSnapshot {
        instance_id: state.application.instance_id().to_owned(),
        app_config_dir: crate::infra::app_config_dir(&window.app_handle())
            .ok()
            .map(|path| path.to_string_lossy().into_owned()),
        window_visible: window.is_visible().ok(),
        session_id,
        document_revision: session.as_ref().map(|session| session.revision),
        preview_revision,
        last_operation_id: last_operation
            .as_ref()
            .map(|(client_id, batch_id, _)| format!("{client_id}:{batch_id}")),
        last_operation_revision: last_operation.map(|(_, _, revision)| revision),
        dirty: session.as_ref().map(|session| session.is_dirty),
        active_document: session.and_then(|session| session.file_path),
        pending_jobs: state.preview_jobs.pending_count(),
    }
}
