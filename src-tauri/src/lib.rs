mod commands;
mod dto;
mod infra;
mod portable_export;
mod ports;
mod usecase;

use std::{
    collections::HashMap,
    env,
    ffi::OsStr,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc, Mutex, MutexGuard,
    },
};

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tokio::sync::Mutex as AsyncMutex;

use infra::{
    load_desktop_layout_preferences, load_editor_draft, load_editor_preferences,
    load_preview_preferences, load_recent_files, load_theme_preferences, persist_window_state,
    restore_window_state, DeferredApplicationEventSink, ExternalApiFileRepository,
    ExternalApiRuntime, FileSystemAssetRepository, FileSystemMarkdownDocumentRepository,
    InMemoryOpenRequestQueue, JsonStateStoreError, TauriPreviewJobService, TrayCommandKind,
    TrayCoordinator, TrayCoordinatorError, SUB_WINDOW_REGISTRY_HEARTBEAT_INTERVAL,
    TRAY_COORDINATOR_POLL_INTERVAL,
};
use kmark_application::{ApplicationEvent, ApplicationService, RegisteredRoot};
use kmark_core::{
    DesktopLayoutPreferences, EditorPreferences, PreviewPreferences, RecentFiles, StoredEdit,
    ThemePreferences,
};
use usecase::{collect_markdown_file_paths, enqueue_markdown_open_requests, AppExitCoordinator};

pub(crate) const MAIN_WINDOW_LABEL: &str = "main";
const TRAY_ICON_ID: &str = "main-tray";
const TRAY_QUIT_MENU_ITEM_ID: &str = "tray-quit";
pub(crate) const TRAY_UNTITLED_WINDOW_LABEL_PREFIX: &str = "tray-untitled";
pub(crate) const SUB_WINDOW_LABEL_PREFIX: &str = "subwindow-";
const AUTOSTART_HIDDEN_ARG: &str = "--autostart-hidden";
const WINDOW_CLOSE_REQUESTED_EVENT: &str = "window-close-requested";

fn halt_for_unsupported_state_schema(app: &tauri::App, error: &JsonStateStoreError) -> bool {
    if !error.is_unsupported_schema_version() {
        return false;
    }

    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main_window.hide();
    }

    let app_handle = app.handle().clone();
    app.dialog()
        .message(format!(
            "保存データは新しい版の kMark で作成されています。\nデータを上書きせず終了します。\n\n{error}"
        ))
        .title("kMark - 保存データ互換性エラー")
        .kind(MessageDialogKind::Error)
        .show(move |_| {
            app_handle
                .state::<AppState>()
                .should_exit
                .store(true, Ordering::SeqCst);
            app_handle.exit(1);
        });
    true
}

