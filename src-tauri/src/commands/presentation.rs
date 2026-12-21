//! Desktop ownership and transport for presenter sessions. Native labels, never
//! labels supplied by a renderer, determine which document and windows may talk.
mod monitors;

use std::{
    collections::HashMap,
    sync::{Mutex, MutexGuard},
    time::Instant,
};

use kmark_contract::{
    presentation::{reduce_presentation, PresentationActionPayload, PresentationStatePayload},
    presenter_link::{PresenterMediaPayload, PresenterMessagePayload},
};
use tauri::{
    ipc::Channel, AppHandle, Emitter, Manager, Runtime, Webview, WebviewUrl, WebviewWindowBuilder,
    Window,
};

use super::{external_link, sub_window, CommandErrorPayload};
use crate::{AppState, MAIN_WINDOW_LABEL, TRAY_UNTITLED_WINDOW_LABEL_PREFIX};

pub(crate) const PREFIX: &str = "presenter-";
type CommandResult<T> = Result<T, CommandErrorPayload>;

#[derive(Default)]
pub(crate) struct Presentations(Mutex<HashMap<String, Presentation>>);

struct Presentation {
    editor: String,
    document: String,
    presenter: String,
    audience: Option<Projection>,
    clock: Instant,
    state: PresentationStatePayload,
}

struct Projection {
    label: String,
    media: Option<Channel<PresenterMediaPayload>>,
    watch: Option<monitors::MonitorWatch>,
}

#[derive(Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Role {
    Editor,
    Presenter,
    Audience,
}

fn unauthorized() -> CommandErrorPayload {
    CommandErrorPayload::new(
        "presentation_forbidden",
        "invalid presentation window or session",
    )
}

fn window_error(error: tauri::Error) -> CommandErrorPayload {
    CommandErrorPayload::with_detail(
        "presentation_window_failed",
        "presentation window operation failed",
        error.to_string(),
    )
}

impl Presentation {
    fn new(editor: &str, document: String, id: &str) -> Self {
        Self {
            editor: editor.to_owned(),
            document,
            presenter: format!("{PREFIX}{id}"),
            audience: None,
            clock: Instant::now(),
            state: PresentationStatePayload::default(),
        }
    }

    fn label(&self, role: Role) -> Option<&str> {
        match role {
            Role::Editor => Some(&self.editor),
            Role::Presenter => Some(&self.presenter),
            Role::Audience => self
                .audience
                .as_ref()
                .map(|projection| projection.label.as_str()),
        }
    }

    fn require(&self, window: &str, webview: &str, role: Role) -> CommandResult<()> {
        if window != webview || self.label(role) != Some(window) {
            return Err(unauthorized());
        }
        Ok(())
    }

    fn reduce(&mut self, action: PresentationActionPayload) {
        self.state = reduce_presentation(
            std::mem::take(&mut self.state),
            action,
            self.clock.elapsed().as_millis() as u64,
        );
    }

    fn stop(&mut self) -> Option<Projection> {
        if self.state.projecting {
            self.reduce(PresentationActionPayload::Project { active: false });
        }
        self.audience.take()
    }
}

impl Presentations {
    fn lock(&self) -> CommandResult<MutexGuard<'_, HashMap<String, Presentation>>> {
        self.0
            .lock()
            .map_err(|_| CommandErrorPayload::state_poisoned("presentations"))
    }
}

// Never hold the registry lock when calling into the window manager or sending IPC.
fn with_session<T>(
    window: &Window,
    webview: &Webview,
    id: &str,
    role: Role,
    f: impl FnOnce(&mut Presentation) -> CommandResult<T>,
) -> CommandResult<T> {
    let registry = window.state::<Presentations>();
    let mut sessions = registry.lock()?;
    let session = sessions.get_mut(id).ok_or_else(unauthorized)?;
    session.require(window.label(), webview.label(), role)?;
    f(session)
}

pub(super) fn is_registered_presenter<R: Runtime>(app: &AppHandle<R>, label: &str) -> bool {
    let Some(id) = label.strip_prefix(PREFIX) else {
        return false;
    };
    let registry = app.state::<Presentations>();
    registry
        .lock()
        .is_ok_and(|sessions| sessions.get(id).is_some_and(|s| s.presenter == label))
}

pub(super) fn validate_presenter(window: &Window, webview: &Webview) -> CommandResult<()> {
    if window.label() != webview.label()
        || !is_registered_presenter(window.app_handle(), window.label())
    {
        return Err(unauthorized());
    }
    Ok(())
}

fn valid_id(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f'))
}

// A window with an external link child is no longer a single-WebView window.
// Use native Window handles throughout placement, refocusing and termination.
fn show_presenter(presenter: &Window) -> CommandResult<()> {
    if !crate::keep_e2e_window_hidden() {
        presenter.unminimize().map_err(window_error)?;
        presenter.show().map_err(window_error)?;
        let _ = presenter.set_focus();
    }
    Ok(())
}

