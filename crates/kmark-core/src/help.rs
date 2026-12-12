//! Local help index. Stable result order follows the handbook within a rank.
#[derive(Default)]
pub struct HelpIndex(Vec<[String; 3]>);

fn normalize(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '！'..='～' => char::from_u32(c as u32 - 0xfee0).unwrap_or(c),
            'ァ'..='ヶ' => char::from_u32(c as u32 - 0x60).unwrap_or(c),
            _ => c,
        })
        .flat_map(char::to_lowercase)
        .collect()
}

impl HelpIndex {
    pub fn new(rows: Vec<[String; 3]>) -> Self {
        Self(
            rows.into_iter()
                .map(|fields| fields.map(|s| normalize(&s)))
                .collect(),
        )
    }

    pub fn find(&self, query: &str) -> Vec<u32> {
        let query = normalize(query);
        let words: Vec<_> = query.split_whitespace().collect();
        let mut hits: Vec<_> = self
            .0
            .iter()
            .enumerate()
            .filter_map(|(i, [title, keys, body])| {
                let mut rank = 0;
                for word in &words {
                    rank += if title == word || keys.split_whitespace().any(|k| k == *word) {
                        0
                    } else if title.contains(word) {
                        1
                    } else if keys.contains(word) {
                        2
                    } else if body.contains(word) {
                        3
                    } else {
                        return None;
                    };
                }
                Some((rank, i as u32))
            })
            .collect();
        hits.sort_unstable();
        hits.into_iter().map(|(_, i)| i).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranks_exact_and_partial_and_supports_bilingual_and_queries() {
        let index = HelpIndex::new(vec![
            ["Paper".into(), "用紙".into(), "font_size ヘッダー".into()],
            [
                "文字サイズ".into(),
                "font_size Font size".into(),
                "用紙".into(),
            ],
            [
                "文字サイズの使い方".into(),
                "recipes".into(),
                "ヘッダー".into(),
            ],
        ]);
        assert_eq!(index.find("ＦＯＮＴ＿ＳＩＺＥ"), [1, 0]);
        assert_eq!(index.find("文字サイズ"), [1, 2]);
        assert_eq!(index.find("用紙　へっだー"), [0]);
        // Each row has one exact keyword and one body match. Keep book order.
        assert_eq!(index.find("用紙 font_size"), [0, 1]);
        assert!(index.find("用紙 figure").is_empty());
    }
}
