use std::path::Path;

use kmark_core::{EditorDocumentPersistenceSnapshot, MarkdownDocument, MarkdownDocumentError};

pub enum MarkdownOpenRead {
    Loaded(MarkdownDocument),
    ConfirmationRequired { byte_len: u64 },
}

pub trait MarkdownDocumentRepository: Send + Sync {
    /// Checks the current size before reading and enforces the limit if the file grows.
    fn read_for_open(
        &self,
        path: &Path,
        byte_limit: u64,
    ) -> Result<MarkdownOpenRead, MarkdownDocumentError>;
    fn write(&self, path: &Path, content: &str) -> Result<(), MarkdownDocumentError>;
    fn write_editor_snapshot(
        &self,
        path: &Path,
        snapshot: &EditorDocumentPersistenceSnapshot,
    ) -> Result<(), MarkdownDocumentError>;
}
