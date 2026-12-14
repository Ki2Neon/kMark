//! Private storage uses stable IDs as folder names. Exchange archives contain
//! only ordinary named Markdown documents and their referenced sidecars.
use crate::{checked_path, Assets, Entry, Result, MAX_BYTES, MAX_FILES};
use std::io::{Cursor, Read, Write};
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

pub(crate) fn extract(bytes: &[u8]) -> Result<Assets> {
    if bytes.len() > MAX_BYTES {
        return Err("ZIP size limit exceeded".into());
    }
    let mut zip = ZipArchive::new(Cursor::new(bytes)).map_err(|e| e.to_string())?;
    if zip.len() > MAX_FILES {
        return Err("Too many ZIP entries".into());
    }
    let mut files = Assets::new();
    let mut names = std::collections::HashSet::new();
    let mut remaining = MAX_BYTES;
    for i in 0..zip.len() {
        let file = zip.by_index(i).map_err(|e| e.to_string())?;
        let path = file.name().map_err(|e| e.to_string())?.into_owned();
        let name = path.strip_suffix('/').unwrap_or(&path);
        checked_path(name)?;
        if file.encrypted()
            || file.is_symlink()
            || !matches!(
                file.unix_mode().unwrap_or(0) & 0o170000,
                0 | 0o040000 | 0o100000
            )
            || !names.insert(name.to_lowercase())
        {
            return Err(format!("Unsupported or duplicate ZIP entry: {path}"));
        }
        if file.is_dir() {
            continue;
        }
        if file.size() > remaining as u64 {
            return Err("ZIP expansion limit exceeded".into());
        }
        let expected = file.size();
        let mut data = Vec::new();
        file.take(expected + 1)
            .read_to_end(&mut data)
            .map_err(|e| e.to_string())?;
        if data.len() as u64 != expected {
            return Err(format!("Invalid size: {path}"));
        }
        remaining -= data.len();
        files.insert(path, data);
    }
    Ok(files)
}

pub(crate) fn pack<'a>(
    entries: impl Iterator<Item = &'a Entry>,
    internal: bool,
) -> Result<Vec<u8>> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let mut count = 0;
    let mut total = 0usize;
    let mut names = std::collections::HashSet::new();
    for e in entries {
        let base = if internal { &e.id } else { &e.name };
        let md = format!("{}.md", e.name);
        for (name, data) in std::iter::once((&md, e.content.as_bytes()))
            .chain(e.assets.iter().map(|(n, b)| (n, b.as_slice())))
        {
            count += 1;
            total = total.saturating_add(data.len());
            let path = format!("{base}/{name}");
            checked_path(&path)?;
            if count > MAX_FILES || total > MAX_BYTES || !names.insert(path.to_lowercase()) {
                return Err("Invalid or oversized template library".into());
            }
            let method = if name == &md {
                zip::CompressionMethod::Deflated
            } else {
                zip::CompressionMethod::Stored
            };
            zip.start_file(
                path,
                SimpleFileOptions::default().compression_method(method),
            )
            .map_err(|e| e.to_string())?;
            zip.write_all(data).map_err(|e| e.to_string())?;
        }
    }
    let bytes = zip.finish().map_err(|e| e.to_string())?.into_inner();
    if bytes.len() > MAX_BYTES {
        return Err("ZIP size limit exceeded".into());
    }
    Ok(bytes)
}