#[derive(Debug, thiserror::Error)]
enum TrayRuntimeError {
    #[error(transparent)]
    Coordinator(#[from] TrayCoordinatorError),
    #[error(transparent)]
    Tauri(#[from] tauri::Error),
}

pub(crate) struct AppState {
    pub(crate) application: Arc<ApplicationService>,
    pub(crate) application_event_sink: Arc<DeferredApplicationEventSink>,
    pub(crate) external_api_preferences: Mutex<dto::ExternalApiPreferencesPayload>,
    pub(crate) external_api_runtime: AsyncMutex<ExternalApiRuntime>,
    pub(crate) preview_jobs: Arc<TauriPreviewJobService>,
    pub(crate) asset_repository: FileSystemAssetRepository,
    pub(crate) markdown_document_repository: FileSystemMarkdownDocumentRepository,
    pub(crate) markdown_document_watches:
        Arc<Mutex<HashMap<String, commands::file_open::WatchedMarkdownDocument>>>,
    pub(crate) markdown_document_io_gate: Arc<Mutex<()>>,
    pub(crate) next_markdown_document_watch_generation: AtomicU64,
    pub(crate) open_request_queue: InMemoryOpenRequestQueue,
    pub(crate) theme_preferences: Mutex<ThemePreferences>,
    pub(crate) desktop_layout_preferences: Mutex<DesktopLayoutPreferences>,
    pub(crate) editor_preferences: Mutex<EditorPreferences>,
    pub(crate) startup_memos: commands::memo::StartupMemos,
    pub(crate) editor_draft: Mutex<Option<StoredEdit>>,
    pub(crate) preview_preferences: Mutex<PreviewPreferences>,
    pub(crate) recent_files: Mutex<RecentFiles>,
    pub(crate) sub_window_sources: Mutex<HashMap<String, dto::SubWindowStatePayload>>,
    pub(crate) sub_window_browser_tokens: Mutex<HashMap<String, String>>,
    pub(crate) app_exit_coordinator: Mutex<AppExitCoordinator>,
    pub(crate) should_exit: AtomicBool,
    pub(crate) next_untitled_window_sequence: AtomicU64,
    pub(crate) next_sub_window_sequence: AtomicU64,
    pub(crate) next_sandbox_browser_sequence: AtomicU64,
}

impl AppState {
    fn new(
        application: Arc<ApplicationService>,
        application_event_sink: Arc<DeferredApplicationEventSink>,
        instance_id: String,
    ) -> Self {
        Self {
            application,
            application_event_sink,
            external_api_preferences: Mutex::new(dto::ExternalApiPreferencesPayload::default()),
            external_api_runtime: AsyncMutex::new(ExternalApiRuntime::new(instance_id)),
            preview_jobs: Arc::new(TauriPreviewJobService::default()),
            asset_repository: FileSystemAssetRepository,
            markdown_document_repository: FileSystemMarkdownDocumentRepository,
            markdown_document_watches: Arc::new(Mutex::new(HashMap::new())),
            markdown_document_io_gate: Arc::new(Mutex::new(())),
            next_markdown_document_watch_generation: AtomicU64::new(1),
            open_request_queue: InMemoryOpenRequestQueue::default(),
            theme_preferences: Mutex::new(ThemePreferences::default()),
            desktop_layout_preferences: Mutex::new(DesktopLayoutPreferences::default()),
            editor_preferences: Mutex::new(EditorPreferences::default()),
            startup_memos: commands::memo::StartupMemos::default(),
            editor_draft: Mutex::new(None),
            preview_preferences: Mutex::new(PreviewPreferences::default()),
            recent_files: Mutex::new(RecentFiles::default()),
            sub_window_sources: Mutex::new(HashMap::new()),
            sub_window_browser_tokens: Mutex::new(HashMap::new()),
            app_exit_coordinator: Mutex::new(AppExitCoordinator::default()),
            should_exit: AtomicBool::new(false),
            next_untitled_window_sequence: AtomicU64::new(0),
            next_sub_window_sequence: AtomicU64::new(0),
            next_sandbox_browser_sequence: AtomicU64::new(0),
        }
    }
}

fn show_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main_window.show();
        let _ = main_window.unminimize();
    }
}

fn focus_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if keep_e2e_window_hidden() {
        return;
    }
    show_main_window(app);

    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main_window.set_focus();
    }
}

fn keep_e2e_window_hidden() -> bool {
    cfg!(feature = "e2e") && env::var_os("KMARK_E2E_KEEP_WINDOW_HIDDEN").is_some()
}

fn should_start_hidden() -> bool {
    env::args_os()
        .skip(1)
        .any(|arg| arg == OsStr::new(AUTOSTART_HIDDEN_ARG))
}

fn create_main_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> tauri::Result<tauri::WebviewWindow<R>> {
    WebviewWindowBuilder::new(app, MAIN_WINDOW_LABEL, WebviewUrl::App("index.html".into()))
        .title("untitled")
        .inner_size(1280.0, 860.0)
        .min_inner_size(50.0, 50.0)
        // WebView2 can reject MoveFocus during creation on a locked Windows
        // desktop. focus_main_window requests focus after the window is shown.
        .focused(false)
        .visible(false)
        .build()
}

