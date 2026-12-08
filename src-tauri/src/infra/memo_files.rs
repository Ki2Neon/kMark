use std::{
    env,
    fs::{self, File, OpenOptions},
    io::{self, Read, Write},
    path::{Path, PathBuf},
};

use fs2::FileExt;
use kmark_core::MemoFileName;
use tempfile::NamedTempFile;

pub fn default_memo_directory() -> io::Result<PathBuf> {
    memo_directory_for_executable(&env::current_exe()?)
}

fn memo_directory_for_executable(executable: &Path) -> io::Result<PathBuf> {
    executable
        .parent()
        .map(|path| path.join("memo"))
        .ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::NotFound,
                "the executable has no parent directory",
            )
        })
}

pub fn resolve_memo_directory(configured: Option<&str>) -> io::Result<PathBuf> {
    let Some(configured) = configured else {
        return default_memo_directory();
    };
    let directory = PathBuf::from(configured);
    if !directory.is_absolute() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "memo directory must be absolute",
        ));
    }
    Ok(directory)
}

/// Serializes creation and renaming by kMark processes sharing one memo directory.
pub fn lock_memo_directory(directory: &Path) -> io::Result<File> {
    let lock = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(directory.join(".kmark-memo.lock"))?;
    FileExt::lock_exclusive(&lock)?;
    Ok(lock)
}

pub fn create_memo(directory: &Path, timestamp: &str) -> io::Result<PathBuf> {
    fs::create_dir_all(directory)?;
    let _lock = lock_memo_directory(directory)?;
    let mut next_sequence = 1;
    for entry in fs::read_dir(directory)? {
        let name = entry?.file_name();
        if let Some(memo) = name.to_str().and_then(MemoFileName::parse) {
            if memo.timestamp() == timestamp {
                let after_memo = memo.sequence().checked_add(1).ok_or_else(|| {
                    io::Error::new(
                        io::ErrorKind::AlreadyExists,
                        "memo filename sequence exhausted",
                    )
                })?;
                next_sequence = next_sequence.max(after_memo);
            }
        }
    }

    loop {
        let path =
            directory.join(MemoFileName::from_timestamp(timestamp, next_sequence).filename(""));
        match File::create_new(&path) {
            Ok(_) => return Ok(path),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
                next_sequence = next_sequence.checked_add(1).ok_or(error)?;
            }
            Err(error) => return Err(error),
        }
    }
}

