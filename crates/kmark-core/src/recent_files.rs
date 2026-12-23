use crate::ensure_markdown_file_name;
use std::collections::HashSet;

pub const DEFAULT_RECENT_FILES: usize = 100;
pub const MIN_RECENT_FILES: usize = 1;
pub const MAX_RECENT_FILES: usize = 1000;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RecentFile {
    file_name: String,
    file_path: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RecentFiles {
    files: Vec<RecentFile>,
    limit: usize,
}

impl Default for RecentFiles {
    fn default() -> Self {
        Self::new([])
    }
}

impl RecentFile {
    pub fn new(file_name: impl Into<String>, file_path: impl Into<String>) -> Option<Self> {
        let file_path = normalize_file_path(&file_path.into())?;
        let file_name = resolve_recent_file_name(&file_name.into(), &file_path);

        Some(Self {
            file_name,
            file_path,
        })
    }

    pub fn file_name(&self) -> &str {
        &self.file_name
    }

    pub fn file_path(&self) -> &str {
        &self.file_path
    }
}

impl RecentFiles {
    pub fn new(files: impl IntoIterator<Item = RecentFile>) -> Self {
        Self::with_limit(files, DEFAULT_RECENT_FILES)
    }

    /// Restore newest first. Deduplicate before applying the saved limit.
    pub fn with_limit(files: impl IntoIterator<Item = RecentFile>, limit: usize) -> Self {
        let limit = limit.clamp(MIN_RECENT_FILES, MAX_RECENT_FILES);
        let mut seen = HashSet::new();
        let files = files
            .into_iter()
            .filter(|file| seen.insert(file.file_path.clone()))
            .take(limit)
            .collect();
        Self { files, limit }
    }

    pub fn limit(&self) -> usize {
        self.limit
    }

    pub fn set_limit(&mut self, limit: usize) {
        self.limit = limit.clamp(MIN_RECENT_FILES, MAX_RECENT_FILES);
        self.files.truncate(self.limit);
    }

    pub fn record(mut self, file: RecentFile) -> Self {
        self.files
            .retain(|current| current.file_path != file.file_path);
        self.files.insert(0, file);
        self.files.truncate(self.limit);
        self
    }

    pub fn files(&self) -> &[RecentFile] {
        &self.files
    }

    /// Retain history order and match both the displayed name and location.
    pub fn search(&self, query: &str) -> impl Iterator<Item = &RecentFile> {
        let query = query.trim().to_lowercase();
        self.files.iter().filter(move |file| {
            query.is_empty()
                || file.file_name().to_lowercase().contains(&query)
                || file.file_path().to_lowercase().contains(&query)
        })
    }

    pub fn replace_path(&self, previous_path: &str, replacement: RecentFile) -> Option<Self> {
        if !self
            .files
            .iter()
            .any(|file| file.file_path == previous_path)
        {
            return None;
        }

        let files = self
            .files
            .iter()
            .filter_map(|file| {
                if file.file_path == previous_path {
                    Some(replacement.clone())
                } else if file.file_path == replacement.file_path {
                    None
                } else {
                    Some(file.clone())
                }
            })
            .collect();
        Some(Self {
            files,
            limit: self.limit,
        })
    }
}

fn normalize_file_path(value: &str) -> Option<String> {
    let normalized = value
        .chars()
        .map(|character| match character {
            '\u{0000}'..='\u{001f}' => ' ',
            _ => character,
        })
        .collect::<String>();
    let normalized = normalized.trim();

    if normalized.is_empty() {
        None
    } else {
        Some(normalized.to_owned())
    }
}

fn resolve_recent_file_name(file_name: &str, file_path: &str) -> String {
    let normalized_file_name = ensure_markdown_file_name(file_name);

    if normalized_file_name != crate::DEFAULT_FILE_NAME {
        return normalized_file_name;
    }

    file_path
        .rsplit(['/', '\\'])
        .find(|segment| !segment.trim().is_empty())
        .map(ensure_markdown_file_name)
        .unwrap_or(normalized_file_name)
}

#[cfg(test)]
mod tests {
    use super::{RecentFile, RecentFiles, MAX_RECENT_FILES};

    #[test]
    fn rejects_empty_file_path() {
        assert_eq!(RecentFile::new("note.md", "  "), None);
    }

    #[test]
    fn derives_file_name_from_path_when_name_is_empty() {
        let file = RecentFile::new("", r"C:\docs\report.md").expect("recent file");

        assert_eq!(file.file_name(), "report.md");
        assert_eq!(file.file_path(), r"C:\docs\report.md");
    }

    #[test]
    fn records_most_recent_first_and_deduplicates_path() {
        let first = RecentFile::new("first.md", r"C:\docs\first.md").expect("first");
        let second = RecentFile::new("second.md", r"C:\docs\second.md").expect("second");
        let renamed_first =
            RecentFile::new("first-renamed.md", r"C:\docs\first.md").expect("renamed first");
        let recent_files = RecentFiles::default()
            .record(first)
            .record(second.clone())
            .record(renamed_first.clone());

        assert_eq!(recent_files.files(), &[renamed_first, second]);
    }

    #[test]
    fn searches_names_and_locations_without_changing_history() {
        let files = RecentFiles::new([
            RecentFile::new("Memo", r"C:\Work\a.md").unwrap(),
            RecentFile::new("Notes", r"C:\Work\b.md").unwrap(),
        ]);
        assert_eq!(files.search("  MeMO ").next(), files.files().first());
        assert!(files.search("work").eq(files.files().iter()));
        assert_eq!(files.search("absent").count(), 0);
        assert_eq!(files.search("").count(), 2);
    }

    #[test]
    fn keeps_the_latest_hundred_distinct_paths_by_default() {
        let history = (0..101).fold(RecentFiles::default(), |history, index| {
            history.record(RecentFile::new("", format!("C:\\docs\\{index}.md")).unwrap())
        });
        assert_eq!(history.files().len(), 100);
        assert_eq!(history.files()[0].file_name(), "100.md");
        assert_eq!(history.files()[99].file_name(), "1.md");
        assert_eq!(RecentFiles::new(history.files().iter().cloned()), history);
    }

    #[test]
    fn custom_limit_survives_record_and_rename_and_trims_oldest_first() {
        let file = |i| RecentFile::new("", format!("/docs/{i}.md")).unwrap();
        let mut history = RecentFiles::with_limit((0..150).map(file), 120);
        assert_eq!(history.files().len(), 120);
        history = history
            .record(file(5))
            .replace_path("/docs/0.md", file(200))
            .unwrap();
        assert_eq!(history.limit(), 120);
        history.set_limit(2);
        assert_eq!(history.files(), &[file(5), file(200)]);
        history.set_limit(usize::MAX);
        assert_eq!(history.limit(), MAX_RECENT_FILES);
        assert_eq!(history.files().len(), 2);
        history.set_limit(0);
        assert_eq!(history.record(file(6)).files(), &[file(6)]);
    }

    #[test]
    fn reassociates_a_renamed_file_without_promoting_it_or_adding_an_unopened_file() {
        let first = RecentFile::new("first.md", r"C:\docs\first.md").unwrap();
        let previous = RecentFile::new("old.md", r"C:\docs\old.md").unwrap();
        let renamed = RecentFile::new("new.md", r"C:\docs\new.md").unwrap();
        let files = RecentFiles::new([renamed.clone(), first.clone(), previous.clone()]);

        let moved = files
            .replace_path(previous.file_path(), renamed.clone())
            .unwrap();
        assert_eq!(moved.files(), &[first, renamed.clone()]);
        assert!(files
            .replace_path(r"C:\docs\unopened.md", renamed)
            .is_none());
    }
}