fn create_tray_editor_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<(), commands::CommandErrorPayload> {
    let state = app.state::<AppState>();
    let preferences = commands::editor_preferences::reload_editor_preferences(app, &state);
    if commands::app_exit::is_app_exit_in_progress(app) {
        return Ok(());
    }
    let label = next_untitled_window_label(app);
    let startup_memo = state.startup_memos.register(&label)?;
    let visible = !keep_e2e_window_hidden();
    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title("untitled")
        .inner_size(1280.0, 860.0)
        .min_inner_size(50.0, 50.0)
        .visible(visible)
        .focused(visible)
        .build()
        .map_err(|error| {
            state.startup_memos.remove(&label);
            commands::CommandErrorPayload::with_detail(
                "tray_editor_window_failed",
                "トレイから編集画面を開けませんでした。",
                error.to_string(),
            )
        })?;

    match preferences {
        Ok(preferences) => commands::memo::prepare_startup_memo(startup_memo, Some(&preferences)),
        Err(error) => {
            startup_memo.send_replace(Some(Err(error)));
        }
    }

    if visible {
        let _ = window.set_focus();
    }

    Ok(())
}

pub(crate) fn open_external_session_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    session_id: &str,
) -> tauri::Result<()> {
    let label = next_untitled_window_label(app);
    let url = format!("index.html?kmarkSessionId={session_id}");
    let visible = !keep_e2e_window_hidden();
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(url.into()))
        .title("untitled")
        .inner_size(1280.0, 860.0)
        .min_inner_size(50.0, 50.0)
        .visible(visible)
        .focused(visible)
        .build()?;
    Ok(())
}

fn next_untitled_window_label<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> String {
    let state = app.state::<AppState>();
    let next_sequence = state
        .next_untitled_window_sequence
        .fetch_add(1, Ordering::SeqCst)
        + 1;

    format!("{TRAY_UNTITLED_WINDOW_LABEL_PREFIX}-{next_sequence}")
}

fn request_tray_editor_window<R: tauri::Runtime + 'static>(app: &tauri::AppHandle<R>) {
    if commands::app_exit::is_app_exit_in_progress(app) {
        return;
    }

    let app_handle = app.clone();

    std::thread::spawn(move || {
        if let Err(error) = create_tray_editor_window(&app_handle) {
            eprintln!("failed to create tray editor window: {error:?}");
        }
    });
}

#[cfg(desktop)]
fn create_tray<R: tauri::Runtime + 'static>(app: &tauri::AppHandle<R>) -> tauri::Result<()> {
    let quit_item = MenuItem::with_id(
        app,
        TRAY_QUIT_MENU_ITEM_ID,
        commands::ui_language::current(app).labels().quit,
        true,
        None::<&str>,
    )?;
    let menu = Menu::with_items(app, &[&quit_item])?;

    #[cfg(windows)]
    let icon = infra::windows_icon::tray_image(app);
    #[cfg(not(windows))]
    let icon = app
        .default_window_icon()
        .ok_or_else(|| tauri::Error::AssetNotFound("default window icon".into()))?
        .clone();

    let _ = TrayIconBuilder::with_id(TRAY_ICON_ID)
        .icon(icon)
        .tooltip("kMark")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            TRAY_QUIT_MENU_ITEM_ID => {
                commands::app_exit::request_app_exit(app);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray: &tauri::tray::TrayIcon<R>, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                request_tray_editor_window(tray.app_handle());
            }
        })
        .build(app)?;

    // Tray ownership may transfer to this process after the editor has started.
    // Register the item and apply the latest preference on the UI thread.
    let owner = app.clone();
    app.run_on_main_thread(move || {
        owner.manage(quit_item.clone());
        let label = commands::ui_language::current(&owner).labels().quit;
        if let Err(error) = quit_item.set_text(label) {
            eprintln!("failed to update tray menu: {error}");
        }
    })
}

fn queue_markdown_open_requests<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    file_paths: Vec<PathBuf>,
) {
    if file_paths.is_empty() {
        return;
    }

    let state = app.state::<AppState>();

    if enqueue_markdown_open_requests(&state.open_request_queue, file_paths).is_err() {
        return;
    }

    focus_main_window(app);
}

fn handle_startup_document<R: tauri::Runtime>(app: &tauri::AppHandle<R>, start_hidden: bool) {
    let current_dir = env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    let file_paths = collect_markdown_file_paths(env::args_os(), &current_dir);
    let state = app.state::<AppState>();

    let preferences = state.editor_preferences.lock();
    let memo_preferences = preferences
        .as_deref()
        .ok()
        .filter(|_| !start_hidden && file_paths.is_empty());
    if let Ok(Some(sender)) = state.startup_memos.get(MAIN_WINDOW_LABEL) {
        commands::memo::prepare_startup_memo(sender, memo_preferences);
    }
    drop(preferences);

    queue_markdown_open_requests(app, file_paths);
}