#[tauri::command]
pub async fn open_presenter_window(
    window: Window,
    webview: Webview,
    id: String,
    session_id: String,
) -> CommandResult<()> {
    let editor = window.label();
    let app = window.app_handle();
    if editor != webview.label()
        || !(editor == MAIN_WINDOW_LABEL || editor.starts_with(TRAY_UNTITLED_WINDOW_LABEL_PREFIX))
        || !valid_id(&id)
        || !app
            .state::<AppState>()
            .application
            .is_attached_to_window(editor, &session_id)
    {
        return Err(unauthorized());
    }

    // Reserve before build: a new WebView can signal readiness before build returns.
    let registry = app.state::<Presentations>();
    let label = {
        let mut sessions = registry.lock()?;
        if let Some(s) = sessions.get(&id) {
            s.require(editor, webview.label(), Role::Editor)?;
            if s.document != session_id {
                return Err(unauthorized());
            }
            let label = s.presenter.clone();
            drop(sessions);
            // A second click can arrive while the first build is still in progress.
            // Its original caller owns success/failure and any cleanup.
            return app
                .get_window(&label)
                .map_or(Ok(()), |w| show_presenter(&w));
        }
        let session = Presentation::new(editor, session_id, &id);
        let label = session.presenter.clone();
        sessions.insert(id.clone(), session);
        label
    };
    let url = format!("index.html?kmarkWindow=presenter&presentationId={id}");
    let result = WebviewWindowBuilder::new(app, &label, WebviewUrl::App(url.into()))
        .title("kMark — Presenter")
        .inner_size(1280.0, 860.0)
        .min_inner_size(480.0, 360.0)
        .visible(false)
        .focused(false)
        .build()
        .map_err(window_error)
        .and_then(|presenter| {
            if !registry.lock()?.contains_key(&id) {
                return Err(unauthorized());
            }
            show_presenter(&presenter.as_ref().window())
        });
    if result.is_err() {
        let session = registry.lock()?.remove(&id);
        if let Some(session) = session {
            close_session(app, session);
        } else {
            destroy(app, &label);
        }
    }
    result
}

#[tauri::command]
pub fn close_presenter_window(window: Window, webview: Webview, id: String) -> CommandResult<()> {
    let registry = window.state::<Presentations>();
    let session = {
        let mut sessions = registry.lock()?;
        let session = sessions.get(&id).ok_or_else(unauthorized)?;
        session.require(window.label(), webview.label(), Role::Editor)?;
        sessions.remove(&id).ok_or_else(unauthorized)?
    };
    close_session(window.app_handle(), session);
    Ok(())
}

#[tauri::command]
pub fn get_presenter_state(
    window: Window,
    webview: Webview,
    id: String,
) -> CommandResult<PresentationStatePayload> {
    with_session(&window, &webview, &id, Role::Presenter, |s| {
        Ok(s.state.clone())
    })
}

#[tauri::command]
pub fn dispatch_presenter_action(
    window: Window,
    webview: Webview,
    id: String,
    action: PresentationActionPayload,
) -> CommandResult<PresentationStatePayload> {
    with_session(&window, &webview, &id, Role::Presenter, |s| {
        if matches!(action, PresentationActionPayload::Project { active: true })
            && s.audience.is_none()
        {
            return Err(unauthorized());
        }
        s.reduce(action);
        Ok(s.state.clone())
    })
}

#[tauri::command]
pub fn list_projection_monitors(
    window: Window,
    webview: Webview,
    id: String,
) -> CommandResult<Vec<monitors::ProjectionMonitor>> {
    with_session(&window, &webview, &id, Role::Presenter, |_| Ok(()))?;
    monitors::list(&window)
}

#[tauri::command]
pub async fn start_projection(
    window: Window,
    webview: Webview,
    id: String,
    monitor: Option<usize>,
) -> CommandResult<()> {
    let app = window.app_handle();
    let (label, create) = with_session(&window, &webview, &id, Role::Presenter, |s| {
        if let Some(audience) = s.audience.as_mut() {
            audience.watch = None;
            return Ok((audience.label.clone(), false));
        }
        let label = sub_window::next_sub_window_label(app, true);
        s.audience = Some(Projection {
            label: label.clone(),
            media: None,
            watch: None,
        });
        Ok((label, true))
    })?;

    let audience = if create {
        let url = format!("index.html?kmarkWindow=subwindow&stateKey={id}&presentationId={id}");
        sub_window::build_sub_window(app, &label, &url, false).map(|host| host.as_ref().window())
    } else {
        app.get_window(&label).ok_or_else(unauthorized)
    };
    let result = audience.and_then(|audience| {
        let watch = monitors::place(&window, &audience, monitor);
        with_session(&window, &webview, &id, Role::Presenter, |s| {
            // A stop or presenter close may have raced the native build.
            let active = s
                .audience
                .as_mut()
                .filter(|a| a.label == label)
                .ok_or_else(unauthorized)?;
            active.watch = watch;
            Ok(())
        })?;
        if !crate::keep_e2e_window_hidden() {
            audience.show().map_err(window_error)?;
            let _ = window.set_focus();
        }
        Ok(())
    });
    if create && result.is_err() {
        let _ = with_session(&window, &webview, &id, Role::Presenter, |s| {
            Ok(if s.label(Role::Audience) == Some(label.as_str()) {
                s.stop()
            } else {
                None
            })
        });
        destroy(app, &label);
    }
    result
}

