use unicode_segmentation::UnicodeSegmentation;

use crate::render_markdown_preview::first_markdown_heading_text;

const TIMESTAMP_LENGTH: usize = 19;
const MAX_HEADING_BYTES: usize = 120;

/// Stable portion of a managed memo filename. The optional heading suffix can change on save.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct MemoFileName {
    timestamp: String,
    sequence: u32,
}

impl MemoFileName {
    pub fn from_timestamp(timestamp: &str, sequence: u32) -> Self {
        Self {
            timestamp: timestamp.to_owned(),
            sequence,
        }
    }

    pub fn parse(filename: &str) -> Option<Self> {
        let stem = filename.strip_suffix(".md")?;
        let (timestamp, suffix) = stem.split_at_checked(TIMESTAMP_LENGTH)?;
        if !timestamp
            .bytes()
            .enumerate()
            .all(|(index, byte)| match index {
                4 | 7 | 13 | 16 => byte == b'-',
                10 => byte == b'_',
                _ => byte.is_ascii_digit(),
            })
        {
            return None;
        }

        let sequence = if let Some(suffix) = suffix.strip_prefix('-') {
            let sequence = suffix.split('_').next()?.parse::<u32>().ok()?;
            if sequence < 2 {
                return None;
            }
            sequence
        } else if suffix.is_empty() || suffix.starts_with('_') {
            1
        } else {
            return None;
        };
        Some(Self::from_timestamp(timestamp, sequence))
    }

    pub fn timestamp(&self) -> &str {
        &self.timestamp
    }

    pub fn sequence(&self) -> u32 {
        self.sequence
    }

    /// Stable directory identifier, independent of the mutable heading.
    pub fn directory_name(&self) -> String {
        let mut name = self.timestamp.clone();
        if self.sequence > 1 {
            name.push_str(&format!("-{}", self.sequence));
        }
        name
    }

    pub fn parse_directory(name: &str) -> Option<Self> {
        let memo = Self::parse(&format!("{name}.md"))?;
        (memo.directory_name() == name).then_some(memo)
    }

    pub fn filename(&self, content: &str) -> String {
        let mut name = self.directory_name();
        if let Some(heading) = first_markdown_heading_text(content) {
            let suffix = sanitize_heading(&heading);
            if !suffix.is_empty() {
                name.push('_');
                name.push_str(&suffix);
            }
        }
        name.push_str(".md");
        name
    }
}

fn sanitize_heading(heading: &str) -> String {
    let portable = heading
        .chars()
        .map(|character| match character {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '-',
            character if character.is_control() => ' ',
            character => character,
        })
        .collect::<String>();
    let end = portable
        .graphemes(true)
        .scan(0, |bytes, grapheme| {
            *bytes += grapheme.len();
            Some(*bytes)
        })
        .take_while(|bytes| *bytes <= MAX_HEADING_BYTES)
        .last()
        .unwrap_or(0);
    portable[..end]
        .trim_matches(|character: char| character.is_whitespace() || character == '.')
        .to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    const TIMESTAMP: &str = "2026-12-08_14-25-30";

    #[test]
    fn accepts_only_the_canonical_directory_without_a_heading() {
        for sequence in [1, 2, 12] {
            let memo = MemoFileName::from_timestamp(TIMESTAMP, sequence);
            assert_eq!(
                MemoFileName::parse_directory(&memo.directory_name()),
                Some(memo)
            );
        }
        for suffix in ["-1", "-02", "-2_plan", "_plan", ".md"] {
            assert!(MemoFileName::parse_directory(&format!("{TIMESTAMP}{suffix}")).is_none());
        }
    }

    #[test]
    fn derives_title_from_the_first_markdown_heading() {
        let memo = MemoFileName::from_timestamp(TIMESTAMP, 1);
        assert_eq!(
            memo.filename("```md\n# Ignored\n```\n\n**最初** / 見出し\n====\n\n# Next"),
            format!("{TIMESTAMP}_最初 - 見出し.md")
        );
        assert_eq!(memo.filename("No heading"), format!("{TIMESTAMP}.md"));
    }

    #[test]
    fn retains_stable_identity_and_truncates_at_utf8_boundary() {
        let memo = MemoFileName::from_timestamp(TIMESTAMP, 12);
        let filename = memo.filename(&format!("# {}", "メ".repeat(200)));
        assert_eq!(filename, format!("{TIMESTAMP}-12_{}.md", "メ".repeat(40)));
        assert_eq!(MemoFileName::parse(&filename), Some(memo));
        assert!(MemoFileName::parse("other.md").is_none());
        assert!(MemoFileName::parse("２０２６-12-08_14-25-30.md").is_none());
    }
}
