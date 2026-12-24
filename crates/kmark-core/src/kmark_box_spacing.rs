//! Margin and padding shorthand, axes and physical sides. Missing sides stay
//! unspecified so a single override does not erase native element styles.
use crate::kmark_param_schema::{AXES, BOX_SIDES};

/// Indices into the declaration slots, following the four CSS sides.
const X: usize = BOX_SIDES.len();
const Y: usize = X + 1;
const SIDE_AXES: [usize; 4] = [Y, X, Y, X];

/// Expand a validated CSS shorthand in top, right, bottom, left order.
pub(super) fn expand(value: &str) -> [&str; 4] {
    let mut parts = value.split_whitespace();
    let top = parts.next().unwrap_or_default();
    let right = parts.next().unwrap_or(top);
    let bottom = parts.next().unwrap_or(top);
    let left = parts.next().unwrap_or(right);
    [top, right, bottom, left]
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(super) struct BoxSpacing {
    pub(super) shorthand: Option<String>,
    // Sparse declarations stay separate until all same-level comments are merged.
    directions: Option<Box<[Option<String>; BOX_SIDES.len() + AXES.len()]>>,
}

impl BoxSpacing {
    pub(super) fn set(&mut self, index: usize, value: String) {
        self.directions.get_or_insert_with(Default::default)[index] = Some(value);
    }

    pub(super) fn is_set(&self) -> bool {
        self.shorthand.is_some() || self.directions.is_some()
    }

    /// Only a more local layer can erase an inherited, more specific declaration.
    /// An axis replaces just its two inherited edges, a shorthand replaces all.
    pub(super) fn reset_inherited_sides(&mut self, child: &Self) {
        if child.shorthand.is_some() {
            self.directions = None;
        } else if let (Some(parent), Some(local)) = (&mut self.directions, &child.directions) {
            for (side, axis) in SIDE_AXES.into_iter().enumerate() {
                if local[axis].is_some() {
                    parent[side] = None;
                }
            }
        }
    }

    pub(super) fn merge(&mut self, other: &Self) {
        if other.shorthand.is_some() {
            self.shorthand.clone_from(&other.shorthand);
        }
        if let Some(directions) = &other.directions {
            for (index, value) in directions.iter().enumerate() {
                if let Some(value) = value {
                    self.set(index, value.clone());
                }
            }
        }
    }

    fn overrides(&self) -> [Option<&str>; 4] {
        let Some(values) = &self.directions else {
            return [None; 4];
        };
        std::array::from_fn(|i| values[i].as_deref().or(values[SIDE_AXES[i]].as_deref()))
    }

    /// Resolve top, right, bottom and left without imposing defaults on missing sides.
    pub(super) fn resolved(&self) -> [Option<&str>; 4] {
        let mut sides = self.overrides();
        if let Some(base) = self.shorthand.as_deref() {
            for (side, value) in sides.iter_mut().zip(expand(base)) {
                side.get_or_insert(value);
            }
        }
        sides
    }

    /// Retain the compact x/y representation for symmetric tables and Gantt bars.
    pub(super) fn components(&self, mut emit: impl FnMut(&str, &str)) {
        let sides = self.resolved();
        for (axis, [a, b]) in AXES.into_iter().zip([[1, 3], [0, 2]]) {
            match (sides[a], sides[b]) {
                (Some(first), Some(second)) if first == second => emit(axis, first),
                _ => {
                    for i in [a, b] {
                        if let Some(value) = sides[i] {
                            emit(BOX_SIDES[i], value);
                        }
                    }
                }
            }
        }
    }

    /// Fill only missing sides, keeping an authored shorthand intact when possible.
    pub(super) fn css_value(&self, fallback: &str) -> Option<String> {
        if self.directions.is_none() {
            return self.shorthand.clone();
        }
        let mut parts = expand(fallback);
        for (part, value) in parts.iter_mut().zip(self.resolved()) {
            if let Some(value) = value {
                *part = value;
            }
        }
        Some(parts.join(" "))
    }

    /// Page fitting historically suppresses numeric shorthand margins. Keep
    /// that default for existing documents, while honoring explicit edges.
    pub(super) fn use_page_fit_default(&self) -> bool {
        self.directions.is_none() && !self.has_auto()
    }

    pub(super) fn has_auto(&self) -> bool {
        self.resolved().contains(&Some("auto"))
    }

    pub(super) fn push_rules(&self, property: &str, rules: &mut Vec<String>) {
        if let Some(value) = &self.shorthand {
            rules.push(format!("{property}:{value}"));
        }
        for (name, side) in BOX_SIDES.iter().zip(self.overrides()) {
            if let Some(value) = side {
                rules.push(format!("{property}-{name}:{value}"));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::{parse_kmark_param_bundle_parts, render_markdown_preview, KmarkParamBundle};
    use super::*;
    use crate::kmark_param_schema::{is_valid_kmark_value, SPACING_FIELDS};

    fn spacing(bundle: &KmarkParamBundle, field: &str) -> BoxSpacing {
        let page = &bundle.page_directive;
        match field {
            "margin" => &bundle.params.block.margin,
            "padding" => &bundle.params.block.padding,
            "page_margin" => &page.page_margin,
            "page_number_margin" => &page.page_number_margin,
            "page_header_padding" => &page.page_header.padding,
            "page_footer_padding" => &page.page_footer.padding,
            "table_cell_padding" => &bundle.params.table.cell_padding,
            "mermaid_gantt_bar_padding" => &bundle.params.mermaid.gantt_bar_padding,
            _ => unreachable!(),
        }
        .clone()
    }

    fn parse(source: &str) -> KmarkParamBundle {
        parse_kmark_param_bundle_parts(source).1
    }

    #[test]
    fn every_family_parses_six_directions_in_both_syntaxes() {
        for field in SPACING_FIELDS {
            let value = if field == "mermaid_gantt_bar_padding" {
                "7"
            } else {
                "7mm"
            };
            for direction in BOX_SIDES.into_iter().chain(AXES) {
                let key = format!("{field}_{direction}");
                let flat = format!("{key}:{value}");
                let grouped = field
                    .rsplit('_')
                    .fold(format!("{direction}:{value}"), |inner, name| {
                        format!("{name}({inner})")
                    });
                assert!(is_valid_kmark_value(&key, value), "{flat}");
                assert_eq!(
                    is_valid_kmark_value(&key, "auto"),
                    field == "margin",
                    "{key}"
                );
                for invalid in ["-1", "-1mm", "2mm 3mm", "5abc"] {
                    assert!(!is_valid_kmark_value(&key, invalid), "{key}:{invalid}");
                    assert!(!spacing(&parse(&format!("{key}:{invalid}")), field).is_set());
                }
                let expected = BOX_SIDES.map(|side| {
                    let axis = if matches!(side, "left" | "right") {
                        "x"
                    } else {
                        "y"
                    };
                    (side == direction || axis == direction).then_some(value)
                });
                for source in [flat, grouped] {
                    assert_eq!(
                        spacing(&parse(&source), field).resolved(),
                        expected,
                        "{source}"
                    );
                }
            }
        }
    }

    #[test]
    fn same_level_precedence_is_independent_of_order_and_comment_boundaries() {
        for field in SPACING_FIELDS {
            let unit = if field == "mermaid_gantt_bar_padding" {
                ""
            } else {
                "mm"
            };
            let left = format!("{field}_left:8{unit}");
            let x = format!("{field}_x:1{unit} {field}_x:4{unit} {field}_x:invalid");
            let y = format!("{field}_y:3{unit}");
            let base = if matches!(field, "mermaid_gantt_bar_padding" | "page_number_margin") {
                String::new()
            } else {
                format!("{field}:2mm")
            };
            let expected = [3, 4, 3, 8].map(|n| format!("{n}{unit}"));
            for parts in [[&left, &x, &y, &base], [&base, &y, &x, &left]] {
                let mut bundle = KmarkParamBundle::default();
                for part in parts {
                    bundle.merge(&parse(part));
                }
                assert_eq!(
                    spacing(&bundle, field).resolved(),
                    expected.each_ref().map(|v| Some(v.as_str())),
                    "{field}"
                );
            }
        }
    }

    #[test]
    fn child_axis_overrides_inherited_sides_without_affecting_the_other_axis() {
        let preview = render_markdown_preview(
            "<!-- k { page_margin_left:26mm page_margin_top:19mm page_header_center:Text page_header_border_size:1px page_header_padding_left:9px page_footer_center:Foot page_footer_padding:3px 4px page_number:bottom-left page_number_margin_left:17mm -->\n\
             <!-- k page_margin_x:10mm page_header_padding_x:6px page_footer_padding_top:8px page_number_margin_x:7mm -->\n\
             A\n<!-- k page_footer_padding:8px 4px 3px -->\nB\n<!-- k } -->",
        );
        assert_eq!(
            preview.pages.len(),
            1,
            "equivalent footer values must keep the same sheet"
        );
        let page = &preview.pages[0];
        assert_eq!(page.page_style.margin_left.as_str(), "10mm");
        assert_eq!(page.page_style.margin_right.as_str(), "10mm");
        assert_eq!(page.page_style.margin_top.as_str(), "19mm");
        assert_eq!(page.page_style.margin_bottom.as_str(), "18mm");
        assert_eq!(page.page_number_config.margin_left.as_str(), "7mm");
        assert_eq!(page.page_number_config.margin_right.as_str(), "7mm");
        assert_eq!(
            page.page_chrome_config.header.padding.as_deref(),
            Some("0.15em 6px 0.15em 6px")
        );
        assert_eq!(
            page.page_chrome_config.footer.padding.as_deref(),
            Some("8px 4px 3px 4px")
        );
    }

    #[test]
    fn table_and_gantt_receive_resolved_directions_from_scopes_and_presets() {
        let preview = render_markdown_preview(
            "<!-- k define:wide table_cell_padding_left:12px mermaid_gantt_bar_padding_top:6 -->\n\n\
             <!-- k { table_cell_padding_bottom:9px mermaid_gantt_bar_padding_right:7 -->\n\
             <!-- k use:wide table_cell_padding_x:4px -->\n\
             | A |\n| - |\n| B |\n\n\
             <!-- k use:wide mermaid_gantt_bar_padding_y:3 -->\n\
             ~~~mermaid\ngantt\n section Plan\n Review :2026-01-01, 2d\n~~~\n<!-- k } -->",
        );
        let html = &preview.pages[0].html;
        for part in [
            "--kmark-table-cell-padding-x:4px",
            "--kmark-table-cell-padding-bottom:9px",
            "data-kmark-mermaid-gantt-bar-padding-y=\"3\"",
            "data-kmark-mermaid-gantt-bar-padding-right=\"7\"",
        ] {
            assert!(html.contains(part), "{part}: {html}");
        }
    }
}
