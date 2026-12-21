//! Project only to the explicitly selected output or to a distinct, non-mirrored display.
use std::{
    hash::{DefaultHasher, Hash, Hasher},
    sync::Arc,
    time::Duration,
};

use serde::Serialize;
use tauri::{Monitor, PhysicalPosition, PhysicalSize, Window};

use crate::commands::CommandErrorPayload;

#[derive(Serialize)]
pub struct ProjectionMonitor {
    /// Opaque ID for the current display arrangement. Enumeration order can change on hotplug.
    index: usize,
    name: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Output {
    id: usize,
    origin: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
}

impl From<&Monitor> for Output {
    fn from(monitor: &Monitor) -> Self {
        let mut hash = DefaultHasher::new();
        (monitor.name(), monitor.position()).hash(&mut hash);
        Self {
            id: hash.finish() as u32 as usize,
            origin: *monitor.position(),
            size: *monitor.size(),
        }
    }
}

pub(super) fn list(presenter: &Window) -> Result<Vec<ProjectionMonitor>, CommandErrorPayload> {
    let monitors = presenter.available_monitors().map_err(|error| {
        CommandErrorPayload::with_detail(
            "projection_monitors_failed",
            "failed to list projection monitors",
            error.to_string(),
        )
    })?;
    Ok(monitors
        .iter()
        .enumerate()
        .map(|(i, monitor)| {
            let output = Output::from(monitor);
            let name = monitor
                .name()
                .map_or("", String::as_str)
                .trim_start_matches(r"\\.\");
            ProjectionMonitor {
                index: output.id,
                name: format!(
                    "{}. {} ({} × {})",
                    i + 1,
                    name,
                    output.size.width,
                    output.size.height
                ),
            }
        })
        .collect())
}

fn target(outputs: &[Output], current: Option<Output>, selected: Option<usize>) -> Option<Output> {
    let mut valid = outputs
        .iter()
        .filter(|o| o.size.width > 0 && o.size.height > 0);
    if let Some(id) = selected {
        return valid.find(|o| o.id == id).copied();
    }
    let current = current?;
    if !outputs.iter().any(|o| o.origin == current.origin) {
        return None;
    }
    valid.find(|o| o.origin != current.origin).copied()
}

fn restore(audience: &Window) {
    let _ = audience.set_fullscreen(false);
    // A projector may have been far larger than the laptop screen that is now left.
    if let (Ok(Some(monitor)), Ok(size)) = (audience.current_monitor(), audience.outer_size()) {
        let area = monitor.work_area().size;
        if size.width > area.width || size.height > area.height {
            let _ = audience.set_size(fitted_size(area));
        }
    }
    let _ = audience.center();
}

fn fitted_size(size: PhysicalSize<u32>) -> PhysicalSize<u32> {
    PhysicalSize::new(size.width - size.width / 4, size.height - size.height / 4)
}

fn fullscreen(audience: &Window, output: Output) -> tauri::Result<bool> {
    // Fit entirely inside the destination first. Borderless fullscreen follows the monitor
    // containing most of the window, which may otherwise still be the presenter's monitor.
    let PhysicalSize { width, height } = output.size;
    audience.set_fullscreen(false)?;
    audience.unmaximize()?;
    audience.set_size(fitted_size(output.size))?;
    audience.set_position(PhysicalPosition::new(
        output.origin.x.saturating_add((width / 8) as i32),
        output.origin.y.saturating_add((height / 8) as i32),
    ))?;
    // Win32 can verify the destination before show. Other window managers move asynchronously.
    #[cfg(windows)]
    if audience
        .current_monitor()?
        .as_ref()
        .map(Output::from)
        .map(|o| o.id)
        != Some(output.id)
    {
        return Ok(false);
    }
    audience.set_fullscreen(true)?;
    Ok(true)
}

/// Dropping this handle cancels the watcher and invalidates queued callbacks on re-placement.
pub(super) struct MonitorWatch {
    _active: Arc<()>,
}

pub(super) fn place(
    presenter: &Window,
    audience: &Window,
    selected: Option<usize>,
) -> Option<MonitorWatch> {
    if crate::keep_e2e_window_hidden() {
        return None;
    }
    let current = presenter.current_monitor().ok().flatten();
    let monitors = presenter.available_monitors().unwrap_or_default();
    let outputs: Vec<_> = monitors.iter().map(Output::from).collect();
    let Some(output) = target(&outputs, current.as_ref().map(Output::from), selected) else {
        restore(audience);
        return None;
    };
    if !fullscreen(audience, output).unwrap_or(false) {
        restore(audience);
        return None;
    }

    let active = Arc::new(());
    let guard = Arc::downgrade(&active);
    let audience = audience.clone();
    // Tauri exposes no portable display-disconnect event. Only poll during projection.
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(1)).await;
            if guard.upgrade().is_none() || !audience.is_fullscreen().unwrap_or(false) {
                return;
            }
            let actual = audience.current_monitor().ok().flatten();
            if actual
                .as_ref()
                .map(Output::from)
                .is_some_and(|o| o.id == output.id)
            {
                continue;
            }
            let window = audience.clone();
            let _ = audience.run_on_main_thread(move || {
                if guard.upgrade().is_some() {
                    restore(&window);
                }
            });
            return;
        }
    });
    Some(MonitorWatch { _active: active })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn output(id: usize, x: i32) -> Output {
        Output {
            id,
            origin: PhysicalPosition::new(x, 0),
            size: PhysicalSize::new(1920, 1080),
        }
    }

    #[test]
    fn auto_avoids_presenter_and_mirrored_displays() {
        let main = output(0, 0);
        let mirror = output(1, 0);
        let left = output(2, -1920);
        assert_eq!(target(&[main], Some(main), None), None);
        assert_eq!(target(&[main, mirror], Some(main), None), None);
        assert_eq!(target(&[main, left], None, None), None);
        assert_eq!(target(&[main, mirror, left], Some(main), None), Some(left));
    }

    #[test]
    fn selection_survives_reordering_but_never_substitutes_a_disconnected_output() {
        let main = output(10, 0);
        let right = output(20, 1920);
        assert_eq!(target(&[main], Some(main), Some(10)), Some(main));
        assert_eq!(target(&[right, main], Some(main), Some(20)), Some(right));
        assert_eq!(target(&[main, right], Some(main), Some(20)), Some(right));
        assert_eq!(target(&[main, right], Some(main), Some(30)), None);
    }
}
