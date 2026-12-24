//! Ratio presentation is resolved only once the number of actual targets
//! is known. Invalid counts leave the normal table or flex markup intact.
use super::{
    push_optional_data_attribute, KmarkAlign, KmarkLayout, KmarkParams, KmarkRootDecoration,
    KmarkSizeValue, KmarkTableLayout, KmarkVerticalAlign,
};
use quick_xml::{events::Event, Reader};
use std::fmt::Write;

/// A direct child's position in its own allocation. This belongs to the
/// child's box, not to the track list or the text inside the child.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct SlotPlacement {
    pub(super) align: Option<KmarkAlign>,
    pub(super) valign: Option<KmarkVerticalAlign>,
}

impl SlotPlacement {
    pub(super) fn merge(&mut self, other: Self) {
        self.align = other.align.or(self.align);
        self.valign = other.valign.or(self.valign);
    }

    /// Only completed ratio grids consume these properties. An unfinished
    /// ratio that falls back to flex must not change a child's align-self.
    pub(super) fn push_rules(self, rules: &mut Vec<String>) {
        if let Some(x) = self.align {
            rules.push(format!("--kmark-slot-x:{}", x.css_position()));
        }
        if let Some(y) = self.valign {
            let position = match y {
                KmarkVerticalAlign::Top => "start",
                KmarkVerticalAlign::Center => "center",
                KmarkVerticalAlign::Bottom => "end",
            };
            rules.push(format!("--kmark-slot-y:{position}"));
        }
    }
}

impl KmarkParams {
    /// Column count is from the Markdown delimiter row, independent of merges.
    pub(super) fn table_colgroup(&mut self, columns: usize) -> String {
        let Some(ratio) = self.ratio.as_ref().filter(|ratio| ratio.len() == columns) else {
            return String::new();
        };
        self.table.layout = Some(KmarkTableLayout::Fixed);
        if let Some(width) = ratio.fixed_sum() {
            self.block.width = Some(KmarkSizeValue::Length(width));
        }
        let mut html = String::from("<colgroup>");
        for width in ratio.column_widths() {
            write!(html, "<col style=\"width:{width}\" />").unwrap();
        }
        html.push_str("</colgroup>");
        html
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct RatioGrid {
    start: usize,
    count: usize,
    wrap: bool,
    opening: String,
}

impl RatioGrid {
    pub(super) fn new(params: &KmarkParams, start: usize) -> Option<Self> {
        let ratio = params.ratio.as_ref()?;
        let layout = params.layout.layout?;
        let wrap = params.layout.wrap == Some(true);
        let mut style = String::from("display:grid;--kmark-ratio-shrink:1;");
        let axis = match layout {
            KmarkLayout::Row => {
                // In a bounded row, the tallest paragraph must not take
                // space from other wrapped rows. Unbounded rows keep their
                // individual content heights in continuous view.
                if params.layout.in_ratio_grid
                    || matches!(&params.block.height, Some(KmarkSizeValue::Length(h)) if h != "auto")
                {
                    style.push_str("grid-auto-rows:minmax(0,1fr);");
                }
                "columns"
            }
            KmarkLayout::Column => {
                style.push_str("grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);");
                "rows"
            }
        };
        write!(style, "grid-template-{axis}:{};", ratio.grid_template()).unwrap();
        if let Some(gap) = &params.layout.gap {
            write!(style, "gap:calc({gap} * var(--kmark-ratio-shrink,1));").unwrap();
        }
        params.layout.push_grid_alignment(&mut style);
        if let Some(box_style) = params.block.to_box_style() {
            style.push_str(&box_style);
        }
        let decoration = KmarkRootDecoration {
            style: Some(style),
            page_valign: params.page.valign,
            paper_text: None,
        };
        let mut opening = format!(
            "<div class=\"kmark-scope{}\" data-kmark-ratio=\"{}\" data-kmark-tracks=\"{}\" data-kmark-static-height=\"{}\"",
            decoration.class_suffix(),
            layout.css_direction(),
            ratio.canonical(),
            ratio.static_px(),
        );
        if matches!(layout, KmarkLayout::Column) && ratio.fixed_sum().is_some() {
            opening.push_str(" data-kmark-ratio-fixed=\"true\"");
        }
        if wrap {
            opening.push_str(" data-kmark-ratio-wrap=\"true\"");
        }
        let height = match &params.block.height {
            Some(KmarkSizeValue::Length(height)) if height != "auto" => Some(height.as_str()),
            Some(KmarkSizeValue::Fit) if layout == KmarkLayout::Column => Some("fit-content"),
            _ => None,
        };
        push_optional_data_attribute(&mut opening, "data-kmark-ratio-height", height);
        opening.push_str(&decoration.data_and_style_attributes());
        opening.push('>');
        Some(Self {
            start,
            count: ratio.len(),
            wrap,
            opening,
        })
    }

    /// Keep the ordinary flex opening until the final child closes. The
    /// emitter can then fall back without dropping partially edited content.
    pub(super) fn finish(self, html: &mut String) {
        let Some(items) = html
            .get(self.start..)
            .and_then(|scope| scope.split_once('>'))
            .and_then(|(_, body)| grid_items(body))
        else {
            return;
        };
        if items.is_empty() || (!self.wrap && items.len() != self.count) {
            return;
        }
        let mut grid = self.opening;
        for item in items {
            grid.push_str("<div class=\"kmark-ratio-slot\"><div class=\"kmark-ratio-content\">");
            grid.push_str(item);
            grid.push_str("</div></div>");
        }
        html.replace_range(self.start.., &grid);
    }
}

/// Slice the emitter's own escaped XHTML without reserializing or losing
/// source positions. Image-only paragraphs use display:contents, so their
/// direct images are independent slots. Nested grids remain a single slot.
fn grid_items(body: &str) -> Option<Vec<&str>> {
    let mut reader = Reader::from_str(body);
    let mut items = Vec::new();
    let mut depth: usize = 0;
    let mut item_depth = 0;
    let mut start = 0;
    loop {
        let before = reader.buffer_position() as usize;
        let event = reader.read_event().ok()?;
        let after = reader.buffer_position() as usize;
        match event {
            Event::Start(tag) => {
                if depth == 0
                    && tag.name().as_ref() == b"p"
                    && body.get(before..after)?.contains("display:contents")
                {
                    item_depth = 1;
                } else if depth == item_depth {
                    start = before;
                }
                depth += 1;
            }
            Event::End(_) => {
                depth = depth.checked_sub(1)?;
                if depth < item_depth {
                    item_depth = 0;
                } else if depth == item_depth {
                    items.push(body.get(start..after)?);
                }
            }
            Event::Empty(_) if depth == item_depth => items.push(body.get(before..after)?),
            Event::Eof => return (depth == 0).then_some(items),
            _ if depth == item_depth && !body.get(before..after)?.trim().is_empty() => return None,
            _ => {}
        }
    }
}