#[tauri::command]
pub fn stop_projection(window: Window, webview: Webview, id: String) -> CommandResult<()> {
    let audience = with_session(&window, &webview, &id, Role::Presenter, |s| Ok(s.stop()))?;
    if let Some(audience) = audience {
        destroy(window.app_handle(), &audience.label);
    }
    Ok(())
}

#[tauri::command]
pub fn toggle_projection_fullscreen(
    window: Window,
    webview: Webview,
    id: String,
) -> CommandResult<()> {
    let label = with_session(&window, &webview, &id, Role::Presenter, |s| {
        let audience = s.audience.as_mut().ok_or_else(unauthorized)?;
        audience.watch = None;
        Ok(audience.label.clone())
    })?;
    if !crate::keep_e2e_window_hidden() {
        let audience = window.get_window(&label).ok_or_else(unauthorized)?;
        let fullscreen = audience.is_fullscreen().map_err(window_error)?;
        audience.set_fullscreen(!fullscreen).map_err(window_error)?;
    }
    Ok(())
}

/// Window-closed messages are exclusively generated by the native lifecycle hook.
fn sender(message: &PresenterMessagePayload, to: Role) -> CommandResult<Role> {
    use PresenterMessagePayload::*;
    match (message, to) {
        (PresenterReady, Role::Editor) => Ok(Role::Presenter),
        (Deck { .. } | DeckError { .. } | Shifts { .. }, Role::Presenter) => Ok(Role::Editor),
        (Slide { .. } | Link { .. } | Highlight { .. }, Role::Audience) => Ok(Role::Presenter),
        (
            AudienceReady | SlideReady { .. } | Navigate { .. } | CloseLink | MediaError { .. },
            Role::Presenter,
        ) => Ok(Role::Audience),
        _ => Err(unauthorized()),
    }
}

fn emit<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
    id: &str,
    message: PresenterMessagePayload,
) -> CommandResult<()> {
    app.emit_to(label, &format!("presenter-message-{id}"), message)
        .map_err(window_error)
}

#[tauri::command]
pub fn send_presenter_message(
    window: Window,
    webview: Webview,
    id: String,
    to: Role,
    message: PresenterMessagePayload,
) -> CommandResult<()> {
    let from = sender(&message, to)?;
    let label = with_session(&window, &webview, &id, from, |s| {
        s.label(to).map(str::to_owned).ok_or_else(unauthorized)
    })?;
    emit(window.app_handle(), &label, &id, message)
}

#[tauri::command]
pub fn subscribe_presentation_media(
    window: Window,
    webview: Webview,
    id: String,
    channel: Channel<PresenterMediaPayload>,
) -> CommandResult<()> {
    with_session(&window, &webview, &id, Role::Audience, |s| {
        let audience = s.audience.as_mut().ok_or_else(unauthorized)?;
        Ok(audience.media.replace(channel))
    })?;
    Ok(())
}

#[tauri::command]
pub fn dispatch_presentation_media(
    window: Window,
    webview: Webview,
    id: String,
    media: PresenterMediaPayload,
) -> CommandResult<()> {
    let channel = with_session(&window, &webview, &id, Role::Presenter, |s| {
        Ok(s.audience.as_ref().and_then(|a| a.media.clone()))
    })?;
    // Before AudienceReady the presenter may already be playing media. The latest
    // snapshot is resent on SlideReady, so keep no backlog of stale frames.
    if let Some(channel) = channel {
        channel.send(media).map_err(window_error)?;
    }
    Ok(())
}

fn destroy<R: Runtime>(app: &AppHandle<R>, label: &str) {
    if let Some(window) = app.get_window(label) {
        external_link::close_sub_window_external_browsers_for_window_label(app, label);
        if let Err(error) = window.destroy() {
            eprintln!("failed to destroy presentation window {label}: {error}");
        }
    }
}

fn close_session<R: Runtime>(app: &AppHandle<R>, session: Presentation) {
    if let Some(audience) = session.audience {
        destroy(app, &audience.label);
    }
    destroy(app, &session.presenter);
}

