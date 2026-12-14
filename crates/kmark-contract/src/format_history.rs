//! Shared wire representation for desktop persistence and WASM replay.
use kmark_core::{
    format_history::{Entry, History, Operation},
    BlockInsert,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum HistoryBlockPayload {
    Table {
        rows: usize,
        columns: usize,
        label: String,
    },
    Layout {
        rows: usize,
        columns: usize,
        label: String,
        vertical: bool,
    },
    Media {
        #[cfg_attr(feature = "bindings", ts(type = "\"image\" | \"video\" | \"model\""))]
        media: String,
        path: String,
        alt: String,
    },
    Sample {
        #[cfg_attr(
            feature = "bindings",
            ts(type = "\"dummy_text\" | \"dummy_image\" | \"dummy_movie\" | \"dummy_3d\"")
        )]
        key: String,
        value: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "bindings", ts(optional))]
        language: Option<String>,
    },
}

impl From<HistoryBlockPayload> for BlockInsert {
    fn from(block: HistoryBlockPayload) -> Self {
        match block {
            HistoryBlockPayload::Table {
                rows,
                columns,
                label,
            } => Self::Table {
                rows,
                columns,
                label,
            },
            HistoryBlockPayload::Layout {
                rows,
                columns,
                label,
                vertical,
            } => Self::Layout {
                rows,
                columns,
                label,
                vertical,
            },
            HistoryBlockPayload::Media { media, path, alt } => Self::Media { media, path, alt },
            HistoryBlockPayload::Sample {
                key,
                value,
                language,
            } => Self::Sample {
                key,
                value,
                language,
            },
        }
    }
}

impl From<BlockInsert> for HistoryBlockPayload {
    fn from(block: BlockInsert) -> Self {
        match block {
            BlockInsert::Table {
                rows,
                columns,
                label,
            } => Self::Table {
                rows,
                columns,
                label,
            },
            BlockInsert::Layout {
                rows,
                columns,
                label,
                vertical,
            } => Self::Layout {
                rows,
                columns,
                label,
                vertical,
            },
            BlockInsert::Media { media, path, alt } => Self::Media { media, path, alt },
            BlockInsert::Sample {
                key,
                value,
                language,
            } => Self::Sample {
                key,
                value,
                language,
            },
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum FormatHistoryItemPayload {
    Format {
        #[cfg_attr(
            feature = "bindings",
            ts(
                type = "\"auto\" | \"inline\" | \"block\" | \"scope\" | \"page\" | \"document\" | \"section\" | \"selection\""
            )
        )]
        scope: String,
        #[cfg_attr(feature = "bindings", ts(type = "Record<string, string>"))]
        values: BTreeMap<String, String>,
    },
    Column {
        #[cfg_attr(feature = "bindings", ts(type = "\"left\" | \"center\" | \"right\""))]
        alignment: String,
    },
    Insert {
        block: HistoryBlockPayload,
        #[cfg_attr(feature = "bindings", ts(type = "Record<string, string>"))]
        values: BTreeMap<String, String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct FormatHistoryEntryPayload {
    pub item: FormatHistoryItemPayload,
    pub origin: Option<String>,
}

impl From<FormatHistoryEntryPayload> for Entry {
    fn from(entry: FormatHistoryEntryPayload) -> Self {
        let item = match entry.item {
            FormatHistoryItemPayload::Format { scope, values } => {
                Operation::Format { scope, values }
            }
            FormatHistoryItemPayload::Column { alignment } => Operation::Column { alignment },
            FormatHistoryItemPayload::Insert { block, values } => Operation::Insert {
                block: block.into(),
                values,
            },
        };
        Self {
            item,
            origin: entry.origin,
        }
    }
}
impl From<Entry> for FormatHistoryEntryPayload {
    fn from(entry: Entry) -> Self {
        let item = match entry.item {
            Operation::Format { scope, values } => {
                FormatHistoryItemPayload::Format { scope, values }
            }
            Operation::Column { alignment } => FormatHistoryItemPayload::Column { alignment },
            Operation::Insert { block, values } => FormatHistoryItemPayload::Insert {
                block: block.into(),
                values,
            },
        };
        Self {
            item,
            origin: entry.origin,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum FormatHistoryActionPayload {
    Load,
    Record { entry: FormatHistoryEntryPayload },
    Remove { entry: FormatHistoryEntryPayload },
    Clear,
}

pub fn reduce_format_history(
    entries: Vec<FormatHistoryEntryPayload>,
    action: FormatHistoryActionPayload,
) -> Vec<FormatHistoryEntryPayload> {
    let mut history = History::restore(entries.into_iter().map(Entry::from));
    match action {
        FormatHistoryActionPayload::Load => {}
        FormatHistoryActionPayload::Record { entry } => history.record(entry.into()),
        FormatHistoryActionPayload::Remove { entry } => history.remove(entry.into()),
        FormatHistoryActionPayload::Clear => return Vec::new(),
    }
    history.into_entries().into_iter().map(Into::into).collect()
}
