//! Source columns use a fixed Japanese grid, independent of the installed Edit font.
//! The reference sample covers printable L/N/P/S in U+00A0..00FF, 0370..04FF,
//! 2000..2BFF and FF66..FF9F. Only whole-cell advances identical at 15/16/17/20 px
//! in Windows Japanese monospace override unicode-width. Fractional advances and
//! platform-specific fallback fonts are handled at paint time.
use unicode_width::UnicodeWidthStr;

const SAMPLE: &str = include_str!("width_sample.txt");

/// Strip the expected column count at the start of each regression sample row.
pub fn edit_width_sample() -> String {
    SAMPLE.lines().map(|line| &line[1..]).collect()
}

pub(super) fn grapheme_width(text: &str) -> usize {
    let width = UnicodeWidthStr::width(text);
    // Halfwidth voiced marks occupy a cell even when grouped with a kana.
    if text.ends_with(['ﾞ', 'ﾟ']) {
        return width + text.chars().filter(|c| matches!(c, 'ﾞ' | 'ﾟ')).count();
    }
    if width == 1 && text.starts_with(japanese_wide) {
        return 2;
    }
    width
}

#[rustfmt::skip]
fn japanese_wide(c: char) -> bool {
    matches!(c,
          '§'..='¨' | '°'..='±' | '´' | '¶' | '×' | '÷'
        | 'Α'..='Ρ' | 'Σ'..='Ω' | 'α'..='ρ' | 'σ'..='ω' | 'Ё' | 'А'..='я'
        | 'ё' | '‐' | '―'..='‖' | '‘'..='’' | '“'..='”' | '†'..='‡'
        | '‥'..='…' | '‰' | '′'..='″' | '※' | '⁑' | '℃'
        | '№' | '℡' | 'Å' | 'Ⅰ'..='Ⅹ' | 'ⅰ'..='ⅹ' | '←'..='↓'
        | '⇒' | '⇔' | '∀' | '∂'..='∃' | '∇'..='∈' | '∋'
        | '∑' | '√' | '∝'..='∠' | '∥' | '∧'..='∬' | '∮'
        | '∴'..='∵' | '∽' | '≒' | '≠'..='≡' | '≦'..='≧' | '≪'..='≫'
        | '⊂'..='⊃' | '⊆'..='⊇' | '⊥' | '⊿' | '⌒' | '①'..='⓾'
        | '─'..='┃' | '┌' | '┏'..='┐' | '┓'..='└' | '┗'..='┘' | '┛'..='┝'
        | '┠' | '┣'..='┥' | '┨' | '┫'..='┬' | '┯'..='┰' | '┳'..='┴'
        | '┷'..='┸' | '┻'..='┼' | '┿' | '╂' | '╋' | '■'..='□'
        | '▲'..='△' | '▼'..='▽' | '◆'..='◇' | '○' | '◎'..='●' | '◯'
        | '☀'..='☓' | '☖'..='☗' | '☚'..='☯' | '☸' | '☽'..='♇' | '♔'..='♟'
        | '♨' | '♪' | '♭' | '♯' | '✁'..='✄' | '✆'..='✉'
        | '✌'..='✧' | '✩'..='❋' | '❍' | '❏'..='❒' | '❖' | '❘'..='❞'
        | '❡'..='❧' | '❶'..='➔' | '➘'..='➯' | '➱'..='➾'
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::table_format::visual_width;

    #[test]
    fn reference_symbols_use_stable_source_columns() {
        let mut seen = std::collections::HashSet::new();
        for row in SAMPLE.lines() {
            let expected = usize::from(row.as_bytes()[0] - b'0');
            for ch in row[1..].chars() {
                assert!(seen.insert(ch));
                assert_eq!(
                    visual_width(&ch.to_string(), &Default::default()),
                    expected,
                    "{ch:?}"
                );
            }
        }
        assert_eq!(seen.len(), 3450);
        assert_eq!(edit_width_sample().chars().count(), seen.len());
    }

    #[test]
    fn complex_clusters_keep_their_own_advance() {
        for (text, width) in [
            ("●■─Ωα", 10),
            ("♥♡♠•", 4),
            ("ｶﾞﾊﾟ", 4),
            ("カ\u{3099}", 2),
            ("e\u{301}", 1),
            ("\u{200b}\u{200d}\u{fe0f}", 0),
            ("♥\u{fe0f}", 2),
            ("🇯🇵", 2),
            ("👩🏽‍💻", 2),
            ("1️⃣", 2),
            ("●\t■", 6),
        ] {
            assert_eq!(visual_width(text, &Default::default()), width, "{text:?}");
        }
    }
}
