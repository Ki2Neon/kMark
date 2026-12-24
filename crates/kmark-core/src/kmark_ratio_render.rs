//! Ratio presentation is resolved only once the number of actual targets
//! is known. Invalid counts leave the normal table or flex markup intact.
use super::{
    parse_kmark_align_value, parse_kmark_vertical_align_value, push_optional_data_attribute,
    BlockPlacement, KmarkLayout, KmarkParams, KmarkRootDecoration, KmarkSizeValue,
    KmarkTableLayout,
};
use quick_xml::{events::Event, Reader};
use std::fmt::Write;

impl KmarkParams {
    /// Column count is from the Markdown delimiter row, independent of merges.
    pub(super) fn table_colgroup(&mut self, columns: usize) -> String {
        let Some(ratio) = self.ratio.as_ref().filter(|ratio| ratio.len() == columns) else {
            return String::new();
        };
        self.table.layout = Some(KmarkTableLayout::Fixed);
        if let Some(width) = ratio.fixed_sum() {
            self.image.width = Some(KmarkSizeValue::Length(width));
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
    pub(super) fn new(
        params: &KmarkParams,
        start: usize,
        placement: BlockPlacement,
    ) -> Option<Self> {
        let ratio = params.ratio.as_ref()?;
        let layout = params.layout.layout?;
        let wrap = params.layout.wrap == Some(true);
        let mut style = String::from("display:grid;--kmark-ratio-shrink:1;");
        let axis = match layout {
            KmarkLayout::Row => "columns",
            KmarkLayout::Column => {
                style.push_str("grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);");
                "rows"
            }
        };
        write!(style, "grid-template-{axis}:{};", ratio.grid_template()).unwrap();
        if let Some(gap) = &params.layout.gap {
            write!(style, "gap:calc({gap} * var(--kmark-ratio-shrink,1));").unwrap();
        }
        if let Some(box_style) = params.image.to_box_style() {
            style.push_str(&box_style);
        }
        let decoration = KmarkRootDecoration {
            placement,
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
        if let Some(KmarkSizeValue::Length(height)) = &params.image.height {
            if height != "auto" {
                push_optional_data_attribute(&mut opening, "data-kmark-ratio-height", Some(height));
            }
        }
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
            grid.push_str("<div class=\"kmark-ratio-slot\"");
            item.placement.push_attributes(&mut grid);
            grid.push_str("><div class=\"kmark-ratio-content\">");
            grid.push_str(item.html);
            grid.push_str("</div></div>");
        }
        html.replace_range(self.start.., &grid);
    }
}

struct GridItem<'a> {
    html: &'a str,
    placement: BlockPlacement,
}

fn placement(tag: &quick_xml::events::BytesStart<'_>) -> BlockPlacement {
    let mut block = BlockPlacement::default();
    for attr in tag.attributes().flatten() {
        let Ok(value) = std::str::from_utf8(&attr.value) else {
            continue;
        };
        match attr.key.as_ref() {
            b"data-kmark-block-align" => block.horizontal = parse_kmark_align_value(value),
            b"data-kmark-block-valign" => block.vertical = parse_kmark_vertical_align_value(value),
            _ => {}
        }
    }
    block
}

/// Slice the emitter's own escaped XHTML without reserializing or losing
/// source positions. Image-only paragraphs use display:contents, so their
/// direct images are independent slots. Nested grids remain a single slot.
fn grid_items(body: &str) -> Option<Vec<GridItem<'_>>> {
    let mut reader = Reader::from_str(body);
    let mut items = Vec::new();
    let mut depth: usize = 0;
    let mut item_depth = 0;
    let mut start = 0;
    let mut block = BlockPlacement::default();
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
                    block = placement(&tag);
                }
                depth += 1;
            }
            Event::End(_) => {
                depth = depth.checked_sub(1)?;
                if depth < item_depth {
                    item_depth = 0;
                } else if depth == item_depth {
                    items.push(GridItem {
                        html: body.get(start..after)?,
                        placement: block,
                    });
                }
            }
            Event::Empty(tag) if depth == item_depth => items.push(GridItem {
                html: body.get(before..after)?,
                placement: placement(&tag),
            }),
            Event::Eof => return (depth == 0).then_some(items),
            _ if depth == item_depth && !body.get(before..after)?.trim().is_empty() => return None,
            _ => {}
        }
    }
}
