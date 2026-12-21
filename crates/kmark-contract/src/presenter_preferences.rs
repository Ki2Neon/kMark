//! Persistent defaults for future presenter windows. Live projection, media,
//! navigation and timer progress never enter this contract.
use crate::presentation::PresentationTimerModePayload;
use crate::presenter_dock::PresenterDockPayload;
use kmark_core::presentation::{Timer, MAX_COUNTDOWN_SECONDS};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterListLayoutPayload {
    Vertical,
    Horizontal,
    Grid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterListModePayload {
    Thumbnails,
    Numbers,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterThumbnailSizePayload {
    Small,
    Medium,
    Large,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterFitPayload {
    Page,
    Width,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterHighlightShapePayload {
    #[default]
    Rectangle,
    Circle,
    Ellipse,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresenterHighlightSettingsPayload {
    pub duration_ms: u32,
    // Opt in to skipping the zoom if the viewing system requests reduced motion.
    #[serde(default)]
    pub respect_reduced_motion: bool,
    pub darkness: u32,
    pub margin: u32,
    pub shape: PresenterHighlightShapePayload,
}

impl Default for PresenterHighlightSettingsPayload {
    fn default() -> Self {
        Self {
            duration_ms: 450,
            respect_reduced_motion: false,
            darkness: 65,
            margin: 20,
            shape: PresenterHighlightShapePayload::Rectangle,
        }
    }
}

impl PresenterHighlightSettingsPayload {
    fn normalized(self) -> Self {
        Self {
            duration_ms: self.duration_ms.min(2000),
            darkness: self.darkness.min(100),
            margin: self.margin.min(80),
            ..self
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterLaserModePayload {
    #[default]
    Hold,
    Toggle,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresenterLaserSettingsPayload {
    pub color: String,
    pub size: u32,
    pub mode: PresenterLaserModePayload,
}

impl Default for PresenterLaserSettingsPayload {
    fn default() -> Self {
        Self {
            color: "#FF3030".to_owned(),
            size: 14,
            mode: PresenterLaserModePayload::Hold,
        }
    }
}

impl PresenterLaserSettingsPayload {
    fn normalized_size(&self) -> u32 {
        self.size.clamp(4, 64)
    }
}

impl<'de> Deserialize<'de> for PresenterLaserSettingsPayload {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct Laser {
            color: String,
            size: u32,
            mode: PresenterLaserModePayload,
        }
        let Laser { color, size, mode } = Laser::deserialize(deserializer)?;
        if !color
            .strip_prefix('#')
            .is_some_and(|rgb| rgb.len() == 6 && rgb.bytes().all(|byte| byte.is_ascii_hexdigit()))
        {
            return Err(serde::de::Error::custom("expected #RRGGBB laser color"));
        }
        Ok(Self { color, size, mode })
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterMouseActionPayload {
    #[default]
    Interact,
    Laser,
    Select,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresenterMouseBindingsPayload {
    pub left: PresenterMouseActionPayload,
    pub middle: PresenterMouseActionPayload,
    pub right: PresenterMouseActionPayload,
}

impl Default for PresenterMouseBindingsPayload {
    fn default() -> Self {
        Self {
            left: PresenterMouseActionPayload::Interact,
            middle: PresenterMouseActionPayload::Laser,
            right: PresenterMouseActionPayload::Select,
        }
    }
}

/// Both saved preferences and incoming patches must keep all actions reachable.
impl<'de> Deserialize<'de> for PresenterMouseBindingsPayload {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct Bindings {
            left: PresenterMouseActionPayload,
            middle: PresenterMouseActionPayload,
            right: PresenterMouseActionPayload,
        }
        let Bindings {
            left,
            middle,
            right,
        } = Bindings::deserialize(deserializer)?;
        if left == middle || left == right || middle == right {
            return Err(serde::de::Error::custom("duplicate presenter mouse action"));
        }
        Ok(Self {
            left,
            middle,
            right,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresenterPreferencesPayload {
    pub layout: PresenterDockPayload,
    pub list_layout: PresenterListLayoutPayload,
    pub list_mode: PresenterListModePayload,
    pub size: PresenterThumbnailSizePayload,
    pub fit: PresenterFitPayload,
    pub mode: PresentationTimerModePayload,
    pub duration: u32,
    #[serde(default)]
    pub highlight: PresenterHighlightSettingsPayload,
    #[serde(default)]
    pub laser: PresenterLaserSettingsPayload,
    #[serde(default)]
    pub bindings: PresenterMouseBindingsPayload,
}

impl Default for PresenterPreferencesPayload {
    fn default() -> Self {
        Self {
            layout: PresenterDockPayload::default(),
            list_layout: PresenterListLayoutPayload::Vertical,
            list_mode: PresenterListModePayload::Thumbnails,
            size: PresenterThumbnailSizePayload::Medium,
            fit: PresenterFitPayload::Page,
            mode: PresentationTimerModePayload::Up,
            duration: Timer::default().duration,
            highlight: PresenterHighlightSettingsPayload::default(),
            laser: PresenterLaserSettingsPayload::default(),
            bindings: PresenterMouseBindingsPayload::default(),
        }
    }
}

/// Only explicitly changed fields are replaced under the storage lock.
#[derive(Debug, Clone, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export, optional_fields))]
pub struct PresenterPreferencesPatchPayload {
    pub layout: Option<PresenterDockPayload>,
    pub list_layout: Option<PresenterListLayoutPayload>,
    pub list_mode: Option<PresenterListModePayload>,
    pub size: Option<PresenterThumbnailSizePayload>,
    pub fit: Option<PresenterFitPayload>,
    pub mode: Option<PresentationTimerModePayload>,
    pub duration: Option<u32>,
    pub highlight: Option<PresenterHighlightSettingsPayload>,
    pub laser: Option<PresenterLaserSettingsPayload>,
    pub bindings: Option<PresenterMouseBindingsPayload>,
}

/// The storage decoder rejects damaged slots so both stores can recover the
/// previous generation before considering the factory layout.
#[derive(Clone, Debug, PartialEq, Eq, Default, Serialize)]
#[serde(transparent)]
pub struct StoredPresenterPreferences(pub PresenterPreferencesPayload);

impl<'de> Deserialize<'de> for StoredPresenterPreferences {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut value = PresenterPreferencesPayload::deserialize(deserializer)?;
        if value.layout != value.layout.clone().normalized() {
            value.layout = value
                .layout
                .migrate_v1()
                .ok_or_else(|| serde::de::Error::custom("invalid presenter dock layout"))?;
        }
        if !(1..=MAX_COUNTDOWN_SECONDS).contains(&value.duration)
            || value.highlight != value.highlight.normalized()
            || value.laser.size != value.laser.normalized_size()
        {
            return Err(serde::de::Error::custom("invalid presenter preferences"));
        }
        Ok(Self(value))
    }
}

impl StoredPresenterPreferences {
    pub fn update(self, patch: PresenterPreferencesPatchPayload) -> Self {
        let current = self.0;
        Self(PresenterPreferencesPayload {
            layout: patch
                .layout
                .map(PresenterDockPayload::normalized)
                .unwrap_or(current.layout),
            list_layout: patch.list_layout.unwrap_or(current.list_layout),
            list_mode: patch.list_mode.unwrap_or(current.list_mode),
            size: patch.size.unwrap_or(current.size),
            fit: patch.fit.unwrap_or(current.fit),
            mode: patch.mode.unwrap_or(current.mode),
            duration: patch
                .duration
                .unwrap_or(current.duration)
                .clamp(1, MAX_COUNTDOWN_SECONDS),
            highlight: patch.highlight.unwrap_or(current.highlight).normalized(),
            laser: patch
                .laser
                .map(|laser| PresenterLaserSettingsPayload {
                    size: laser.normalized_size(),
                    ..laser
                })
                .unwrap_or(current.laser),
            bindings: patch.bindings.unwrap_or(current.bindings),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn successive_edits_from_different_windows_preserve_unrelated_preferences() {
        let state =
            StoredPresenterPreferences::default().update(PresenterPreferencesPatchPayload {
                list_layout: Some(PresenterListLayoutPayload::Horizontal),
                mode: Some(PresentationTimerModePayload::Down),
                duration: Some(0),
                ..Default::default()
            });
        assert_eq!(state.0.duration, 1);
        let updated = state.update(PresenterPreferencesPatchPayload {
            layout: Some(PresenterDockPayload::default()),
            duration: Some(u32::MAX),
            ..Default::default()
        });
        assert_eq!(
            updated.0.list_layout,
            PresenterListLayoutPayload::Horizontal
        );
        assert_eq!(updated.0.mode, PresentationTimerModePayload::Down);
        assert_eq!(updated.0.duration, MAX_COUNTDOWN_SECONDS);
    }

    #[test]
    fn pointer_edits_respect_bounds_and_preserve_other_groups() {
        let first =
            StoredPresenterPreferences::default().update(PresenterPreferencesPatchPayload {
                highlight: Some(PresenterHighlightSettingsPayload {
                    duration_ms: u32::MAX,
                    respect_reduced_motion: true,
                    darkness: 101,
                    margin: 81,
                    shape: PresenterHighlightShapePayload::Ellipse,
                }),
                laser: Some(PresenterLaserSettingsPayload {
                    color: "#a1b2c3".into(),
                    size: 0,
                    mode: PresenterLaserModePayload::Toggle,
                }),
                ..Default::default()
            });
        assert_eq!(
            first.0.highlight,
            PresenterHighlightSettingsPayload {
                duration_ms: 2000,
                respect_reduced_motion: true,
                darkness: 100,
                margin: 80,
                shape: PresenterHighlightShapePayload::Ellipse,
            }
        );
        assert_eq!(first.0.laser.size, 4);
        let second = first.update(PresenterPreferencesPatchPayload {
            highlight: Some(PresenterHighlightSettingsPayload {
                duration_ms: 0,
                respect_reduced_motion: false,
                darkness: 0,
                margin: 0,
                shape: PresenterHighlightShapePayload::Circle,
            }),
            ..Default::default()
        });
        assert_eq!(second.0.highlight.duration_ms, 0);
        assert_eq!(second.0.highlight.darkness, 0);
        assert_eq!(second.0.highlight.margin, 0);
        assert_eq!(second.0.laser.color, "#a1b2c3");
        assert_eq!(second.0.laser.mode, PresenterLaserModePayload::Toggle);
        let third = second.update(PresenterPreferencesPatchPayload {
            laser: Some(PresenterLaserSettingsPayload {
                size: u32::MAX,
                ..Default::default()
            }),
            ..Default::default()
        });
        assert_eq!(third.0.laser.size, 64);
        assert_eq!(
            third.0.highlight.shape,
            PresenterHighlightShapePayload::Circle
        );
    }
}