pub fn is_managed_memo(directory: &Path, path: &Path) -> io::Result<bool> {
    let Some(filename) = path.file_name().and_then(|name| name.to_str()) else {
        return Ok(false);
    };
    if MemoFileName::parse(filename).is_none() || !is_regular_file(path)? {
        return Ok(false);
    }

    let Some(parent) = path.parent() else {
        return Ok(false);
    };
    match directory.canonicalize() {
        Ok(directory) => Ok(parent.canonicalize()? == directory),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

pub fn memo_name_at_path(path: &Path) -> io::Result<MemoFileName> {
    let memo = path
        .file_name()
        .and_then(|name| name.to_str())
        .and_then(MemoFileName::parse);
    if let Some(memo) = memo {
        if is_regular_file(path)? {
            return Ok(memo);
        }
    }
    Err(io::Error::new(
        io::ErrorKind::InvalidInput,
        "file is not a managed memo",
    ))
}

fn is_regular_file(path: &Path) -> io::Result<bool> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(metadata.file_type().is_file()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

pub fn search_memos(directory: &Path, query: &str) -> io::Result<Vec<PathBuf>> {
    let entries = match fs::read_dir(directory) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };
    let query = lowercase(query.trim());
    let mut matches = Vec::new();
    for entry in entries {
        let entry = entry?;
        let filename = entry.file_name();
        let Some((name, memo)) = filename
            .to_str()
            .and_then(|name| Some((name, MemoFileName::parse(name)?)))
        else {
            continue;
        };
        if !entry.file_type()?.is_file() {
            continue;
        }
        let path = entry.path();
        if query.is_empty() || lowercase(name).contains(&query) || memo_contains(&path, &query) {
            matches.push((memo, path));
        }
    }

    matches.sort_unstable_by(|left, right| right.0.cmp(&left.0).then_with(|| left.1.cmp(&right.1)));
    Ok(matches.into_iter().map(|(_, path)| path).collect())
}

fn memo_contains(path: &Path, query: &str) -> bool {
    let Ok(mut file) = File::open(path) else {
        return false;
    };
    contains_in_utf8(&mut file, query).unwrap_or(false)
}

fn lowercase(value: &str) -> String {
    value.chars().flat_map(char::to_lowercase).collect()
}

/// Keep an incomplete UTF-8 character and the suffix that could start a match across chunks.
fn contains_in_utf8(reader: &mut impl Read, query: &str) -> io::Result<bool> {
    let mut bytes = [0; 16 * 1024];
    let mut incomplete_length = 0;
    let mut text = String::new();
    loop {
        let count = reader.read(&mut bytes[incomplete_length..])?;
        if count == 0 {
            return Ok(false);
        }
        let end = incomplete_length + count;
        let (chunk, valid_length, invalid_encoding) = match str::from_utf8(&bytes[..end]) {
            Ok(chunk) => (chunk, end, false),
            Err(error) => {
                let valid_length = error.valid_up_to();
                let prefix = str::from_utf8(&bytes[..valid_length]).expect("valid UTF-8 prefix");
                (prefix, valid_length, error.error_len().is_some())
            }
        };

        text.extend(chunk.chars().flat_map(char::to_lowercase));
        if text.contains(query) {
            return Ok(true);
        }
        if invalid_encoding {
            return Ok(false);
        }

        let retain_from =
            text.floor_char_boundary(text.len().saturating_sub(query.len().saturating_sub(1)));
        text.drain(..retain_from);
        incomplete_length = end - valid_length;
        bytes.copy_within(valid_length..end, 0);
    }
}

/// Publishes a flushed replacement while retaining the old memo if the new name is occupied.
pub fn save_memo_contents<E>(
    path: &Path,
    target: &Path,
    content: &str,
    check_source: impl Fn() -> Result<(), E>,
) -> Result<(), E>
where
    E: From<io::Error>,
{
    let directory = path.parent().ok_or_else(|| {
        io::Error::new(io::ErrorKind::InvalidInput, "memo has no parent directory")
    })?;
    let mut temporary = NamedTempFile::new_in(directory)?;
    temporary.write_all(content.as_bytes())?;
    temporary
        .as_file()
        .set_permissions(fs::metadata(path)?.permissions())?;
    temporary.as_file().sync_all()?;
    check_source()?;

    if path == target {
        temporary.persist(path).map_err(|error| error.error)?;
        return Ok(());
    }

    if target
        .canonicalize()
        .is_ok_and(|resolved| path.canonicalize().is_ok_and(|source| source == resolved))
    {
        // A case-only title edit can name the same file on a case-insensitive filesystem.
        fs::rename(path, target)?;
        if let Err(error) = temporary.persist(target) {
            let _ = fs::rename(target, path);
            return Err(error.error.into());
        }
        return Ok(());
    }

    temporary
        .persist_noclobber(target)
        .map_err(|error| error.error)?;
    let retire_old_path = check_source().and_then(|()| fs::remove_file(path).map_err(E::from));
    if retire_old_path.is_err() {
        // Keep both copies if an outside writer changed our replacement after publication.
        if fs::read_to_string(target).is_ok_and(|written| written == content) {
            let _ = fs::remove_file(target);
        }
    }
    retire_old_path
}

#[cfg(test)]
mod tests {
    use super::*;

    const TIMESTAMP: &str = "2026-12-08_14-25-30";

    #[test]
    fn finds_the_next_sequence_even_after_renaming_a_memo() {
        let directory = tempfile::tempdir().expect("memo directory");
        let path = create_memo(directory.path(), TIMESTAMP).expect("first memo");
        assert_eq!(
            path.file_name().unwrap(),
            format!("{TIMESTAMP}.md").as_str()
        );
        fs::rename(&path, path.with_file_name(format!("{TIMESTAMP}_Plan.md"))).unwrap();
        let path = create_memo(directory.path(), TIMESTAMP).expect("second memo");
        assert_eq!(
            path.file_name().unwrap(),
            format!("{TIMESTAMP}-2.md").as_str()
        );
    }

    #[test]
    fn searches_filename_and_content_without_matching_unmanaged_files() {
        let directory = tempfile::tempdir().expect("memo directory");
        let name = directory.path().join(format!("{TIMESTAMP}_TITLE.md"));
        let body = directory.path().join(format!("{TIMESTAMP}-2.md"));
        fs::write(&name, "different").unwrap();
        fs::write(&body, "\n日本語 Title\n").unwrap();
        fs::write(directory.path().join("unmanaged.md"), "Title").unwrap();
        assert_eq!(
            search_memos(directory.path(), "title").unwrap(),
            [body, name]
        );
    }

    #[test]
    fn finds_unicode_body_matches_across_read_chunks() {
        let contents = format!("{}日本AbC", "a".repeat(16 * 1024 - 1));
        assert!(contains_in_utf8(&mut contents.as_bytes(), "日本abc").unwrap());
        assert!(!contains_in_utf8(&mut contents.as_bytes(), "日本abd").unwrap());
    }

    #[test]
    fn save_preserves_old_file_when_the_target_is_occupied() {
        let directory = tempfile::tempdir().expect("memo directory");
        let source = directory.path().join("source.md");
        let target = directory.path().join("target.md");
        fs::write(&source, "original").unwrap();
        fs::write(&target, "other").unwrap();
        let result: io::Result<()> = save_memo_contents(&source, &target, "new", || Ok(()));
        assert_eq!(result.unwrap_err().kind(), io::ErrorKind::AlreadyExists);
        assert_eq!(fs::read_to_string(&source).unwrap(), "original");
        assert_eq!(fs::read_to_string(&target).unwrap(), "other");
    }

    #[test]
    fn uses_the_executable_parent_for_the_default() {
        let executable = Path::new("application").join("kmark");
        assert_eq!(
            memo_directory_for_executable(&executable).unwrap(),
            Path::new("application").join("memo")
        );
    }
}
