//! Reusable editor actions only. Text, selections, patches, pending styles
//! and generated placeholders do not belong in the persistent history.
use crate::{
    dummy::{Dummy, Language},
    is_valid_kmark_value,
    kmark_param_schema::{canonical_name, canonical_value, param_spec},
    BlockInsert,
};
use std::collections::BTreeMap;

pub const HISTORY_LIMIT: usize = 20;
type Values = BTreeMap<String, String>;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Operation {
    Format { scope: String, values: Values },
    Column { alignment: String },
    Insert { block: BlockInsert, values: Values },
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Entry {
    pub item: Operation,
    /// Markdown file that relative media paths refer to. Never needed by text styles.
    pub origin: Option<String>,
}

pub fn is_remote(path: &str) -> bool {
    let path = path.trim();
    path.starts_with("//")
        || path
            .get(..8)
            .is_some_and(|s| s.eq_ignore_ascii_case("https://"))
        || path
            .get(..7)
            .is_some_and(|s| s.eq_ignore_ascii_case("http://"))
}

fn clean_reference(path: &str) -> bool {
    let trimmed = path.trim();
    !trimmed.is_empty()
        && !trimmed.contains(['<', '>'])
        && !trimmed.chars().any(char::is_control)
        && !["data:", "blob:", "javascript:"].iter().any(|prefix| {
            trimmed
                .get(..prefix.len())
                .is_some_and(|p| p.eq_ignore_ascii_case(prefix))
        })
}

fn normalize_values(values: Values) -> Option<Values> {
    values
        .into_iter()
        .map(|(key, value)| {
            let key = canonical_name(&key);
            let spec = param_spec(key)?;
            let value = canonical_value(key, &value);
            if key == "define"
                || !(is_valid_kmark_value(key, value)
                    || (spec.rule == "optionalText" && matches!(value, "" | "\"\"")))
            {
                return None;
            }
            if key == "video_poster" && !clean_reference(value) {
                return None;
            }
            Some((key.to_owned(), value.to_owned()))
        })
        .collect()
}

impl Entry {
    pub fn normalized(self) -> Option<Self> {
        let mut keep_origin = false;
        let item = match self.item {
            Operation::Format { scope, values } => {
                if !matches!(
                    scope.as_str(),
                    "auto"
                        | "inline"
                        | "block"
                        | "scope"
                        | "page"
                        | "document"
                        | "section"
                        | "selection"
                ) || values.is_empty()
                {
                    return None;
                }
                Operation::Format {
                    scope,
                    values: normalize_values(values)?,
                }
            }
            Operation::Column { alignment } => {
                if !matches!(alignment.as_str(), "left" | "right" | "center") {
                    return None;
                }
                Operation::Column { alignment }
            }
            Operation::Insert { mut block, values } => {
                match &mut block {
                    BlockInsert::Table {
                        rows,
                        columns,
                        label,
                    }
                    | BlockInsert::Layout {
                        rows,
                        columns,
                        label,
                        ..
                    } => {
                        if !(1..=20).contains(rows) || !(1..=20).contains(columns) {
                            return None;
                        }
                        // The placeholder is localized again at replay time.
                        *label = String::new();
                    }
                    BlockInsert::Media { media, path, alt } => {
                        if !matches!(media.as_str(), "image" | "video" | "model")
                            || !clean_reference(path)
                            || alt.contains(['\n', '\r'])
                        {
                            return None;
                        }
                        *path = path.trim().replace('\\', "/");
                        keep_origin = !is_remote(path);
                    }
                    BlockInsert::Sample {
                        key,
                        value,
                        language,
                    } => {
                        Dummy::from_field(key, value)?;
                        if language.as_deref().is_some_and(|code| {
                            key != "dummy_text" || Language::parse(code).is_none()
                        }) {
                            return None;
                        }
                    }
                }
                Operation::Insert {
                    block,
                    values: normalize_values(values)?,
                }
            }
        };
        if let Operation::Format { values, .. } | Operation::Insert { values, .. } = &item {
            keep_origin |= values.get("video_poster").is_some_and(|s| !is_remote(s));
        }
        Some(Self {
            item,
            origin: self
                .origin
                .filter(|s| keep_origin && !s.is_empty() && !s.chars().any(char::is_control)),
        })
    }
}

#[derive(Default, Debug)]
pub struct History(Vec<Entry>);

impl History {
    pub fn restore(entries: impl IntoIterator<Item = Entry>) -> Self {
        let mut items = Vec::new();
        for entry in entries.into_iter().filter_map(Entry::normalized) {
            if !items.contains(&entry) {
                items.push(entry);
            }
            if items.len() == HISTORY_LIMIT {
                break;
            }
        }
        Self(items)
    }

    pub fn record(&mut self, entry: Entry) {
        if let Some(entry) = entry.normalized() {
            self.0.retain(|old| old != &entry);
            self.0.insert(0, entry);
            self.0.truncate(HISTORY_LIMIT);
        }
    }

    pub fn remove(&mut self, entry: Entry) {
        if let Some(entry) = entry.normalized() {
            self.0.retain(|old| old != &entry);
        }
    }

    pub fn into_entries(self) -> Vec<Entry> {
        self.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn size(n: usize) -> Entry {
        Entry {
            item: Operation::Format {
                scope: "inline".into(),
                values: Values::from([("font_size".into(), format!("{n}pt"))]),
            },
            origin: Some("private.md".into()),
        }
    }
    #[test]
    fn keeps_twenty_recent_entries_and_moves_reused_values_to_the_front() {
        let mut list = History::default();
        for n in 10..35 {
            list.record(size(n))
        }
        list.record(size(20));
        let entries = list.into_entries();
        assert_eq!(entries.len(), 20);
        assert_eq!(entries[0], size(20).normalized().unwrap());
        assert!(entries.iter().all(|e| e.origin.is_none()));
        let mut list = History::restore(entries);
        list.remove(size(20));
        let entries = list.into_entries();
        assert_eq!(entries.len(), 19);
        assert_eq!(entries[0], size(34).normalized().unwrap());
    }
    #[test]
    fn restores_content_alignment_but_rejects_retired_keys() {
        let entry = Entry {
            item: Operation::Format {
                scope: "block".into(),
                values: Values::from([
                    ("align".into(), "right".into()),
                    ("valign".into(), "stretch".into()),
                    ("layout_align".into(), "center".into()),
                    ("layout_valign".into(), "bottom".into()),
                    ("margin".into(), "auto".into()),
                ]),
            },
            origin: None,
        };
        let mut list = History::default();
        list.record(entry.clone());
        for key in [
            "object_position",
            "pos",
            "block_align",
            "block_valign",
            "layout_ratio",
            "table_ratio",
            "define",
        ] {
            list.record(Entry {
                item: Operation::Format {
                    scope: "scope".into(),
                    values: Values::from([(key.into(), "center".into())]),
                },
                origin: None,
            });
        }
        assert_eq!(
            History::restore(list.into_entries()).into_entries(),
            [entry]
        );
    }

    #[test]
    fn only_local_media_preserves_the_document_reference() {
        let media = |path: &str| {
            Entry {
                item: Operation::Insert {
                    block: BlockInsert::Media {
                        media: "video".into(),
                        path: path.into(),
                        alt: "Clip".into(),
                    },
                    values: Values::new(),
                },
                origin: Some("notes/file.md".into()),
            }
            .normalized()
        };
        assert_eq!(
            media("clip.mp4").unwrap().origin.as_deref(),
            Some("notes/file.md")
        );
        assert!(media("https://example.org/clip.mp4")
            .unwrap()
            .origin
            .is_none());
        assert!(media("data:video/mp4;base64,1234").is_none());
        assert!(media("blob:abc").is_none());
    }
}