#[cfg(desktop)]
fn handle_tray_command<R: tauri::Runtime>(app: &tauri::AppHandle<R>, command: TrayCommandKind) {
    match command {
        TrayCommandKind::ShowAll => {
            // Keep stale commands from older versions inert instead of restoring hidden windows.
        }
        TrayCommandKind::QuitAll => {
            commands::app_exit::request_app_exit(app);
        }
    }
}

#[cfg(desktop)]
fn lock_tray_coordinator<'a>(
    coordinator: &'a Arc<Mutex<TrayCoordinator>>,
) -> MutexGuard<'a, TrayCoordinator> {
    match coordinator.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    }
}

#[cfg(desktop)]
fn maybe_register_tray<R: tauri::Runtime + 'static>(
    app: &tauri::AppHandle<R>,
    coordinator: &Arc<Mutex<TrayCoordinator>>,
) -> Result<(), TrayRuntimeError> {
    let needs_tray_registration = {
        let mut coordinator = lock_tray_coordinator(coordinator);
        let _ = coordinator.try_claim_ownership(app)?;
        coordinator.needs_tray_registration()
    };

    if !needs_tray_registration {
        return Ok(());
    }

    create_tray(app)?;
    lock_tray_coordinator(coordinator).mark_tray_registered();

    Ok(())
}

#[cfg(desktop)]
fn start_tray_coordinator<R: tauri::Runtime + 'static>(
    app: &tauri::AppHandle<R>,
) -> Result<(), TrayRuntimeError> {
    let coordinator = Arc::new(Mutex::new(TrayCoordinator::initialize(app)?));

    maybe_register_tray(app, &coordinator)?;

    let worker_app = app.clone();
    let worker_coordinator = Arc::clone(&coordinator);
    #[cfg(windows)]
    let mut tray_pixels = infra::windows_icon::tray_pixels(app);
    std::thread::spawn(move || loop {
        if worker_app
            .state::<AppState>()
            .should_exit
            .load(Ordering::SeqCst)
        {
            break;
        }

        if let Err(error) = maybe_register_tray(&worker_app, &worker_coordinator) {
            eprintln!("failed to register tray owner: {error}");
        }
        // The tray owner can run without any windows receiving DPI events.
        #[cfg(windows)]
        infra::windows_icon::refresh_tray(&worker_app, TRAY_ICON_ID, &mut tray_pixels);

        let pending_command = {
            let mut coordinator = lock_tray_coordinator(&worker_coordinator);
            match coordinator.take_pending_command(&worker_app) {
                Ok(command) => command,
                Err(error) => {
                    eprintln!("failed to poll tray command: {error}");
                    None
                }
            }
        };

        if let Some(command) = pending_command {
            handle_tray_command(&worker_app, command);
        }

        std::thread::sleep(TRAY_COORDINATOR_POLL_INTERVAL);
    });

    Ok(())
}

