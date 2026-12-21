//! Ephemeral media snapshots for the current physical page. No source URL,
//! local path, or rendering object crosses the media channel.
use serde::{Deserialize, Serialize};

/// `occurrence` is zero based and counted per media kind within the page.
/// A new pagination generation invalidates in-flight frames from old markup.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresenterMediaPayload {
    #[cfg_attr(feature = "bindings", ts(type = "number"))]
    pub generation: u64,
    pub index: usize,
    #[cfg_attr(feature = "bindings", ts(type = "number"))]
    pub sequence: u64,
    pub occurrence: usize,
    pub state: PresenterMediaStatePayload,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterMediaStatePayload {
    Laser {
        point: Option<[f64; 2]>,
        color: String,
        size: u32,
    },
    Video {
        time: f64,
        rate: f64,
        volume: f64,
        muted: bool,
        paused: bool,
        played: bool,
    },
    Model {
        orthographic: bool,
        position: [f64; 3],
        target: [f64; 3],
        up: [f64; 3],
        zoom: f64,
        fov: Option<f64>,
        rotation: [f64; 4],
        paused: bool,
    },
}