pub(crate) fn window_destroyed<R: Runtime>(app: &AppHandle<R>, label: &str) {
    let registry = app.state::<Presentations>();
    let Ok(mut sessions) = registry.lock() else {
        return;
    };
    if let Some((id, session)) = sessions
        .iter_mut()
        .find(|(_, s)| s.label(Role::Audience) == Some(label))
    {
        let id = id.clone();
        let presenter = session.presenter.clone();
        let audience = session.stop();
        drop(sessions);
        drop(audience);
        let _ = emit(
            app,
            &presenter,
            &id,
            PresenterMessagePayload::AudienceClosed,
        );
        return;
    }
    let owned: Vec<_> = sessions
        .extract_if(|_, s| s.editor == label || s.presenter == label)
        .collect();
    drop(sessions);
    for (id, session) in owned {
        if session.presenter == label {
            if let Some(audience) = session.audience {
                destroy(app, &audience.label);
            }
            let _ = emit(
                app,
                &session.editor,
                &id,
                PresenterMessagePayload::PresenterClosed,
            );
        } else {
            close_session(app, session);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "0123456789abcdef0123456789abcdef";
    const AUDIENCE: &str = "subwindow-projection-1";

    fn session() -> Presentation {
        let mut session = Presentation::new("main", "document".into(), ID);
        session.audience = Some(Projection {
            label: AUDIENCE.into(),
            media: None,
            watch: None,
        });
        session
    }

    #[test]
    fn ids_must_be_canonical_before_use_in_labels_queries_or_event_names() {
        assert!(valid_id(ID));
        assert!(!valid_id(&ID.to_uppercase()));
        assert!(!valid_id(&ID[1..]));
        assert!(!valid_id(&ID.replace('a', "&")));
        assert!(!valid_id(&format!("{ID}0")));
    }

    #[test]
    fn requires_exact_native_window_webview_and_session_role() {
        let s = session();
        let presenter = s.presenter.as_str();
        assert!(s.require(presenter, presenter, Role::Presenter).is_ok());
        assert!(s.require(AUDIENCE, AUDIENCE, Role::Audience).is_ok());
        assert!(s.require("main", "main", Role::Editor).is_ok());
        assert!(s
            .require("tray-untitled-1", "tray-untitled-1", Role::Editor)
            .is_err());
        assert!(s
            .require(presenter, "subwindow-browser-1", Role::Presenter)
            .is_err());
        assert!(s
            .require(AUDIENCE, "subwindow-browser-1", Role::Audience)
            .is_err());
        assert!(s.require(AUDIENCE, AUDIENCE, Role::Presenter).is_err());
        assert!(s
            .require("subwindow-1", "subwindow-1", Role::Audience)
            .is_err());
        assert!(s
            .require(
                "subwindow-projection-2",
                "subwindow-projection-2",
                Role::Audience
            )
            .is_err());
    }

    #[test]
    fn restricts_message_direction_and_rejects_synthetic_lifecycle_events() {
        use PresenterMessagePayload::*;
        let edit = Shifts {
            revision: 1,
            changes: vec![],
        };
        assert!(matches!(sender(&edit, Role::Presenter), Ok(Role::Editor)));
        assert!(sender(&edit, Role::Audience).is_err());
        assert!(matches!(
            sender(&PresenterReady, Role::Editor),
            Ok(Role::Presenter)
        ));
        assert!(matches!(
            sender(&AudienceReady, Role::Presenter),
            Ok(Role::Audience)
        ));
        assert!(matches!(
            sender(&Link { url: None }, Role::Audience),
            Ok(Role::Presenter)
        ));
        assert!(sender(&CloseLink, Role::Editor).is_err());
        for to in [Role::Editor, Role::Presenter, Role::Audience] {
            assert!(sender(&PresenterClosed, to).is_err());
            assert!(sender(&AudienceClosed, to).is_err());
        }
    }

    #[test]
    fn stopping_detaches_only_the_audience_and_pauses_its_timer_once() {
        use PresentationActionPayload::*;
        let mut s = session();
        s.reduce(Pages {
            anchors: vec![1, 23],
            generation: 1,
        });
        s.reduce(Project { active: true });
        s.reduce(Step { delta: 1 });
        assert!(s.state.timer.started_at_ms.is_some());
        assert_eq!(s.stop().unwrap().label, AUDIENCE);
        assert!(s.require(AUDIENCE, AUDIENCE, Role::Audience).is_err());
        assert!(!s.state.projecting);
        assert_eq!(s.state.timer.started_at_ms, None);
        assert_eq!(s.state.index, 1);
        let stopped = s.state.clone();
        assert!(s.stop().is_none());
        assert_eq!(s.state, stopped);
        assert!(s
            .require(&s.presenter, &s.presenter, Role::Presenter)
            .is_ok());
    }
}