fn start_sub_window_registry_worker<R: tauri::Runtime + 'static>(app: &tauri::AppHandle<R>) {
    let worker_app = app.clone();

    std::thread::spawn(move || loop {
        if worker_app
            .state::<AppState>()
            .should_exit
            .load(Ordering::SeqCst)
        {
            break;
        }

        commands::sub_window::heartbeat_sub_window_sources(&worker_app);

        std::thread::sleep(SUB_WINDOW_REGISTRY_HEARTBEAT_INTERVAL);
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let instance_id = infra::generate_instance_id();
    let application_event_sink = Arc::new(DeferredApplicationEventSink::default());
    let application = Arc::new(ApplicationService::new(
        instance_id.clone(),
        Arc::new(ExternalApiFileRepository),
        application_event_sink.clone(),
    ));
    let builder = tauri::Builder::default().manage(AppState::new(
        application,
        application_event_sink,
        instance_id,
    ));

    #[cfg(desktop)]
    let builder = builder.plugin(infra::webview_context_menu::init());
    #[cfg(windows)]
    let builder = builder.plugin(infra::windows_icon::init());

    #[cfg(feature = "e2e")]
    let builder = builder
        .plugin(tauri_plugin_wdio::init())
        .plugin(tauri_plugin_wdio_webdriver::init());

    #[cfg(all(desktop, not(debug_assertions)))]
    let builder = builder.plugin(
        tauri_plugin_autostart::Builder::new()
            .args([AUTOSTART_HIDDEN_ARG])
            .app_name("kMark")
            .build(),
    );

    let builder = builder
        .manage(portable_export::ExportJobs::default())
        .manage(commands::presentation::Presentations::default())
        .manage(commands::ui_language::NativeLanguage::default())
        .plugin(tauri_plugin_dialog::init());

    let builder = builder
        .on_window_event(|window, event| match event {
            #[cfg(windows)]
            tauri::WindowEvent::ScaleFactorChanged { scale_factor, .. } => {
                infra::windows_icon::update_window(window, *scale_factor);
            }
            _ if window.label().starts_with(commands::help::PREFIX) => {}
            tauri::WindowEvent::Resized(_) => {
                if window.label() != MAIN_WINDOW_LABEL {
                    return;
                }

                if let Err(error) = persist_window_state(window.app_handle(), window) {
                    eprintln!("failed to persist main window state: {error}");
                }
            }
            tauri::WindowEvent::Focused(true) => {
                if window.label().starts_with(SUB_WINDOW_LABEL_PREFIX)
                    || window.label().starts_with(commands::presentation::PREFIX)
                {
                    return;
                }

                if let Err(error) =
                    commands::sub_window::set_active_sub_window_source_for_window_label(
                        window.app_handle(),
                        window.label(),
                    )
                {
                    eprintln!("failed to activate subwindow source: {}", error.message());
                }
                window
                    .app_handle()
                    .state::<AppState>()
                    .application
                    .activate_window(window.label());
            }
            tauri::WindowEvent::CloseRequested { api, .. } => {
                if window
                    .label()
                    .starts_with(commands::external_link::SANDBOX_BROWSER_LABEL_PREFIX)
                {
                    if let Some(webview_window) =
                        window.app_handle().get_webview_window(window.label())
                    {
                        commands::external_link::clear_sandbox_browser_browsing_data(
                            &webview_window,
                        );
                    }
                    return;
                }

                if window.label().starts_with(SUB_WINDOW_LABEL_PREFIX)
                    || window.label().starts_with(commands::presentation::PREFIX)
                {
                    commands::external_link::close_sub_window_external_browsers_for_window_label(
                        window.app_handle(),
                        window.label(),
                    );
                    commands::sub_window::remove_sub_window_state(
                        window.app_handle(),
                        window.label(),
                    );
                    return;
                }

                if window.label() == MAIN_WINDOW_LABEL {
                    if let Err(error) = persist_window_state(window.app_handle(), window) {
                        eprintln!("failed to persist main window state: {error}");
                    }
                }

                if !window
                    .app_handle()
                    .state::<AppState>()
                    .should_exit
                    .load(Ordering::SeqCst)
                {
                    api.prevent_close();
                    if let Err(error) =
                        window.emit_to(window.label(), WINDOW_CLOSE_REQUESTED_EVENT, ())
                    {
                        eprintln!("failed to request window close confirmation: {error}");
                    }
                }
            }
            tauri::WindowEvent::Destroyed => {
                commands::presentation::window_destroyed(window.app_handle(), window.label());
                if window.label().starts_with(SUB_WINDOW_LABEL_PREFIX)
                    || window.label().starts_with(commands::presentation::PREFIX)
                {
                    commands::external_link::close_sub_window_external_browsers_for_window_label(
                        window.app_handle(),
                        window.label(),
                    );
                    return;
                }
                window
                    .state::<portable_export::ExportJobs>()
                    .remove_window(window.label());
                window
                    .app_handle()
                    .state::<AppState>()
                    .startup_memos
                    .remove(window.label());
                commands::file_open::remove_markdown_document_watch(
                    &window.app_handle().state::<AppState>(),
                    window.label(),
                );
                window
                    .app_handle()
                    .state::<AppState>()
                    .application
                    .detach_window(window.label());
                if window
                    .label()
                    .starts_with(commands::external_link::SANDBOX_BROWSER_LABEL_PREFIX)
                {
                    commands::external_link::remove_sandbox_browser_data_directory(
                        window.app_handle(),
                        window.label(),
                    );
                    return;
                }

                commands::sub_window::remove_sub_window_source_for_window_label(
                    window.app_handle(),
                    window.label(),
                );
            }
            _ => {}
        })
        .setup(|app| {
            let app_handle = app.handle().clone();
            let start_hidden = should_start_hidden();
            app_handle
                .state::<AppState>()
                .preview_jobs
                .set_app(&app_handle);

            let event_app = app_handle.clone();
            app_handle
                .state::<AppState>()
                .application_event_sink
                .set_callback(Arc::new(move |event| match event {
                    ApplicationEvent::InstanceProposalCreated { proposal_id } => {
                        let _ = event_app.emit(
                            "external-proposal-created",
                            serde_json::json!({ "proposalId": proposal_id }),
                        );
                    }
                    ApplicationEvent::SessionProposalCreated {
                        session_id,
                        proposal_id,
                    } => {
                        let _ = event_app.emit(
                            "external-proposal-created",
                            serde_json::json!({
                                "proposalId": proposal_id,
                                "sessionId": session_id,
                            }),
                        );
                    }
                    ApplicationEvent::SessionChanged {
                        session_id,
                        revision,
                    } => {
                        let _ = event_app.emit(
                            "external-document-session-changed",
                            serde_json::json!({
                                "sessionId": session_id,
                                "revision": revision,
                            }),
                        );
                    }
                }));

            if !start_hidden {
                create_main_window(&app_handle)?;
            }

            if let Some(main_window) = app
                .get_webview_window(MAIN_WINDOW_LABEL)
                .filter(|_| !keep_e2e_window_hidden())
            {
                #[cfg(all(windows, feature = "e2e"))]
                commands::e2e_diagnostics::enable_background_input(&main_window)?;
                if let Err(error) = restore_window_state(&app_handle, &main_window) {
                    eprintln!("failed to restore main window state: {error}");
                }
            }

            match load_preview_preferences(&app_handle) {
                Ok(Some(preview_preferences)) => {
                    if let Ok(mut current_preview_preferences) =
                        app_handle.state::<AppState>().preview_preferences.lock()
                    {
                        *current_preview_preferences = preview_preferences;
                    }
                }
                Ok(None) => {}
                Err(error) => {
                    if halt_for_unsupported_state_schema(app, &error) {
                        return Ok(());
                    }
                    eprintln!("failed to load preview preferences: {error}");
                }
            }

            match load_theme_preferences(&app_handle) {
                Ok(Some(theme_preferences)) => {
                    if let Ok(mut current_theme_preferences) =
                        app_handle.state::<AppState>().theme_preferences.lock()
                    {
                        *current_theme_preferences = theme_preferences;
                    }
                }
                Ok(None) => {}
                Err(error) => {
                    if halt_for_unsupported_state_schema(app, &error) {
                        return Ok(());
                    }
                    eprintln!("failed to load theme preferences: {error}");
                }
            }

            match load_desktop_layout_preferences(&app_handle) {
                Ok(Some(desktop_layout_preferences)) => {
                    if let Ok(mut current_desktop_layout_preferences) = app_handle
                        .state::<AppState>()
                        .desktop_layout_preferences
                        .lock()
                    {
                        *current_desktop_layout_preferences = desktop_layout_preferences;
                    }
                }
                Ok(None) => {}
                Err(error) => {
                    if halt_for_unsupported_state_schema(app, &error) {
                        return Ok(());
                    }
                    eprintln!("failed to load desktop layout preferences: {error}");
                }
            }

            match load_editor_preferences(&app_handle) {
                Ok(Some(editor_preferences)) => {
                    if let Ok(mut current_editor_preferences) =
                        app_handle.state::<AppState>().editor_preferences.lock()
                    {
                        *current_editor_preferences = editor_preferences.clone();
                    }

                    if let Err(error) = commands::editor_preferences::sync_autostart_preference(
                        &app_handle,
                        &editor_preferences,
                    ) {
                        eprintln!("failed to sync autostart preference: {}", error.message());
                    }
                }
                Ok(None) => {}
                Err(error) => {
                    if halt_for_unsupported_state_schema(app, &error) {
                        return Ok(());
                    }
                    eprintln!("failed to load editor preferences: {error}");
                }
            }

            match load_editor_draft(&app_handle) {
                Ok(Some(editor_draft)) => {
                    if let Ok(mut current_editor_draft) =
                        app_handle.state::<AppState>().editor_draft.lock()
                    {
                        *current_editor_draft = Some(editor_draft);
                    }
                }
                Ok(None) => {}
                Err(error) => {
                    if halt_for_unsupported_state_schema(app, &error) {
                        return Ok(());
                    }
                    eprintln!("failed to load editor draft: {error}");
                }
            }

            match load_recent_files(&app_handle) {
                Ok(Some(recent_files)) => {
                    if let Ok(mut current_recent_files) =
                        app_handle.state::<AppState>().recent_files.lock()
                    {
                        *current_recent_files = recent_files;
                    }
                }
                Ok(None) => {}
                Err(error) => {
                    if halt_for_unsupported_state_schema(app, &error) {
                        return Ok(());
                    }
                    eprintln!("failed to load recent files: {error}");
                }
            }

            match infra::load_external_api_preferences(&app_handle) {
                Ok(Some(preferences)) => {
                    let roots = preferences
                        .roots
                        .iter()
                        .map(|root| RegisteredRoot {
                            id: root.id.clone(),
                            label: root.label.clone(),
                            path: PathBuf::from(&root.path),
                        })
                        .collect();
                    let state = app_handle.state::<AppState>();
                    state.application.replace_roots(roots);
                    if let Ok(mut current_preferences) = state.external_api_preferences.lock() {
                        *current_preferences = preferences.clone();
                    }
                    if preferences.enabled {
                        let application = state.application.clone();
                        let preview_jobs = state.preview_jobs.clone();
                        let runtime = &state.external_api_runtime;
                        if let Err(error) = tauri::async_runtime::block_on(async {
                            runtime
                                .lock()
                                .await
                                .start(&app_handle, application, preview_jobs)
                                .await
                        }) {
                            eprintln!("failed to start external API: {error}");
                        }
                    }
                }
                Ok(None) => {}
                Err(error) => {
                    if halt_for_unsupported_state_schema(app, &error) {
                        return Ok(());
                    }
                    eprintln!("failed to load external API preferences: {error}");
                }
            }

            #[cfg(desktop)]
            if !keep_e2e_window_hidden() {
                start_tray_coordinator(&app_handle)?;
            }

            start_sub_window_registry_worker(&app_handle);

            handle_startup_document(&app_handle, start_hidden);

            if !start_hidden {
                focus_main_window(&app_handle);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_exit::cancel_app_exit,
            commands::app_exit::complete_app_exit,
            commands::app_exit::complete_window_close,
            commands::app_exit::reveal_app_exit_confirmation,
            commands::templates::template_action,
            commands::asset_import::pick_markdown_asset,
            commands::asset_import::import_markdown_asset_data,
            commands::asset_import::import_markdown_asset_files,
            commands::asset_import::list_markdown_path_suggestions,
            commands::desktop_layout_preferences::get_desktop_layout_preferences,
            commands::desktop_layout_preferences::set_desktop_layout_preferences,
            commands::editor_draft::get_editor_draft,
            commands::editor_draft::flush_editor_draft,
            commands::editor_draft::set_editor_draft,
            commands::editor_preferences::get_editor_preferences,
            commands::editor_preferences::set_editor_preferences,
            commands::editor_session::apply_editor_mutation_batch,
            commands::editor_session::mark_editor_session_saved,
            #[cfg(feature = "e2e")]
            commands::e2e_diagnostics::get_e2e_debug_snapshot,
            #[cfg(all(feature = "e2e", windows))]
            commands::e2e_diagnostics::get_e2e_default_context_menus_enabled,
            commands::external_api::accept_external_proposal,
            commands::external_api::attach_document_session,
            commands::external_api::cancel_staged_file_operation,
            commands::external_api::commit_staged_file_operation,
            commands::external_api::get_document_session,
            commands::external_api::get_external_api_preferences,
            commands::external_api::get_external_api_status,
            commands::external_api::get_pending_external_proposals,
            commands::external_api::pick_external_api_root,
            commands::external_api::register_document_session,
            commands::external_api::reject_external_proposal,
            commands::external_api::set_external_api_preferences,
            commands::external_api::sync_document_session,
            commands::external_link::open_external_link,
            commands::external_link::open_sub_window_external_browser,
            commands::external_link::resize_sub_window_external_browser,
            commands::external_link::begin_sub_window_external_browser_close,
            commands::external_link::show_sub_window_external_browser,
            commands::external_link::close_sub_window_external_browser,
            commands::external_link::sub_window_browser_event,
            commands::file_open::clear_pending_markdown_open_requests,
            commands::generated_svg::finalize_generated_svg,
            commands::file_open::open_markdown_document_dialog,
            commands::file_open::open_markdown_document_folder,
            commands::markdown_render::render_markdown_preview,
            commands::markdown_render::render_editor_session_preview,
            commands::markdown_render::render_portable_markdown,
            portable_export::prepare_portable_export,
            portable_export::save_portable_export,
            portable_export::discard_portable_export,
            commands::memo::choose_memo_directory,
            commands::memo::get_default_memo_directory,
            commands::memo::get_startup_memo,
            commands::memo::is_managed_memo_path,
            commands::memo::save_memo_document,
            commands::memo::search_saved_memos,
            commands::presentation::open_presenter_window,
            commands::presentation::close_presenter_window,
            commands::presentation::get_presenter_state,
            commands::presentation::dispatch_presenter_action,
            commands::presentation::list_projection_monitors,
            commands::presentation::start_projection,
            commands::presentation::stop_projection,
            commands::presentation::toggle_projection_fullscreen,
            commands::presentation::send_presenter_message,
            commands::presentation::subscribe_presentation_media,
            commands::presentation::dispatch_presentation_media,
            commands::presenter_preferences::get_presenter_preferences,
            commands::presenter_preferences::update_presenter_preferences,
            commands::preview_preferences::get_preview_preferences,
            commands::preview_preferences::set_preview_preferences,
            commands::print::show_print_dialog,
            commands::format_history::format_history,
            commands::format_history::resolve_history_asset,
            commands::recent_files::get_recent_files,
            commands::recent_files::record_recent_file,
            commands::state_recovery::take_state_recovery_notices,
            commands::sub_window::activate_sub_window_source,
            commands::sub_window::get_sub_window_source_state,
            commands::sub_window::get_sub_window_sources,
            commands::sub_window::open_sub_window,
            commands::help::open_help_window,
            commands::help::get_installed_release,
            commands::help::open_kmark_project,
            commands::help::check_for_updates,
            commands::ui_language::set_ui_language,
            commands::sub_window::publish_sub_window_source_state,
            commands::sub_window::register_sub_window_source,
            commands::sub_window::request_sub_window_source_line_selection,
            commands::sub_window::take_sub_window_source_line_selection_requests,
            commands::sub_window::unregister_sub_window_source,
            commands::file_open::preview_library_document,
            commands::file_open::read_markdown_document_at_path,
            commands::file_open::read_watched_markdown_document,
            commands::file_open::watch_markdown_document,
            commands::file_open::unwatch_markdown_document,
            commands::file_open::save_editor_session_markdown_document_as_dialog,
            commands::file_open::save_markdown_document_as_dialog,
            commands::system_fonts::list_system_font_families,
            commands::file_open::take_pending_markdown_open_requests,
            commands::file_open::write_editor_session_markdown_document,
            commands::file_open::write_markdown_document,
            commands::theme_preferences::get_theme_preferences,
            commands::theme_preferences::set_theme_preferences,
        ]);

    let app = builder
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
            let should_exit = app_handle
                .state::<AppState>()
                .should_exit
                .load(Ordering::SeqCst);

            if code.is_none() && app_handle.webview_windows().is_empty() && !should_exit {
                api.prevent_exit();
            }

            if should_exit {
                let state = app_handle.state::<AppState>();
                tauri::async_runtime::block_on(async {
                    state.external_api_runtime.lock().await.stop().await;
                });
            }
        }
    });
}
