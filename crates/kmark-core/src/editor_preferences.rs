use crate::shortcuts::{normalize_overrides, ShortcutOverrides};
use crate::MarkdownSyntax;

pub type AppFontId = String;
pub type EditFontId = String;

pub const DEFAULT_SYSTEM_FONT_SIZE_PX: u32 = 16;
pub const MIN_SYSTEM_FONT_SIZE_PX: u32 = 11;
pub const MAX_SYSTEM_FONT_SIZE_PX: u32 = 24;
pub const DEFAULT_EDIT_FONT_SIZE_PX: u32 = 15;
pub const MIN_EDIT_FONT_SIZE_PX: u32 = 10;
pub const MAX_EDIT_FONT_SIZE_PX: u32 = 36;
pub const DEFAULT_LINE_WRAPPING_ENABLED: bool = true;

const DEFAULT_APP_FONT_ID: &str = "Aptos";
const DEFAULT_EDIT_FONT_ID: &str = "monospace";
const DEFAULT_APP_FONT_FAMILY: &str = "\"Aptos\", \"Segoe UI Variable\", \"Segoe UI\", sans-serif";
const IOSEVKA_EDIT_FONT_FAMILY: &str = "\"Iosevka Term\", \"Cascadia Code\", Consolas, monospace";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MultiCursorModifier {
    Alt,
    CtrlCmd,
}

impl Default for MultiCursorModifier {
    fn default() -> Self {
        Self::Alt
    }
}

