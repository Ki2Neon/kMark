//! Sheet boundaries depend on what would be drawn on the sheet. Keep raw
//! directives intact for inheritance, serialization and later re-enabling.
use super::{
    CssLength, DocumentPageConfig, PageChromeRegionConfig, PageNumberConfig, PageNumberPosition,
    PageStyle, PreviewTextStyle,
};

impl DocumentPageConfig {
    pub(super) fn requires_new_sheet(&self, next: &Self) -> bool {
        next.page_number_config.reset
            || !self
                .default_page_style
                .same_geometry(&next.default_page_style)
            || !self
                .page_number_config
                .same_display(&next.page_number_config)
            || !self.page_chrome_config.header.same_display(
                &next.page_chrome_config.header,
                &self.default_text_style.font_family,
            )
            || !self.page_chrome_config.footer.same_display(
                &next.page_chrome_config.footer,
                &self.default_text_style.font_family,
            )
    }
}

impl PageStyle {
    fn same_geometry(&self, other: &Self) -> bool {
        self.width.equivalent(&other.width)
            && self.height.equivalent(&other.height)
            && self.margin_top.equivalent(&other.margin_top)
            && self.margin_right.equivalent(&other.margin_right)
            && self.margin_bottom.equivalent(&other.margin_bottom)
            && self.margin_left.equivalent(&other.margin_left)
    }
}

impl CssLength {
    fn equivalent(&self, other: &Self) -> bool {
        same_length(self.as_str(), other.as_str())
    }
}

/// Physical CSS lengths use 96 px per inch. Relative units require the
/// same basis, which is resolved by the WebView and unavailable here.
fn same_length(a: &str, b: &str) -> bool {
    fn normalized(value: &str) -> Option<(f64, &str)> {
        let end = value
            .find(|c: char| !c.is_ascii_digit() && c != '.')
            .unwrap_or(value.len());
        let number = value[..end].parse::<f64>().ok()?;
        if number == 0.0 {
            return Some((0.0, "px"));
        }
        let scale = match &value[end..] {
            "mm" => 96.0 / 25.4,
            "cm" => 96.0 / 2.54,
            "in" => 96.0,
            "pt" => 96.0 / 72.0,
            "pc" => 16.0,
            unit => return Some((number, unit)),
        };
        Some((number * scale, "px"))
    }
    a == b
        || normalized(a)
            .zip(normalized(b))
            .is_some_and(|((x, u), (y, v))| {
                u == v && (x - y).abs() <= 4.0 * f64::EPSILON * x.abs().max(y.abs())
            })
}

fn color(value: &str) -> Option<(u8, u8, u8, f32)> {
    use cssparser::color::{parse_hash_color, parse_named_color};
    if let Some(hex) = value.strip_prefix('#') {
        return parse_hash_color(hex.as_bytes()).ok();
    }
    if value == "transparent" {
        return Some((0, 0, 0, 0.0));
    }
    if let Ok((r, g, b)) = parse_named_color(value) {
        return Some((r, g, b, 1.0));
    }
    // The directive parser already validated rgb()/rgba() and its arguments.
    let (_, args) = value.strip_suffix(')')?.split_once('(')?;
    let mut args = args.split([',', ' ', '/', '\t']).filter(|s| !s.is_empty());
    let channel = |s: &str, max: f32| -> Option<f32> {
        let n = match s.strip_suffix('%') {
            Some(percent) => percent.parse::<f32>().ok()? / 100.0 * max,
            None => s.parse::<f32>().ok()?,
        };
        Some(n.clamp(0.0, max))
    };
    let rgb = |s| channel(s, 255.0).map(|v| v.round() as u8);
    Some((
        rgb(args.next()?)?,
        rgb(args.next()?)?,
        rgb(args.next()?)?,
        channel(args.next().unwrap_or("1"), 1.0)?,
    ))
}

fn same_color(a: &str, b: &str) -> bool {
    a == b || color(a).zip(color(b)).is_some_and(|(a, b)| a == b)
}

impl PageNumberConfig {
    fn shown(&self) -> bool {
        self.visible
            && self.position != PageNumberPosition::None
            && !same_length(self.font_size.as_str(), "0")
            && !color(&self.color).is_some_and(|c| c.3 == 0.0)
    }

    fn same_display(&self, other: &Self) -> bool {
        use PageNumberPosition::*;
        match (self.shown(), other.shown()) {
            (false, false) => return true,
            (true, true) => (),
            _ => return false,
        }
        // Start is read only at document start and on an explicit reset.
        // An unused margin cannot move the number at its current position.
        let vertical = match self.position {
            TopLeft | TopCenter | TopRight => self.margin_top.equivalent(&other.margin_top),
            _ => self.margin_bottom.equivalent(&other.margin_bottom),
        };
        let horizontal = match self.position {
            TopLeft | BottomLeft => self.margin_left.equivalent(&other.margin_left),
            TopRight | BottomRight => self.margin_right.equivalent(&other.margin_right),
            _ => true,
        };
        let uses_counter = self.format.contains("{page}") || self.format.contains("{total}");
        self.position == other.position
            && self.format == other.format
            && (!uses_counter || (self.count == other.count && self.style == other.style))
            && self.font_size.equivalent(&other.font_size)
            && same_color(&self.color, &other.color)
            && vertical
            && horizontal
    }
}

