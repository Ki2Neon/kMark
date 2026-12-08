use std::path::Path;

use crate::ports::{MarkdownDocumentRepository, MarkdownOpenRead};
use kmark_core::{MarkdownDocument, MarkdownDocumentError, LARGE_MARKDOWN_OPEN_WARNING_BYTES};

pub fn read_markdown_document<R>(
    repository: &R,
    path: &Path,
    mut confirm_large_file: impl FnMut(u64) -> bool,
) -> Result<Option<MarkdownDocument>, MarkdownDocumentError>
where
    R: MarkdownDocumentRepository,
{
    let mut byte_limit = u64::from(LARGE_MARKDOWN_OPEN_WARNING_BYTES) - 1;
    loop {
        match repository.read_for_open(path, byte_limit)? {
            MarkdownOpenRead::Loaded(document) => return Ok(Some(document)),
            MarkdownOpenRead::ConfirmationRequired { byte_len } => {
                if !confirm_large_file(byte_len) {
                    return Ok(None);
                }
                byte_limit = byte_len;
            }
        }
    }
}
