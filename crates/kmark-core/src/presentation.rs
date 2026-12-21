//! Presentation transitions shared by the desktop owner and the browser owner.
//! The owner supplies monotonic time in milliseconds from one session-local clock.

pub const MAX_COUNTDOWN_SECONDS: u32 = 99 * 3600 + 59 * 60 + 59;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TimerMode {
    Up,
    Down,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Timer {
    pub mode: TimerMode,
    pub duration: u32,
    /// Total running time as of the last sample, excluding time spent paused.
    pub elapsed_ms: u64,
    /// Clock reading to accrue from on the next sample. None while stopped.
    pub started_at_ms: Option<u64>,
    pub auto_start: bool,
}

impl Default for Timer {
    fn default() -> Self {
        Self {
            mode: TimerMode::Up,
            duration: 600,
            elapsed_ms: 0,
            started_at_ms: None,
            auto_start: false,
        }
    }
}

impl Timer {
    fn expired(&self) -> bool {
        self.mode == TimerMode::Down && self.elapsed_ms >= u64::from(self.duration) * 1000
    }

    fn start(&mut self, now_ms: u64) {
        self.auto_start = false;
        if !self.expired() {
            self.started_at_ms.get_or_insert(now_ms);
        }
    }

    fn sample(&mut self, now_ms: u64) {
        if let Some(last) = self.started_at_ms {
            self.elapsed_ms = self.elapsed_ms.saturating_add(now_ms.saturating_sub(last));
            self.started_at_ms = Some(last.max(now_ms));
            if self.expired() {
                self.elapsed_ms = u64::from(self.duration) * 1000;
                self.started_at_ms = None;
            }
        }
    }

    fn pause(&mut self, now_ms: u64) {
        self.sample(now_ms);
        self.started_at_ms = None;
        self.auto_start = false;
    }
}

/// One-based source lines in edit application order. A single CodeMirror
/// transaction supplies its non-overlapping changes from the end backwards.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LineChange {
    pub start: u32,
    pub end: u32,
    /// Number of inserted line breaks.
    pub inserted: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HighlightShape {
    Rectangle,
    Circle,
    Ellipse,
}

/// Fractions of the complete, unscaled physical sheet, independent of the viewport.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Highlight {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub shape: HighlightShape,
}

