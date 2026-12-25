//! Edit-only projection. All source offsets use CodeMirror's UTF-16 units.
use super::{
    editor::table_rows, has_leading_boundary_pipe, parse_separator_cells, resolve_alignments,
    resolve_column_count, resolve_column_widths, split_table_cells, table_delimiters, visual_width,
    visual_width_at, TableAlignment, TableFormatOptions,
};
use std::ops::Range;

pub struct EditTable {
    pub columns: Vec<(usize, &'static str)>,
    pub rows: Vec<EditTableRow>,
}

pub struct EditTableRow {
    pub line_start: usize,
    /// Zero for a leading boundary pipe, one when the first pipe ends cell one.
    pub first_boundary: usize,
    pub pipes: Vec<usize>,
    /// Freeze tab advances to the source grid before any display padding is applied.
    pub tabs: Vec<(usize, usize)>,
}

pub(crate) fn edit_table(
    source: &str,
    range: Range<usize>,
    utf16: impl Fn(usize) -> usize,
) -> Option<EditTable> {
    let ranges = table_rows(source, range);
    let separator = parse_separator_cells(&split_table_cells(&source[ranges.get(1)?.clone()]))?;
    let header = split_table_cells(&source[ranges[0].clone()]);
    let body: Vec<_> = ranges[2..]
        .iter()
        .map(|r| split_table_cells(&source[r.clone()]))
        .collect();
    let options = TableFormatOptions {
        infer_numeric_alignment: false,
        ..Default::default()
    };
    let count = resolve_column_count(&header, &separator, &body);
    let aligns = resolve_alignments(&separator, &body, count, options);
    let prefix = |at| source[..at].rsplit('\n').next().unwrap_or_default();
    let indent = visual_width(prefix(ranges[0].start), &options);
    let columns = resolve_column_widths(&header, &body, &aligns, options, indent)
        .into_iter()
        .zip(aligns.into_iter().map(|a| match a {
            TableAlignment::Left => "left",
            TableAlignment::Center => "center",
            TableAlignment::Right => "right",
            TableAlignment::Default => "default",
        }))
        .collect();
    let rows = ranges
        .into_iter()
        .map(|r| {
            let line = &source[r.clone()];
            let start = r.start - prefix(r.start).len();
            let mut previous = start;
            let mut column = 0;
            let tabs = source[start..r.end]
                .match_indices('\t')
                .map(|(offset, _)| {
                    let at = start + offset;
                    column += visual_width_at(&source[previous..at], &options, column);
                    let width = options.tab_width - column % options.tab_width;
                    column += width;
                    previous = at + 1;
                    (utf16(at), width)
                })
                .collect();
            EditTableRow {
                line_start: utf16(start),
                first_boundary: usize::from(!has_leading_boundary_pipe(line)),
                pipes: table_delimiters(line)
                    .map(|at| utf16(r.start + at))
                    .collect(),
                tabs,
            }
        })
        .collect();
    Some(EditTable { columns, rows })
}

/// Row-major unpadded pipe distances in CSS pixels. The first row contains the
/// minimum grid distances. Missing boundaries use NaN and receive no padding.
pub fn table_padding(columns: usize, distances: &mut [f64]) {
    if columns == 0 || distances.len() < columns || !distances.len().is_multiple_of(columns) {
        return;
    }
    let (maximum, cells) = distances.split_at_mut(columns);
    for row in cells.chunks_exact(columns) {
        for (target, &width) in maximum.iter_mut().zip(row) {
            *target = target.max(width);
        }
    }
    for row in cells.chunks_exact_mut(columns) {
        for (&target, width) in maximum.iter().zip(row) {
            *width = (target - *width).max(0.);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_view_uses_real_pipes_and_utf16_offsets() {
        let source = "😀\n\n> | a | b |\n> | -: | :-: |\n> | 😀\\|z | `a|b` |\nplain\n\n~~~\n| A | B |\n| - | - |\n~~~";
        let tables = crate::FormatDocument::new(source.to_owned()).edit_tables();
        assert_eq!(tables.len(), 1);
        let table = &tables[0];
        assert_eq!(table.columns, [(5, "right"), (5, "center")]);
        assert_eq!(table.rows.len(), 3);
        assert_eq!(table.rows[0].line_start, 4);
        assert_eq!(table.rows[2].pipes.len(), 3);
        let text: Vec<_> = source.encode_utf16().collect();
        for row in &table.rows {
            assert!(row.pipes.iter().all(|&p| text[p] == b'|' as u16));
        }
    }

    #[test]
    fn display_padding_uses_the_widest_cell_in_each_column() {
        let mut cells = [0., 50., 40., 0., 45.75, 41., f64::NAN, 54., 39.];
        table_padding(3, &mut cells);
        assert_eq!(cells, [0., 54., 41., 0., 8.25, 0., 0., 0., 2.]);
    }
}
