pub const DEFAULT_DESKTOP_SPLIT_RATIO: u32 = 50;
pub const MIN_DESKTOP_SPLIT_RATIO: u32 = 20;
pub const MAX_DESKTOP_SPLIT_RATIO: u32 = 80;
const MIN_DESKTOP_PANEL_WIDTH_PX: u32 = 180;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DesktopLayoutPreferences {
    /// Legacy edit percentage, consulted only until a divider width is saved.
    desktop_split_ratio: u32,
    /// Preferred CSS pixels, independent of the current window's available space.
    desktop_preview_width_px: Option<u32>,
}

impl Default for DesktopLayoutPreferences {
    fn default() -> Self {
        Self {
            desktop_split_ratio: DEFAULT_DESKTOP_SPLIT_RATIO,
            desktop_preview_width_px: None,
        }
    }
}

impl DesktopLayoutPreferences {
    pub fn new(desktop_split_ratio: Option<u32>, desktop_preview_width_px: Option<u32>) -> Self {
        Self {
            desktop_split_ratio: desktop_split_ratio
                .filter(|value| (MIN_DESKTOP_SPLIT_RATIO..=MAX_DESKTOP_SPLIT_RATIO).contains(value))
                .unwrap_or(DEFAULT_DESKTOP_SPLIT_RATIO),
            desktop_preview_width_px: desktop_preview_width_px
                .filter(|width| *width >= MIN_DESKTOP_PANEL_WIDTH_PX),
        }
    }

    pub fn desktop_split_ratio(&self) -> u32 {
        self.desktop_split_ratio
    }

    pub fn desktop_preview_width_px(&self) -> Option<u32> {
        self.desktop_preview_width_px
    }
}

#[cfg(test)]
mod tests {
    use super::{
        DesktopLayoutPreferences, DEFAULT_DESKTOP_SPLIT_RATIO, MAX_DESKTOP_SPLIT_RATIO,
        MIN_DESKTOP_SPLIT_RATIO,
    };

    #[test]
    fn uses_default_ratio_for_missing_or_invalid_values() {
        assert_eq!(
            DesktopLayoutPreferences::new(None, None).desktop_split_ratio(),
            DEFAULT_DESKTOP_SPLIT_RATIO
        );
        assert_eq!(
            DesktopLayoutPreferences::new(Some(MIN_DESKTOP_SPLIT_RATIO - 1), None)
                .desktop_split_ratio(),
            DEFAULT_DESKTOP_SPLIT_RATIO
        );
        assert_eq!(
            DesktopLayoutPreferences::new(Some(MAX_DESKTOP_SPLIT_RATIO + 1), None)
                .desktop_split_ratio(),
            DEFAULT_DESKTOP_SPLIT_RATIO
        );
    }

    #[test]
    fn keeps_legacy_ratio_until_a_width_is_available() {
        let legacy = DesktopLayoutPreferences::new(Some(64), None);
        assert_eq!(legacy.desktop_split_ratio(), 64);
        assert_eq!(legacy.desktop_preview_width_px(), None);
        for invalid in [0, 179] {
            assert_eq!(
                DesktopLayoutPreferences::new(Some(64), Some(invalid)),
                legacy
            );
        }
    }

    #[test]
    fn keeps_requested_width_independently_of_legacy_ratio() {
        assert_eq!(
            DesktopLayoutPreferences::new(None, Some(180)).desktop_preview_width_px(),
            Some(180)
        );
        assert_eq!(
            DesktopLayoutPreferences::new(Some(90), Some(2048)).desktop_preview_width_px(),
            Some(2048)
        );
    }
}
