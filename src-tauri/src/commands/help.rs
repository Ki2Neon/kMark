use super::error::CommandErrorPayload;
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const PREFIX: &str = "help-";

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