impl PageChromeRegionConfig {
    fn slots(&self) -> [&str; 3] {
        [&self.left, &self.center, &self.right].map(|s| s.as_deref().unwrap_or(""))
    }

    fn shown(&self) -> bool {
        self.enabled
            && self.opacity.parse::<f64>() != Ok(0.0)
            && self.slots().iter().any(|s| !s.is_empty())
            && (self.border().is_some()
                || (self.slots().iter().any(|s| !s.trim().is_empty())
                    && !self
                        .font_size
                        .as_deref()
                        .is_some_and(|s| same_length(s, "0"))
                    && !self
                        .font_color
                        .as_deref()
                        .and_then(color)
                        .is_some_and(|c| c.3 == 0.0)))
    }

    fn border(&self) -> Option<(&str, &str, &str)> {
        let style = self
            .border_style
            .as_deref()
            .unwrap_or(if self.border_size.is_some() {
                "solid"
            } else {
                "none"
            });
        let width = self.border_size.as_deref().unwrap_or("medium");
        (style != "none" && !same_length(width, "0")).then(|| {
            (
                style,
                width,
                self.border_color.as_deref().unwrap_or("currentcolor"),
            )
        })
    }

    fn padding_sides(&self) -> [&str; 4] {
        let default = if self.border_size.is_some() || self.border_style.is_some() {
            "0.15em 0.45em"
        } else {
            "0"
        };
        let mut parts = self
            .padding
            .as_deref()
            .unwrap_or(default)
            .split_ascii_whitespace();
        let top = parts.next().unwrap_or("0");
        let right = parts.next().unwrap_or(top);
        [
            top,
            right,
            parts.next().unwrap_or(top),
            parts.next().unwrap_or(right),
        ]
    }

    fn same_display(&self, other: &Self, sheet_font: &str) -> bool {
        match (self.shown(), other.shown()) {
            (false, false) => return true,
            (true, true) => (),
            _ => return false,
        }
        let same_border = match (self.border(), other.border()) {
            (Some((s, w, c)), Some((t, v, d))) => s == t && same_length(w, v) && same_color(c, d),
            (None, None) => true,
            _ => false,
        };
        self.slots() == other.slots()
            && self.opacity.parse::<f64>() == other.opacity.parse::<f64>()
            && self
                .offset
                .as_ref()
                .zip(other.offset.as_ref())
                .map_or(self.offset == other.offset, |(x, y)| x.equivalent(y))
            && same_length(
                self.font_size.as_deref().unwrap_or("10pt"),
                other.font_size.as_deref().unwrap_or("10pt"),
            )
            && self
                .font_family
                .as_deref()
                .unwrap_or(sheet_font)
                .eq_ignore_ascii_case(other.font_family.as_deref().unwrap_or(sheet_font))
            && same_color(
                self.font_color.as_deref().unwrap_or("currentcolor"),
                other.font_color.as_deref().unwrap_or("currentcolor"),
            )
            && same_border
            && self
                .padding_sides()
                .into_iter()
                .zip(other.padding_sides())
                .all(|(x, y)| same_length(x, y))
    }
}

/// A run starts at an original source line. A missing override restores
/// the sheet's base typography. No extra container may alter document flow.
#[derive(Clone)]
pub(super) struct PageTextRun {
    line: usize,
    style: Option<String>,
}

impl PageTextRun {
    pub(super) fn changes_between(runs: &[Self], start: usize, end: usize) -> bool {
        runs.get(runs.partition_point(|run| run.line <= start))
            .is_some_and(|run| run.line <= end)
    }

    pub(super) fn record(
        runs: &mut Vec<Self>,
        line: usize,
        base: &PreviewTextStyle,
        text: &PreviewTextStyle,
    ) {
        let style = (!base.font_size.equivalent(&text.font_size)
            || base.font_family != text.font_family
            || base.heading_font_family != text.heading_font_family)
            .then(|| {
                let heading = if text.heading_font_family.is_empty() {
                    &text.font_family
                } else {
                    &text.heading_font_family
                };
                format!(
                    "--kmark-paper-size:{};--kmark-paper-family:{};--kmark-paper-heading:{};",
                    text.font_size.as_str(),
                    text.font_family,
                    heading
                )
            });
        if runs.last().and_then(|r| r.style.as_ref()) != style.as_ref() {
            runs.push(Self { line, style });
        }
    }

    pub(super) fn at(runs: &[Self], line: usize) -> Option<&str> {
        let end = runs.partition_point(|run| run.line <= line);
        runs[..end].last()?.style.as_deref()
    }
}
