//! Persistence and WASM boundary for the presenter panels.
use kmark_core::presenter_dock::{Action, Axis, Layout, Node, Panel, Zone};
use serde::{Deserialize, Serialize};

macro_rules! dock_enum {
    ($wire:ident, $core:ident, $($variant:ident),+) => {
        #[derive(Debug, Copy, Clone, Serialize, Deserialize, PartialEq, Eq)]
        #[serde(rename_all = "camelCase")]
        #[cfg_attr(feature = "bindings", derive(ts_rs::TS))]
        #[cfg_attr(feature = "bindings", ts(export))]
        pub enum $wire { $($variant),+ }

        impl From<$wire> for $core {
            fn from(value: $wire) -> Self {
                match value { $($wire::$variant => Self::$variant),+ }
            }
        }
        impl From<$core> for $wire {
            fn from(value: $core) -> Self {
                match value { $($core::$variant => Self::$variant),+ }
            }
        }
    }
}

dock_enum!(
    PresenterPanelPayload,
    Panel,
    Slides,
    Current,
    Timer,
    Comments
);
dock_enum!(PresenterAxisPayload, Axis, Horizontal, Vertical);
dock_enum!(
    PresenterDropZonePayload,
    Zone,
    Left,
    Right,
    Top,
    Bottom,
    Center,
    Before,
    After
);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS))]
#[cfg_attr(feature = "bindings", ts(export))]
pub enum PresenterDockNodePayload {
    Tabs {
        panels: Vec<PresenterPanelPayload>,
        active: PresenterPanelPayload,
    },
    Split {
        axis: PresenterAxisPayload,
        weights: Vec<u32>,
        children: Vec<PresenterDockNodePayload>,
    },
}

impl From<Node> for PresenterDockNodePayload {
    fn from(value: Node) -> Self {
        match value {
            Node::Tabs { panels, active } => Self::Tabs {
                panels: panels.into_iter().map(Into::into).collect(),
                active: active.into(),
            },
            Node::Split {
                axis,
                weights,
                children,
            } => Self::Split {
                axis: axis.into(),
                weights,
                children: children.into_iter().map(Into::into).collect(),
            },
        }
    }
}

impl From<PresenterDockNodePayload> for Node {
    fn from(value: PresenterDockNodePayload) -> Self {
        match value {
            PresenterDockNodePayload::Tabs { panels, active } => Self::Tabs {
                panels: panels.into_iter().map(Into::into).collect(),
                active: active.into(),
            },
            PresenterDockNodePayload::Split {
                axis,
                weights,
                children,
            } => Self::Split {
                axis: axis.into(),
                weights,
                children: children.into_iter().map(Into::into).collect(),
            },
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS))]
#[cfg_attr(feature = "bindings", ts(export))]
pub struct PresenterDockPayload {
    pub root: PresenterDockNodePayload,
    pub hidden: Vec<PresenterPanelPayload>,
}

impl Default for PresenterDockPayload {
    fn default() -> Self {
        Layout::default().into()
    }
}

impl From<Layout> for PresenterDockPayload {
    fn from(value: Layout) -> Self {
        Self {
            root: value.root.into(),
            hidden: value.hidden.into_iter().map(Into::into).collect(),
        }
    }
}

impl From<PresenterDockPayload> for Layout {
    fn from(value: PresenterDockPayload) -> Self {
        Self {
            root: value.root.into(),
            hidden: value.hidden.into_iter().map(Into::into).collect(),
        }
    }
}

impl PresenterDockPayload {
    /// Storage migration only. Invalid v1 slots must be eligible for recovery.
    pub fn migrate_v1(self) -> Option<Self> {
        Layout::from(self).migrate_v1().map(Into::into)
    }

    pub fn normalized(self) -> Self {
        let layout = Layout::from(self);
        if layout.valid() {
            layout.into()
        } else {
            Self::default()
        }
    }

    pub fn reduce(self, action: PresenterDockActionPayload) -> Self {
        Layout::from(self).reduce(action.into()).into()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS))]
#[cfg_attr(feature = "bindings", ts(export))]
pub enum PresenterDockActionPayload {
    Select {
        panel: PresenterPanelPayload,
    },
    Toggle {
        panel: PresenterPanelPayload,
    },
    Place {
        panel: PresenterPanelPayload,
        target: Option<PresenterPanelPayload>,
        zone: PresenterDropZonePayload,
    },
    Resize {
        before: PresenterPanelPayload,
        after: PresenterPanelPayload,
        share: u32,
    },
}

impl From<PresenterDockActionPayload> for Action {
    fn from(value: PresenterDockActionPayload) -> Self {
        match value {
            PresenterDockActionPayload::Select { panel } => Self::Select(panel.into()),
            PresenterDockActionPayload::Toggle { panel } => Self::Toggle(panel.into()),
            PresenterDockActionPayload::Place {
                panel,
                target,
                zone,
            } => Self::Place {
                panel: panel.into(),
                target: target.map(Into::into),
                zone: zone.into(),
            },
            PresenterDockActionPayload::Resize {
                before,
                after,
                share,
            } => Self::Resize {
                before: before.into(),
                after: after.into(),
                share,
            },
        }
    }
}
