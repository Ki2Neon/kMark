/// Effective delimiter interpretation for one parse. Keep the stored double
/// preference outside this value so switching to CommonMark is reversible.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MarkdownSyntax {
    pub underscore_underline: bool,
    pub double_underscore_underline: bool,
}

impl Default for MarkdownSyntax {
    fn default() -> Self {
        Self::new(true, false)
    }
}

impl MarkdownSyntax {
    pub fn new(underline: bool, double: bool) -> Self {
        Self {
            underscore_underline: underline,
            double_underscore_underline: underline && double,
        }
    }

    /// Called only on delimiters already recognized by the Markdown parser.
    pub(crate) fn underline_delimiter(self, token: &str) -> bool {
        self.underscore_underline
            && (token == "_" || (self.double_underscore_underline && token == "__"))
    }
}

/// Recognize only plain underline tags. Never forward attributes to HTML.
pub(crate) fn underline_html_tag(raw: &str) -> Option<bool> {
    if raw.eq_ignore_ascii_case("<u>") {
        Some(true)
    } else if raw.eq_ignore_ascii_case("</u>") {
        Some(false)
    } else {
        None
    }
}