impl Highlight {
    fn valid(self) -> bool {
        let axis = |start: f64, size: f64| {
            start >= 0.0 && size > 0.0 && start + size <= 1.0 + f64::EPSILON
        };
        axis(self.x, self.width) && axis(self.y, self.height)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum Action {
    Pages {
        anchors: Vec<u32>,
        generation: u64,
    },
    Shift {
        changes: Vec<LineChange>,
    },
    Select {
        index: usize,
    },
    Step {
        delta: i32,
    },
    Highlight {
        region: Option<Highlight>,
        generation: u64,
        index: usize,
    },
    /// Absolute top-left in sheet fractions. Coalescing drag samples must
    /// not change the final position, size or shape of the highlight.
    PanHighlight {
        x: f64,
        y: f64,
        generation: u64,
        index: usize,
    },
    Project {
        active: bool,
    },
    Configure {
        mode: TimerMode,
        duration: u32,
    },
    Start,
    Pause,
    Reset,
    Tick,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct PresentationSession {
    /// Zero-based physical page index, independent of printed page numbering.
    pub index: usize,
    /// One-based first source line of each sheet. Zero marks an unknown line.
    pub anchors: Vec<u32>,
    pub generation: u64,
    pub highlight: Option<Highlight>,
    pub projecting: bool,
    pub timer: Timer,
}

impl PresentationSession {
    pub fn apply(&mut self, action: Action, now_ms: u64) {
        match action {
            Action::Pages {
                anchors,
                generation,
            } => {
                if generation <= self.generation {
                    return;
                }
                self.index = self.relocate(&anchors);
                if anchors.is_empty() {
                    self.highlight = None;
                }
                self.anchors = anchors;
                self.generation = generation;
            }
            Action::Shift { changes } => {
                // Keep the displayed edition until rendering finishes. Map every
                // anchor so manual navigation during a render remains valid.
                for change in changes {
                    if change.start == 0
                        || change.end < change.start
                        || (change.end == change.start && change.inserted == 0)
                    {
                        continue;
                    }
                    for line in &mut self.anchors {
                        if *line >= change.end {
                            *line = (*line - (change.end - change.start))
                                .saturating_add(change.inserted);
                        } else if *line >= change.start {
                            *line = change.start;
                        }
                    }
                }
            }
            Action::Highlight {
                region,
                generation,
                index,
            } => match region {
                None => self.highlight = None,
                Some(target)
                    if self.highlight.is_none()
                        && self.current_page(generation, index)
                        && target.valid() =>
                {
                    self.highlight = Some(target);
                }
                _ => {}
            },
            Action::PanHighlight {
                x,
                y,
                generation,
                index,
            } => {
                if !self.current_page(generation, index) || !x.is_finite() || !y.is_finite() {
                    return;
                }
                if let Some(area) = self.highlight.as_mut() {
                    // A full-sheet selection may exceed 1 by a rounding epsilon.
                    area.x = x.clamp(0.0, (1.0 - area.width).max(0.0));
                    area.y = y.clamp(0.0, (1.0 - area.height).max(0.0));
                }
            }
            Action::Select { index } => self.select(index, now_ms),
            Action::Step { delta } => {
                self.select(self.index.saturating_add_signed(delta as isize), now_ms)
            }
            Action::Project { active } => {
                if active && !self.projecting && !self.anchors.is_empty() {
                    self.projecting = true;
                    self.timer.auto_start = !self.timer.expired();
                } else if !active {
                    self.projecting = false;
                    self.timer.pause(now_ms);
                }
            }
            Action::Configure { mode, duration } => {
                let duration = duration.clamp(1, MAX_COUNTDOWN_SECONDS);
                if mode != self.timer.mode || duration != self.timer.duration {
                    self.timer = Timer {
                        mode,
                        duration,
                        ..Timer::default()
                    };
                }
            }
            Action::Start if self.projecting => self.timer.start(now_ms),
            Action::Start => (),
            Action::Pause => self.timer.pause(now_ms),
            Action::Reset => {
                self.timer = Timer {
                    mode: self.timer.mode,
                    duration: self.timer.duration,
                    ..Timer::default()
                }
            }
            Action::Tick => self.timer.sample(now_ms),
        }
    }

    fn current_page(&self, generation: u64, index: usize) -> bool {
        self.generation == generation && self.index == index && index < self.anchors.len()
    }

    fn select(&mut self, index: usize, now_ms: u64) {
        if self.highlight.is_some() {
            return;
        }
        let next = index.min(self.anchors.len().saturating_sub(1));
        if self.index != next {
            self.index = next;
            if self.projecting && self.timer.auto_start {
                self.timer.start(now_ms);
            }
        }
    }

    fn relocate(&self, next: &[u32]) -> usize {
        let fallback = self.index.min(next.len().saturating_sub(1));
        let Some(&line) = self.anchors.get(self.index).filter(|&&line| line > 0) else {
            return fallback;
        };
        // A long block may span several sheets that share a source line.
        // Preserve the position within that block, clamped to its new length.
        if let Some(first) = next.iter().position(|&start| start == line) {
            let offset = self.anchors[..self.index]
                .iter()
                .rev()
                .take_while(|&&start| start == line)
                .count();
            return first
                + next[first + 1..]
                    .iter()
                    .take(offset)
                    .take_while(|&&start| start == line)
                    .count();
        }
        // After reflow the old first line can be in the middle of a sheet.
        next.iter()
            .rposition(|&start| start > 0 && start < line)
            .or_else(|| next.iter().position(|&start| start > 0))
            .unwrap_or(fallback)
    }
}

#[cfg(test)]
mod tests {
    use super::{Action::*, LineChange, PresentationSession, TimerMode, MAX_COUNTDOWN_SECONDS};

    fn pages(anchors: &[u32], generation: u64) -> super::Action {
        Pages {
            anchors: anchors.to_vec(),
            generation,
        }
    }

    #[test]
    fn zoom_locks_manual_navigation_but_tracks_repagination_and_allows_late_clear() {
        let mut session = PresentationSession::default();
        session.apply(pages(&[10, 50], 1), 0);
        session.apply(Project { active: true }, 1);
        let valid = super::Highlight {
            x: 0.8,
            y: 0.,
            width: 0.2,
            height: 0.3,
            shape: super::HighlightShape::Ellipse,
        };
        let highlight = |region| Highlight {
            region,
            generation: 1,
            index: 0,
        };
        for width in [f64::NAN, 0., -1., 0.3] {
            session.apply(highlight(Some(super::Highlight { width, ..valid })), 2);
            assert!(session.highlight.is_none());
        }
        session.apply(highlight(Some(valid)), 3);
        session.apply(Select { index: 1 }, 4);
        session.apply(Step { delta: 1 }, 5);
        assert_eq!(session.index, 0);
        assert!(session.timer.started_at_ms.is_none());
        session.apply(pages(&[1, 10, 50], 2), 6);
        assert_eq!(session.index, 1);
        assert_eq!(session.highlight, Some(valid));
        session.apply(highlight(None), 7);
        session.apply(highlight(Some(valid)), 8);
        assert!(session.highlight.is_none());
        session.apply(Step { delta: 1 }, 9);
        assert_eq!(session.index, 2);
        assert_eq!(session.timer.started_at_ms, Some(9));
    }

    #[test]
    fn panning_keeps_the_highlight_size_shape_and_navigation_lock() {
        let mut session = PresentationSession::default();
        session.apply(pages(&[10, 20], 1), 0);
        let area = super::Highlight {
            x: 0.1,
            y: 0.2,
            width: 0.25,
            height: 0.5,
            shape: super::HighlightShape::Ellipse,
        };
        let highlight = |region| Highlight {
            region,
            generation: 1,
            index: 0,
        };
        let pan = |x, y| PanHighlight {
            x,
            y,
            generation: 1,
            index: 0,
        };
        session.apply(pan(0.2, 0.4), 1);
        assert!(session.highlight.is_none());
        session.apply(highlight(Some(area)), 2);
        for (x, y, expected_x, expected_y) in [
            (0.3, 0.4, 0.3, 0.4),
            (1.2, -0.4, 0.75, 0.0),
            (-0.2, 2.0, 0.0, 0.5),
        ] {
            session.apply(pan(x, y), 3);
            assert_eq!(
                session.highlight,
                Some(super::Highlight {
                    x: expected_x,
                    y: expected_y,
                    ..area
                })
            );
        }
        let held = session.clone();
        for action in [
            highlight(Some(area)),
            Step { delta: 1 },
            pan(f64::NAN, 0.1),
            pan(0.2, f64::INFINITY),
            PanHighlight {
                x: 0.1,
                y: 0.3,
                generation: 0,
                index: 0,
            },
            PanHighlight {
                x: 0.1,
                y: 0.3,
                generation: 1,
                index: 1,
            },
        ] {
            session.apply(action, 4);
            assert_eq!(session, held);
        }
        session.apply(highlight(None), 5);
        session.apply(pan(0.1, 0.2), 6);
        assert!(session.highlight.is_none());
    }

    fn change(start: u32, end: u32, inserted: u32) -> LineChange {
        LineChange {
            start,
            end,
            inserted,
        }
    }

    #[test]
    fn auto_start_requires_a_real_manual_move_during_projection() {
        let mut session = PresentationSession::default();
        session.apply(Project { active: true }, 1);
        assert!(!session.projecting);
        session.apply(pages(&[1, 4, 7], 1), 2);
        session.apply(Select { index: 2 }, 3);
        session.apply(Start, 4);
        assert_eq!(session.timer.started_at_ms, None);
        session.apply(Project { active: true }, 5);
        session.apply(Step { delta: i32::MAX }, 6);
        session.apply(Select { index: 2 }, 7);
        session.apply(pages(&[1, 4, 6, 7], 2), 8);
        assert_eq!(session.index, 3);
        assert_eq!(session.timer.started_at_ms, None);
        assert!(session.timer.auto_start);
        session.apply(Step { delta: i32::MIN }, 9);
        assert_eq!(session.index, 0);
        assert_eq!(session.timer.started_at_ms, Some(9));
        assert!(!session.timer.auto_start);
    }

    #[test]
    fn delayed_and_out_of_order_ticks_exclude_time_between_projections() {
        let mut session = PresentationSession::default();
        session.apply(pages(&[1, 2], 1), 0);
        session.apply(Project { active: true }, 0);
        session.apply(Select { index: 1 }, 500);
        session.apply(Start, 800);
        session.apply(Tick, 50_500);
        session.apply(Tick, 50_000);
        assert_eq!(session.timer.elapsed_ms, 50_000);
        session.apply(Project { active: false }, 51_100);
        session.apply(Tick, 91_100);
        assert_eq!(session.timer.elapsed_ms, 50_600);
        assert_eq!(session.timer.started_at_ms, None);
        session.apply(Project { active: true }, 100_000);
        session.apply(Step { delta: -1 }, 101_000);
        session.apply(Tick, 102_000);
        assert_eq!(session.timer.elapsed_ms, 51_600);
    }

    #[test]
    fn pause_and_reset_disable_automatic_restart_until_reprojection() {
        let mut session = PresentationSession::default();
        session.apply(pages(&[1, 2], 1), 0);
        session.apply(Project { active: true }, 1);
        session.apply(Start, 2);
        session.apply(Pause, 10);
        session.apply(Step { delta: 1 }, 20);
        session.apply(Tick, 30);
        assert_eq!(session.timer.elapsed_ms, 8);
        session.apply(Start, 40);
        session.apply(Tick, 60);
        assert_eq!(session.timer.elapsed_ms, 28);
        session.apply(Reset, 70);
        session.apply(Step { delta: -1 }, 80);
        assert_eq!(session.timer.elapsed_ms, 0);
        assert_eq!(session.timer.started_at_ms, None);
    }

    #[test]
    fn countdown_is_bounded_and_stops_without_ending_the_projection() {
        let mut session = PresentationSession::default();
        let countdown = |duration| Configure {
            mode: TimerMode::Down,
            duration,
        };
        session.apply(pages(&[1], 1), 0);
        session.apply(countdown(0), 0);
        assert_eq!(session.timer.duration, 1);
        session.apply(Project { active: true }, 0);
        session.apply(Start, 500);
        session.apply(Tick, 1499);
        assert_eq!(session.timer.elapsed_ms, 999);
        session.apply(Tick, 3500);
        session.apply(Start, 3600);
        assert!(session.projecting);
        assert_eq!(session.timer.elapsed_ms, 1000);
        assert!(session.timer.expired());
        assert_eq!(session.timer.started_at_ms, None);
        session.apply(Reset, 3700);
        session.apply(Start, 3800);
        assert_eq!(session.timer.started_at_ms, Some(3800));
        session.apply(countdown(u32::MAX), 3900);
        assert_eq!(session.timer.duration, MAX_COUNTDOWN_SECONDS);
        assert_eq!(session.timer.elapsed_ms, 0);
        assert_eq!(session.timer.started_at_ms, None);
    }

    #[test]
    fn changes_are_mapped_before_repagination_and_old_generations_ignored() {
        let mut session = PresentationSession::default();
        session.apply(pages(&[1, 5, 9], 1), 0);
        session.apply(Select { index: 1 }, 0);
        session.apply(
            Shift {
                changes: vec![change(9, 9, 2), change(1, 1, 4)],
            },
            1,
        );
        assert_eq!(session.anchors, [5, 9, 15]);
        session.apply(Step { delta: 1 }, 2);
        session.apply(pages(&[1, 5, 9, 15], 4), 3);
        assert_eq!(session.index, 3);
        let latest = session.clone();
        session.apply(pages(&[1], 2), 4);
        session.apply(pages(&[2, 3], 4), 5);
        assert_eq!(session, latest);
    }

    #[test]
    fn removal_follows_surviving_content_and_clamps_at_the_end() {
        let mut session = PresentationSession::default();
        session.apply(pages(&[1, 5, 9, 13], 1), 0);
        session.apply(Select { index: 2 }, 0);
        session.apply(
            Shift {
                changes: vec![change(9, 13, 0)],
            },
            1,
        );
        session.apply(pages(&[1, 5, 9], 2), 2);
        assert_eq!(session.index, 2);
        session.apply(
            Shift {
                changes: vec![change(9, 11, 0)],
            },
            3,
        );
        session.apply(pages(&[1, 5], 3), 4);
        assert_eq!(session.index, 1);
        session.apply(pages(&[], 4), 5);
        assert_eq!(session.index, 0);
        session.apply(Step { delta: 1 }, 6);
        assert_eq!(session.index, 0);
    }

    #[test]
    fn preserves_sheet_offset_of_repeated_lines_until_the_block_shrinks() {
        let mut session = PresentationSession::default();
        session.apply(pages(&[1, 8, 8, 8, 9], 1), 0);
        session.apply(Select { index: 3 }, 1);
        session.apply(pages(&[1, 4, 8, 8, 8, 9], 2), 2);
        assert_eq!(session.index, 4);
        session.apply(pages(&[1, 8, 8, 9], 3), 3);
        assert_eq!(session.index, 2);
        session.apply(pages(&[1, 6, 10], 4), 4);
        assert_eq!(session.index, 1);
        session.apply(pages(&[0, 0, 0], 5), 5);
        assert_eq!(session.index, 1);
    }
}
