use std::{
    fs::{self, File},
    io::{self, BufWriter, Read, Write},
    path::Path,
};

use crate::ports::{MarkdownDocumentRepository, MarkdownOpenRead};
use kmark_core::{
    is_supported_markdown_path, EditorDocumentPersistenceSnapshot, MarkdownDocument,
    MarkdownDocumentError,
};

#[derive(Clone, Copy, Default)]
pub struct FileSystemMarkdownDocumentRepository;

impl MarkdownDocumentRepository for FileSystemMarkdownDocumentRepository {
    fn read_for_open(
        &self,
        path: &Path,
        byte_limit: u64,
    ) -> Result<MarkdownOpenRead, MarkdownDocumentError> {
        validate_markdown_path(path)?;

        if !path.is_file() {
            return Err(MarkdownDocumentError::NotFound(display_path(path)));
        }

        let read_failed = |source| MarkdownDocumentError::ReadFailed {
            path: display_path(path),
            source,
        };
        let file = File::open(path).map_err(read_failed)?;
        let metadata = file.metadata().map_err(read_failed)?;
        let byte_len = metadata.len();
        if byte_len > byte_limit {
            return Ok(MarkdownOpenRead::ConfirmationRequired { byte_len });
        }

        // Read at most one byte past the allowed size if the file grows during the read.
        let mut bytes = Vec::new();
        let mut reader = file.take(byte_limit.saturating_add(1));
        reader.read_to_end(&mut bytes).map_err(read_failed)?;
        if bytes.len() as u64 > byte_limit {
            let byte_len = reader
                .get_ref()
                .metadata()
                .map_err(read_failed)?
                .len()
                .max(bytes.len() as u64);
            return Ok(MarkdownOpenRead::ConfirmationRequired { byte_len });
        }

        let content = String::from_utf8(bytes)
            .map_err(|error| read_failed(io::Error::new(io::ErrorKind::InvalidData, error)))?;
        Ok(MarkdownOpenRead::Loaded(MarkdownDocument::new(
            path.to_path_buf(),
            content,
        )))
    }

    fn write(&self, path: &Path, content: &str) -> Result<(), MarkdownDocumentError> {
        validate_markdown_path(path)?;

        fs::write(path, content).map_err(|source| MarkdownDocumentError::WriteFailed {
            path: display_path(path),
            source,
        })
    }

    fn write_editor_snapshot(
        &self,
        path: &Path,
        snapshot: &EditorDocumentPersistenceSnapshot,
    ) -> Result<(), MarkdownDocumentError> {
        validate_markdown_path(path)?;
        let display_path = display_path(path);
        let file = File::create(path).map_err(|source| MarkdownDocumentError::WriteFailed {
            path: display_path.clone(),
            source,
        })?;
        let mut writer = BufWriter::new(file);
        snapshot
            .write_to(&mut writer)
            .and_then(|()| writer.flush())
            .map_err(|source| MarkdownDocumentError::WriteFailed {
                path: display_path,
                source,
            })
    }
}

fn validate_markdown_path(path: &Path) -> Result<(), MarkdownDocumentError> {
    if is_supported_markdown_path(path) {
        return Ok(());
    }

    Err(MarkdownDocumentError::UnsupportedPath(display_path(path)))
}

fn display_path(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use std::{
        fs,
        path::PathBuf,
        sync::atomic::{AtomicU64, Ordering},
    };

    use kmark_core::{EditorDocument, LARGE_MARKDOWN_OPEN_WARNING_BYTES};

    use super::{FileSystemMarkdownDocumentRepository, MarkdownDocumentRepository};
    use crate::usecase::read_markdown_document;

    static NEXT_TEST_FILE_ID: AtomicU64 = AtomicU64::new(1);

    struct TestMarkdownFile(PathBuf);

    impl TestMarkdownFile {
        fn new() -> Self {
            let file_id = NEXT_TEST_FILE_ID.fetch_add(1, Ordering::Relaxed);
            Self(std::env::temp_dir().join(format!(
                "kmark-markdown-file-{}-{file_id}.md",
                std::process::id()
            )))
        }
    }

    impl Drop for TestMarkdownFile {
        fn drop(&mut self) {
            let _ = fs::remove_file(&self.0);
        }
    }

    #[test]
    fn writes_crlf_editor_snapshot_directly_to_file() {
        let fixture = TestMarkdownFile::new();
        let path = &fixture.0;
        let document = EditorDocument::from_external_text("日本語\r\nsecond\r\n", 3, true);
        let repository = FileSystemMarkdownDocumentRepository;

        repository
            .write_editor_snapshot(path, &document.persistence_snapshot())
            .expect("write editor snapshot");
        let bytes = fs::read(path).expect("read saved snapshot");

        assert_eq!(bytes, "日本語\r\nsecond\r\n".as_bytes());
    }

    #[test]
    fn large_markdown_confirmation_checks_bytes_before_decoding() {
        let fixture = TestMarkdownFile::new();
        let path = &fixture.0;
        let warning_bytes = LARGE_MARKDOWN_OPEN_WARNING_BYTES as usize;
        let repository = FileSystemMarkdownDocumentRepository;
        // The two-byte character makes the contents shorter in characters than in bytes.
        let small = "a".repeat(warning_bytes - 3) + "é";
        fs::write(path, &small).expect("write below threshold");
        let loaded =
            read_markdown_document(&repository, path, |_| panic!("unexpected confirmation"))
                .expect("read below threshold")
                .expect("document opened");
        assert_eq!(loaded.content(), small);

        fs::write(path, vec![0xff; warning_bytes]).expect("write invalid UTF-8 at threshold");
        let mut announced = Vec::new();
        let canceled = read_markdown_document(&repository, path, |byte_len| {
            announced.push(byte_len);
            false
        })
        .expect("cancel before decoding");
        assert!(canceled.is_none());
        assert_eq!(announced, [warning_bytes as u64]);
    }

    #[test]
    fn large_markdown_confirmation_rechecks_growth_after_approval() {
        let fixture = TestMarkdownFile::new();
        let path = &fixture.0;
        let warning_bytes = LARGE_MARKDOWN_OPEN_WARNING_BYTES as usize;
        let repository = FileSystemMarkdownDocumentRepository;
        fs::write(path, vec![b'a'; warning_bytes]).expect("write at threshold");
        let expanded = "b".repeat(warning_bytes + 1);
        let mut announced = Vec::new();

        let opened = read_markdown_document(&repository, path, |byte_len| {
            announced.push(byte_len);
            if announced.len() == 1 {
                fs::write(path, &expanded).expect("grow before continuing");
            }
            true
        })
        .expect("read approved content")
        .expect("document opened");

        assert_eq!(announced, [warning_bytes as u64, warning_bytes as u64 + 1]);
        assert_eq!(opened.content(), expanded);
    }
}
