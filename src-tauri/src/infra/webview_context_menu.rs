//! Desktop WebView policy shared by application windows, embedded browsers
//! and their child frames. No IPC permissions are needed by the document.
use tauri::{plugin::Builder, plugin::TauriPlugin, Runtime};

pub(crate) fn init<R: Runtime>() -> TauriPlugin<R> {
    let plugin = Builder::new("webview-context-menu")
        .js_init_script_on_all_frames(include_str!("webview_context_menu.js"));
    #[cfg(windows)]
    let plugin = plugin.on_webview_ready(disable_native_menu);
    plugin.build()
}

/// WebView2 also has native context menus that do not pass through the DOM.
/// Keep the JS fallback active even if the platform rejects this setting.
#[cfg(windows)]
fn disable_native_menu<R: Runtime>(webview: tauri::Webview<R>) {
    if let Err(error) = webview.with_webview(|platform| {
        // SAFETY: with_webview executes on the controller's owning UI thread.
        let result = unsafe {
            platform
                .controller()
                .CoreWebView2()
                .and_then(|view| view.Settings())
                .and_then(|settings| settings.SetAreDefaultContextMenusEnabled(false))
        };
        if let Err(error) = result {
            eprintln!("Could not disable WebView2 default context menus: {error}");
        }
    }) {
        eprintln!("Could not access WebView2 context menu settings: {error}");
    }
}
