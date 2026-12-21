//! Desktop command and WASM payloads for a single presentation session.

use crate::presenter_preferences::PresenterHighlightShapePayload;
use kmark_core::presentation::{
    Action, Highlight, HighlightShape, LineChange, PresentationSession, Timer, TimerMode,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresentationTimerModePayload {
    Up,
    Down,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresentationTimerPayload {
    pub mode: PresentationTimerModePayload,
    // Countdown duration in seconds.
    pub duration: u32,
    #[cfg_attr(feature = "bindings", ts(type = "number"))]
    pub elapsed_ms: u64,
    #[cfg_attr(feature = "bindings", ts(type = "number | null"))]
    pub started_at_ms: Option<u64>,
    pub auto_start: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresenterHighlightPayload {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub shape: PresenterHighlightShapePayload,
}

impl From<Highlight> for PresenterHighlightPayload {
    fn from(h: Highlight) -> Self {
        Self {
            x: h.x,
            y: h.y,
            width: h.width,
            height: h.height,
            shape: match h.shape {
                HighlightShape::Rectangle => PresenterHighlightShapePayload::Rectangle,
                HighlightShape::Circle => PresenterHighlightShapePayload::Circle,
                HighlightShape::Ellipse => PresenterHighlightShapePayload::Ellipse,
            },
        }
    }
}

impl From<PresenterHighlightPayload> for Highlight {
    fn from(h: PresenterHighlightPayload) -> Self {
        Self {
            x: h.x,
            y: h.y,
            width: h.width,
            height: h.height,
            shape: match h.shape {
                PresenterHighlightShapePayload::Rectangle => HighlightShape::Rectangle,
                PresenterHighlightShapePayload::Circle => HighlightShape::Circle,
                PresenterHighlightShapePayload::Ellipse => HighlightShape::Ellipse,
            },
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresentationStatePayload {
    pub index: usize,
    pub anchors: Vec<u32>,
    #[cfg_attr(feature = "bindings", ts(type = "number"))]
    pub generation: u64,
    pub projecting: bool,
    #[serde(default)]
    pub highlight: Option<PresenterHighlightPayload>,
    pub timer: PresentationTimerPayload,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresentationLineChangePayload {
    pub start: u32,
    pub end: u32,
    pub inserted: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresentationActionPayload {
    Pages {
        anchors: Vec<u32>,
        #[cfg_attr(feature = "bindings", ts(type = "number"))]
        generation: u64,
    },
    Shift {
        changes: Vec<PresentationLineChangePayload>,
    },
    Select {
        index: usize,
    },
    Step {
        delta: i32,
    },
    Highlight {
        region: Option<PresenterHighlightPayload>,
        #[cfg_attr(feature = "bindings", ts(type = "number"))]
        generation: u64,
        index: usize,
    },
    PanHighlight {
        x: f64,
        y: f64,
        #[cfg_attr(feature = "bindings", ts(type = "number"))]
        generation: u64,
        index: usize,
    },
    Project {
        active: bool,
    },
    Configure {
        mode: PresentationTimerModePayload,
        duration: u32,
    },
    Start,
    Pause,
    Reset,
    Tick,
}

impl From<PresentationTimerModePayload> for TimerMode {
    fn from(mode: PresentationTimerModePayload) -> Self {
        match mode {
            PresentationTimerModePayload::Up => Self::Up,
            PresentationTimerModePayload::Down => Self::Down,
        }
    }
}

impl From<TimerMode> for PresentationTimerModePayload {
    fn from(mode: TimerMode) -> Self {
        match mode {
            TimerMode::Up => Self::Up,
            TimerMode::Down => Self::Down,
        }
    }
}

impl Default for PresentationStatePayload {
    fn default() -> Self {
        PresentationSession::default().into()
    }
}

impl From<PresentationSession> for PresentationStatePayload {
    fn from(state: PresentationSession) -> Self {
        Self {
            index: state.index,
            anchors: state.anchors,
            generation: state.generation,
            projecting: state.projecting,
            highlight: state.highlight.map(Into::into),
            timer: PresentationTimerPayload {
                mode: state.timer.mode.into(),
                duration: state.timer.duration,
                elapsed_ms: state.timer.elapsed_ms,
                started_at_ms: state.timer.started_at_ms,
                auto_start: state.timer.auto_start,
            },
        }
    }
}

impl From<PresentationStatePayload> for PresentationSession {
    fn from(state: PresentationStatePayload) -> Self {
        Self {
            index: state.index,
            anchors: state.anchors,
            generation: state.generation,
            projecting: state.projecting,
            highlight: state.highlight.map(Into::into),
            timer: Timer {
                mode: state.timer.mode.into(),
                duration: state.timer.duration,
                elapsed_ms: state.timer.elapsed_ms,
                started_at_ms: state.timer.started_at_ms,
                auto_start: state.timer.auto_start,
            },
        }
    }
}

impl From<PresentationActionPayload> for Action {
    fn from(value: PresentationActionPayload) -> Self {
        use PresentationActionPayload as Input;
        match value {
            Input::Pages {
                anchors,
                generation,
            } => Self::Pages {
                anchors,
                generation,
            },
            Input::Shift { changes } => Self::Shift {
                changes: changes
                    .into_iter()
                    .map(|change| LineChange {
                        start: change.start,
                        end: change.end,
                        inserted: change.inserted,
                    })
                    .collect(),
            },
            Input::Select { index } => Self::Select { index },
            Input::Step { delta } => Self::Step { delta },
            Input::Highlight {
                region,
                generation,
                index,
            } => Self::Highlight {
                region: region.map(Into::into),
                generation,
                index,
            },
            Input::PanHighlight {
                x,
                y,
                generation,
                index,
            } => Self::PanHighlight {
                x,
                y,
                generation,
                index,
            },
            Input::Project { active } => Self::Project { active },
            Input::Configure { mode, duration } => Self::Configure {
                mode: mode.into(),
                duration,
            },
            Input::Start => Self::Start,
            Input::Pause => Self::Pause,
            Input::Reset => Self::Reset,
            Input::Tick => Self::Tick,
        }
    }
}

pub fn reduce_presentation(
    state: PresentationStatePayload,
    action: PresentationActionPayload,
    now_ms: u64,
) -> PresentationStatePayload {
    let mut session = PresentationSession::from(state);
    session.apply(action.into(), now_ms);
    session.into()
}
