use super::error::CommandErrorPayload;
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const PREFIX: &str = "help-";

// Cargo's source version is a placeholder. Only the packaging workflow
// supplies a release tag, and it must agree with the installed Tauri version.
fn installed_tag(tag: Option<&str>, version: &str) -> Option<String> {
    tag.filter(|tag| {
        tag.strip_prefix('v') == Some(version)
            && kmark_core::release::ReleaseVersion::parse_tag(tag).is_some()
    })
    .map(str::to_owned)
}

#[tauri::command]
pub fn get_installed_release(app: tauri::AppHandle) -> Option<String> {
    installed_tag(
        option_env!("KMARK_RELEASE_TAG"),
        &app.package_info().version.to_string(),
    )
}

fn require_editor(window: &WebviewWindow) -> Result<(), CommandErrorPayload> {
    if window.label() != crate::MAIN_WINDOW_LABEL
        && !window
            .label()
            .starts_with(crate::TRAY_UNTITLED_WINDOW_LABEL_PREFIX)
    {
        return Err(CommandErrorPayload::new(
            "invalid_editor_window",
            "Only an editor can request this action",
        ));
    }
    Ok(())
}

/// The in-app link viewer disables downloads. Only these two fixed project
/// destinations can open in the system browser after an explicit click.
#[tauri::command]
pub fn open_kmark_project(
    window: WebviewWindow,
    releases: bool,
) -> Result<(), CommandErrorPayload> {
    require_editor(&window)?;
    let url = if releases {
        "https://github.com/Ki2Neon/kMark/releases/latest"
    } else {
        "https://github.com/Ki2Neon/kMark"
    };
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|_| {
        CommandErrorPayload::new("project_open_failed", "外部リンクを開けませんでした。")
    })
}

#[tauri::command]
pub async fn check_for_updates(
    window: WebviewWindow,
) -> Result<kmark_contract::UpdateCheckPayload, CommandErrorPayload> {
    require_editor(&window)?;
    let installed = get_installed_release(window.app_handle().clone());
    Ok(crate::infra::release_check::check(installed.as_deref()).await)
}

/// Only an editor can open a local handbook, never an arbitrary URL.
#[tauri::command]
pub async fn open_help_window(
    window: WebviewWindow,
    channel: String,
) -> Result<(), CommandErrorPayload> {
    if channel.len() != 32
        || !channel.bytes().all(|c| c.is_ascii_hexdigit())
        || window.label().starts_with(PREFIX)
    {
        return Err(CommandErrorPayload::new(
            "invalid_help_channel",
            "Invalid help channel",
        ));
    }
    let label = format!("{PREFIX}{channel}");
    let failure = |e: tauri::Error| {
        CommandErrorPayload::with_detail(
            "help_open_failed",
            "説明書を開けませんでした。",
            e.to_string(),
        )
    };
    let help = if let Some(help) = window.get_webview_window(&label) {
        help.unminimize().map_err(failure)?;
        help
    } else {
        WebviewWindowBuilder::new(
            window.app_handle(),
            label,
            WebviewUrl::App("help.html".into()),
        )
        .title(super::ui_language::current(&window).labels().help)
        .initialization_script(format!("window.__KMARK_HELP_ID__ = '{channel}';"))
        .inner_size(1030.0, 790.0)
        .min_inner_size(340.0, 340.0)
        // Request focus once, after the WebView2 controller exists.
        .focused(false)
        .build()
        .map_err(failure)?
    };
    help.set_focus().map_err(failure)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_identity_requires_an_exact_packaging_tag() {
        assert_eq!(installed_tag(None, "1.0.0"), None);
        assert_eq!(installed_tag(Some("v0.0.19"), "1.0.0"), None);
        assert_eq!(
            installed_tag(Some("v0.0.19"), "0.0.19").as_deref(),
            Some("v0.0.19")
        );
    }
}