impl MultiCursorModifier {
    pub fn from_str(value: &str) -> Option<Self> {
        match value {
            "alt" => Some(Self::Alt),
            "ctrlCmd" => Some(Self::CtrlCmd),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Alt => "alt",
            Self::CtrlCmd => "ctrlCmd",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StartupEditMode {
    StartPage,
    Blank,
}

impl Default for StartupEditMode {
    fn default() -> Self {
        Self::StartPage
    }
}

impl StartupEditMode {
    pub fn from_str(value: &str) -> Option<Self> {
        match value {
            "start-page" => Some(Self::StartPage),
            "blank" => Some(Self::Blank),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::StartPage => "start-page",
            Self::Blank => "blank",
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum StartupDocumentMode {
    #[default]
    Untitled,
    Memo,
}

impl StartupDocumentMode {
    pub fn parse(value: &str) -> Self {
        match value {
            "memo" => Self::Memo,
            _ => Self::Untitled,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Untitled => "untitled",
            Self::Memo => "memo",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EditorPreferences {
    app_font_id: AppFontId,
    edit_font_id: EditFontId,
    system_font_size_px: u32,
    edit_font_size_px: u32,
    completion_accept_key: &'static str,
    show_markdown_toolbar: bool,
    multi_cursor_modifier: MultiCursorModifier,
    line_wrapping_enabled: bool,
    table_line_wrapping_enabled: bool,
    underscore_underline: bool,
    double_underscore_underline: bool,
    show_line_numbers: bool,
    startup_edit_mode: StartupEditMode,
    startup_document_mode: StartupDocumentMode,
    memo_directory: Option<String>,
    shortcut_overrides: ShortcutOverrides,
    windows_startup_tray_resident_enabled: bool,
}

impl Default for EditorPreferences {
    fn default() -> Self {
        let syntax = MarkdownSyntax::default();
        Self {
            app_font_id: DEFAULT_APP_FONT_ID.to_owned(),
            edit_font_id: DEFAULT_EDIT_FONT_ID.to_owned(),
            system_font_size_px: DEFAULT_SYSTEM_FONT_SIZE_PX,
            edit_font_size_px: DEFAULT_EDIT_FONT_SIZE_PX,
            completion_accept_key: "enter",
            show_markdown_toolbar: true,
            multi_cursor_modifier: MultiCursorModifier::Alt,
            line_wrapping_enabled: DEFAULT_LINE_WRAPPING_ENABLED,
            table_line_wrapping_enabled: false,
            underscore_underline: syntax.underscore_underline,
            double_underscore_underline: syntax.double_underscore_underline,
            show_line_numbers: false,
            startup_edit_mode: StartupEditMode::StartPage,
            startup_document_mode: StartupDocumentMode::Untitled,
            memo_directory: None,
            shortcut_overrides: ShortcutOverrides::new(),
            windows_startup_tray_resident_enabled: true,
        }
    }
}

impl EditorPreferences {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        app_font_id: Option<&str>,
        edit_font_id: Option<&str>,
        system_font_size_px: Option<u32>,
        edit_font_size_px: Option<u32>,
        multi_cursor_modifier: Option<&str>,
        line_wrapping_enabled: Option<bool>,
        show_line_numbers: Option<bool>,
        startup_edit_mode: Option<&str>,
        windows_startup_tray_resident_enabled: Option<bool>,
    ) -> Self {
        let defaults = Self::default();

        Self {
            app_font_id: normalize_font_id(
                app_font_id,
                DEFAULT_APP_FONT_ID,
                &[
                    ("aptos", "Aptos"),
                    ("segoe-ui", "Segoe UI"),
                    ("yu-gothic", "Yu Gothic UI"),
                    ("meiryo", "Meiryo"),
                    ("biz-udp", "BIZ UDPGothic"),
                ],
            ),
            edit_font_id: normalize_font_id(
                edit_font_id,
                DEFAULT_EDIT_FONT_ID,
                &[
                    ("iosevka", "Iosevka Term"),
                    ("cascadia", "Cascadia Code"),
                    ("consolas", "Consolas"),
                    ("aptos", "Aptos"),
                    ("yu-gothic", "Yu Gothic UI"),
                    ("meiryo", "Meiryo"),
                ],
            ),
            system_font_size_px: clamp_system_font_size_px(
                system_font_size_px.unwrap_or(defaults.system_font_size_px),
            ),
            edit_font_size_px: clamp_edit_font_size_px(
                edit_font_size_px.unwrap_or(defaults.edit_font_size_px),
            ),
            completion_accept_key: defaults.completion_accept_key,
            show_markdown_toolbar: defaults.show_markdown_toolbar,
            multi_cursor_modifier: multi_cursor_modifier
                .and_then(MultiCursorModifier::from_str)
                .unwrap_or(defaults.multi_cursor_modifier),
            line_wrapping_enabled: line_wrapping_enabled.unwrap_or(defaults.line_wrapping_enabled),
            table_line_wrapping_enabled: defaults.table_line_wrapping_enabled,
            underscore_underline: defaults.underscore_underline,
            double_underscore_underline: defaults.double_underscore_underline,
            show_line_numbers: show_line_numbers.unwrap_or(defaults.show_line_numbers),
            startup_edit_mode: startup_edit_mode
                .and_then(StartupEditMode::from_str)
                .unwrap_or(defaults.startup_edit_mode),
            startup_document_mode: defaults.startup_document_mode,
            memo_directory: defaults.memo_directory,
            shortcut_overrides: defaults.shortcut_overrides,
            windows_startup_tray_resident_enabled: windows_startup_tray_resident_enabled
                .unwrap_or(defaults.windows_startup_tray_resident_enabled),
        }
    }

    pub fn app_font_id(&self) -> &str {
        &self.app_font_id
    }

    pub fn edit_font_id(&self) -> &str {
        &self.edit_font_id
    }

    pub fn system_font_size_px(&self) -> u32 {
        self.system_font_size_px
    }

    pub fn edit_font_size_px(&self) -> u32 {
        self.edit_font_size_px
    }

    pub fn with_completion_accept_key(mut self, key: Option<&str>) -> Self {
        self.completion_accept_key = match key {
            Some("tab") => "tab",
            Some("enter") => "enter",
            _ => self.completion_accept_key,
        };
        self
    }

    pub fn with_markdown_toolbar(mut self, visible: Option<bool>) -> Self {
        if let Some(visible) = visible {
            self.show_markdown_toolbar = visible;
        }
        self
    }

    pub fn show_markdown_toolbar(&self) -> bool {
        self.show_markdown_toolbar
    }

    pub fn completion_accept_key(&self) -> &'static str {
        self.completion_accept_key
    }

    pub fn multi_cursor_modifier(&self) -> MultiCursorModifier {
        self.multi_cursor_modifier
    }

    pub fn line_wrapping_enabled(&self) -> bool {
        self.line_wrapping_enabled
    }

    pub fn with_table_line_wrapping(mut self, enabled: Option<bool>) -> Self {
        self.table_line_wrapping_enabled = enabled.unwrap_or(self.table_line_wrapping_enabled);
        self
    }

    pub fn table_line_wrapping_enabled(&self) -> bool {
        self.table_line_wrapping_enabled
    }

    /// Keep the user's double-underscore choice when switching to standard Markdown.
    pub fn with_underscore_preferences(
        mut self,
        single: Option<bool>,
        double: Option<bool>,
    ) -> Self {
        self.underscore_underline = single.unwrap_or(self.underscore_underline);
        self.double_underscore_underline = double.unwrap_or(self.double_underscore_underline);
        self
    }

    pub fn underscore_underline(&self) -> bool {
        self.underscore_underline
    }

    pub fn double_underscore_underline(&self) -> bool {
        self.double_underscore_underline
    }

    pub fn markdown_syntax(&self) -> MarkdownSyntax {
        MarkdownSyntax::new(self.underscore_underline, self.double_underscore_underline)
    }

    pub fn show_line_numbers(&self) -> bool {
        self.show_line_numbers
    }

    pub fn startup_edit_mode(&self) -> StartupEditMode {
        self.startup_edit_mode
    }

    pub fn with_memo_preferences(
        mut self,
        startup_mode: Option<&str>,
        directory: Option<&str>,
    ) -> Self {
        self.startup_document_mode = startup_mode
            .map(StartupDocumentMode::parse)
            .unwrap_or_default();
        self.memo_directory = directory
            .filter(|directory| !directory.trim().is_empty())
            .map(str::to_owned);
        self
    }

    pub fn startup_document_mode(&self) -> StartupDocumentMode {
        self.startup_document_mode
    }

    pub fn memo_directory(&self) -> Option<&str> {
        self.memo_directory.as_deref()
    }

    pub fn with_shortcut_overrides(mut self, overrides: &ShortcutOverrides, mac: bool) -> Self {
        self.shortcut_overrides = normalize_overrides(overrides, mac);
        self
    }

    pub fn shortcut_overrides(&self) -> &ShortcutOverrides {
        &self.shortcut_overrides
    }

    pub fn windows_startup_tray_resident_enabled(&self) -> bool {
        self.windows_startup_tray_resident_enabled
    }
}

pub fn resolve_app_font_family(app_font_id: &str) -> String {
    resolve_known_font_family(
        app_font_id,
        &[
            ("aptos", DEFAULT_APP_FONT_FAMILY),
            (
                "segoe ui",
                "\"Segoe UI Variable\", \"Segoe UI\", sans-serif",
            ),
            (
                "segoe ui variable",
                "\"Segoe UI Variable\", \"Segoe UI\", sans-serif",
            ),
            (
                "yu gothic ui",
                "\"Yu Gothic UI\", \"Yu Gothic\", sans-serif",
            ),
            ("meiryo", "\"Meiryo\", sans-serif"),
            (
                "biz udpgothic",
                "\"BIZ UDPGothic\", \"Yu Gothic UI\", sans-serif",
            ),
            (
                "biz udp gothic",
                "\"BIZ UDPGothic\", \"Yu Gothic UI\", sans-serif",
            ),
            ("noto sans jp", "\"Noto Sans JP\", sans-serif"),
            (
                "inter",
                "Inter, \"Segoe UI Variable\", \"Segoe UI\", sans-serif",
            ),
            ("sans-serif", "sans-serif"),
            ("serif", "serif"),
            ("monospace", "monospace"),
        ],
        DEFAULT_APP_FONT_FAMILY,
    )
}

/// Printable ASCII, including space and pipe. A missing glyph has advance zero.
/// Fixed-pitch metadata alone can exclude valid dual-width CJK fonts.
pub fn fixed_ascii_advances(advances: &[u32]) -> bool {
    advances.len() == 95 && advances[0] > 0 && advances.iter().all(|&v| v == advances[0])
}

pub fn resolve_edit_font_family(edit_font_id: &str) -> String {
    let name = sanitize_font_preference(edit_font_id);
    // Only a single verified family can precede the generic monospace fallback.
    if name.is_empty() || name.contains([',', '"', '\'', '\\', '{', '}']) {
        return DEFAULT_EDIT_FONT_ID.to_owned();
    }
    match name.to_ascii_lowercase().as_str() {
        "iosevka term" => IOSEVKA_EDIT_FONT_FAMILY.to_owned(),
        "cascadia code" => "\"Cascadia Code\", Consolas, monospace".to_owned(),
        "consolas" => "\"Consolas\", \"Courier New\", monospace".to_owned(),
        "fira code" => "\"Fira Code\", Consolas, monospace".to_owned(),
        "jetbrains mono" => "\"JetBrains Mono\", Consolas, monospace".to_owned(),
        "monospace" | "sans-serif" | "serif" | "system-ui" => DEFAULT_EDIT_FONT_ID.to_owned(),
        _ => format!("\"{name}\", monospace"),
    }
}

pub fn sanitize_font_preference(value: &str) -> String {
    let mut sanitized = String::with_capacity(value.len());
    let mut previous_was_whitespace = false;

    for character in value.chars() {
        let normalized = match character {
            '\u{0000}'..='\u{001f}' | ';' => ' ',
            _ => character,
        };

        if normalized.is_whitespace() {
            if !previous_was_whitespace {
                sanitized.push(' ');
            }
            previous_was_whitespace = true;
            continue;
        }

        sanitized.push(normalized);
        previous_was_whitespace = false;
    }

    sanitized.trim().to_owned()
}

fn normalize_font_id(
    value: Option<&str>,
    fallback: &str,
    legacy_values: &[(&str, &str)],
) -> String {
    let Some(value) = value else {
        return fallback.to_owned();
    };

    let sanitized = sanitize_font_preference(value);
    if sanitized.is_empty() {
        return fallback.to_owned();
    }

    let normalized = sanitized.to_ascii_lowercase();
    legacy_values
        .iter()
        .find_map(|(legacy_value, display_value)| {
            if normalized == *legacy_value {
                Some((*display_value).to_owned())
            } else {
                None
            }
        })
        .unwrap_or(sanitized)
}

fn clamp_edit_font_size_px(value: u32) -> u32 {
    value.clamp(MIN_EDIT_FONT_SIZE_PX, MAX_EDIT_FONT_SIZE_PX)
}

fn clamp_system_font_size_px(value: u32) -> u32 {
    value.clamp(MIN_SYSTEM_FONT_SIZE_PX, MAX_SYSTEM_FONT_SIZE_PX)
}

fn normalize_font_family(value: &str) -> String {
    if value.contains(',') || value.contains('"') || value.contains('\'') {
        return value.to_owned();
    }

    if value.chars().any(char::is_whitespace) {
        format!("\"{value}\"")
    } else {
        value.to_owned()
    }
}

fn resolve_known_font_family(
    value: &str,
    known_families: &[(&str, &str)],
    fallback: &str,
) -> String {
    let sanitized_value = sanitize_font_preference(value);

    if sanitized_value.is_empty() {
        return fallback.to_owned();
    }

    let normalized_value = sanitized_value.to_ascii_lowercase();
    known_families
        .iter()
        .find_map(|(key, family)| {
            if normalized_value == *key {
                Some((*family).to_owned())
            } else {
                None
            }
        })
        .unwrap_or_else(|| normalize_font_family(&sanitized_value))
}

#[cfg(test)]
mod tests {
    use super::{
        resolve_app_font_family, resolve_edit_font_family, sanitize_font_preference,
        EditorPreferences, StartupEditMode,
    };

    #[test]
    fn sanitizes_font_preference() {
        assert_eq!(sanitize_font_preference("  Aptos;\n"), "Aptos");
    }

    #[test]
    fn resolves_font_families() {
        assert_eq!(
            resolve_app_font_family("aptos"),
            "\"Aptos\", \"Segoe UI Variable\", \"Segoe UI\", sans-serif"
        );
        assert_eq!(
            resolve_edit_font_family("JetBrains Mono"),
            "\"JetBrains Mono\", Consolas, monospace"
        );
    }

    #[test]
    fn generic_monospace_is_default_without_overwriting_an_existing_choice() {
        let defaults = EditorPreferences::default();
        assert_eq!(defaults.edit_font_id(), "monospace");
        assert_eq!(defaults.edit_font_size_px(), 15);
        assert_eq!(resolve_edit_font_family(""), "monospace");
        assert_eq!(
            resolve_edit_font_family(defaults.edit_font_id()),
            "monospace"
        );
        assert_eq!(
            resolve_edit_font_family("Iosevka Term"),
            "\"Iosevka Term\", \"Cascadia Code\", Consolas, monospace"
        );
    }

    #[test]
    fn standard_markdown_temporarily_disables_double_underscore_override() {
        let defaults = EditorPreferences::default();
        assert!(defaults.underscore_underline());
        assert!(!defaults.double_underscore_underline());
        let standard = defaults.with_underscore_preferences(Some(false), Some(true));
        assert!(standard.double_underscore_underline());
        assert!(!standard.markdown_syntax().underscore_underline);
        assert!(!standard.markdown_syntax().double_underscore_underline);
        let restored = standard.with_underscore_preferences(Some(true), None);
        assert!(restored.markdown_syntax().double_underscore_underline);
    }

    #[test]
    fn defaults_to_line_wrapping_and_accepts_horizontal_scrolling() {
        assert!(EditorPreferences::default().line_wrapping_enabled());
        assert!(!EditorPreferences::default().table_line_wrapping_enabled());

        let preferences =
            EditorPreferences::new(None, None, None, None, None, Some(false), None, None, None);

        assert!(!preferences.line_wrapping_enabled());
        let tables = preferences.with_table_line_wrapping(Some(true));
        assert!(tables.table_line_wrapping_enabled());
        assert!(!tables.line_wrapping_enabled());
    }

    #[test]
    fn edit_font_requires_all_printable_ascii_at_one_positive_advance() {
        use super::fixed_ascii_advances;
        let mut widths = [1024; 95];
        assert!(fixed_ascii_advances(&widths));
        assert!(!fixed_ascii_advances(&widths[1..]));
        assert!(!fixed_ascii_advances(&[0; 95]));
        widths[94] = 1023;
        assert!(!fixed_ascii_advances(&widths));
        widths[94] = 0;
        assert!(!fixed_ascii_advances(&widths));
        assert_eq!(resolve_edit_font_family("Arial, monospace"), "monospace");
        assert_eq!(
            resolve_edit_font_family("MS Gothic"),
            "\"MS Gothic\", monospace"
        );
    }

    #[test]
    fn normalizes_legacy_last_opened_startup_mode_to_start_page() {
        let preferences = EditorPreferences::new(
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some("last-opened-file"),
            None,
        );

        assert_eq!(preferences.startup_edit_mode(), StartupEditMode::StartPage);
    }
}
