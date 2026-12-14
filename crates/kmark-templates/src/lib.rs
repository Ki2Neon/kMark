//! Offline template use cases shared by Tauri and WebAssembly. IO adapters
//! supply only the document-relative files requested by the Markdown parser.
mod archive;
mod assets;
#[cfg(test)]
mod tests;

pub use assets::rebase;
use kmark_contract::{
    TemplateActionPayload as Action, TemplateEntryPayload, TemplateResultPayload,
};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

pub type Result<T> = std::result::Result<T, String>;
pub type Assets = BTreeMap<String, Vec<u8>>;
pub const MAX_BYTES: usize = 256 * 1024 * 1024;
const MAX_FILES: usize = 4096;

pub fn checked_path(path: &str) -> Result<()> {
    for part in path.split('/') {
        let stem = part
            .split('.')
            .next()
            .unwrap_or_default()
            .trim_end()
            .to_ascii_uppercase();
        let reserved = matches!(
            stem.as_str(),
            "NUL" | "CON" | "PRN" | "AUX" | "CONIN$" | "CONOUT$"
        ) || ((stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.len() == 4
            && stem.as_bytes()[3].is_ascii_digit());
        if reserved
            || part.is_empty()
            || part.ends_with(['.', ' '])
            || part.len() > 255
            || path.len() > 2048
            || part.contains(['\\', ':', '*', '?', '"', '<', '>', '|'])
            || part.chars().any(char::is_control)
        {
            return Err(format!("Invalid template path: {path}"));
        }
    }
    Ok(())
}

fn digest(input: &[u8]) -> String {
    format!("{:x}", Sha256::digest(input))
}

#[derive(Clone)]
struct Entry {
    id: String,
    name: String,
    content: String,
    assets: Assets,
}
#[derive(Default)]
pub struct Library {
    entries: Vec<Entry>,
}
/// Returned bytes are delivered via a file dialog or a binary WASM buffer,
/// never serialized into JSON or transported in preview messages.
pub struct Outcome {
    pub result: TemplateResultPayload,
    pub library: Option<Vec<u8>>,
    pub export: Option<Vec<u8>>,
    pub assets: Assets,
}

impl Outcome {
    pub fn document_zip(&self, name: &str, folder: &str) -> Result<Vec<u8>> {
        checked_path(folder)?;
        checked_path(name)?;
        let entry = Entry {
            id: String::new(),
            name: name.to_owned(),
            content: self.result.content.clone().ok_or("Missing template")?,
            assets: self
                .assets
                .iter()
                .map(|(path, data)| (format!("{folder}/{path}"), data.clone()))
                .collect(),
        };
        archive::pack(std::iter::once(&entry), false)
    }
}

impl Library {
    pub fn load(data: &[u8]) -> Result<Self> {
        let mut lib = Self::default();
        if !data.is_empty() {
            lib.import(data, true)?;
        }
        Ok(lib)
    }

    fn name(&self, requested: &str, skip: Option<&str>) -> Result<String> {
        let base = requested.trim();
        checked_path(base)?;
        if base.contains('/') || base.len() > 235 {
            return Err("Invalid template name".into());
        }
        let mut name = base.to_owned();
        let mut index = 2;
        while self
            .entries
            .iter()
            .any(|e| Some(e.id.as_str()) != skip && e.name.to_lowercase() == name.to_lowercase())
        {
            let suffix = format!(" ({index})");
            // Keep the persisted name valid when the catalog is opened again.
            let mut end = base.len().min(235 - suffix.len());
            while !base.is_char_boundary(end) {
                end -= 1;
            }
            name = format!("{}{suffix}", &base[..end]);
            index += 1;
        }
        Ok(name)
    }

    fn add(
        &mut self,
        name: &str,
        content: String,
        assets: Assets,
        stored_id: Option<&str>,
    ) -> Result<String> {
        let name = self.name(name, None)?;
        let mut id = stored_id
            .map(str::to_owned)
            .unwrap_or_else(|| digest(name.as_bytes())[..24].to_owned());
        if id.len() != 24 || !id.bytes().all(|c| c.is_ascii_hexdigit()) {
            return Err("Invalid template ID".into());
        }
        while self.entries.iter().any(|e| e.id == id) {
            if stored_id.is_some() {
                return Err("Duplicate template ID".into());
            }
            id = digest(id.as_bytes())[..24].to_owned();
        }
        self.entries.push(Entry {
            id: id.clone(),
            name,
            content,
            assets,
        });
        Ok(id)
    }

    fn import(&mut self, bytes: &[u8], internal: bool) -> Result<Option<String>> {
        let files = archive::extract(bytes)?;
        let mut selected = None;
        let mut remaining = MAX_BYTES;
        let mut count = MAX_FILES;
        for (path, data) in &files {
            if !path.to_ascii_lowercase().ends_with(".md") {
                continue;
            }
            let (dir, file) = path.rsplit_once('/').unwrap_or(("", path));
            let content = std::str::from_utf8(data)
                .map_err(|_| format!("Invalid UTF-8: {path}"))?
                .trim_start_matches('\u{feff}')
                .to_owned();
            let assets = assets::collect(&content, &mut |key| {
                let entry = if dir.is_empty() {
                    key.to_owned()
                } else {
                    format!("{dir}/{key}")
                };
                let value = files
                    .get(&entry)
                    .ok_or_else(|| format!("Missing asset: {entry}"))?;
                remaining = remaining
                    .checked_sub(value.len())
                    .ok_or("ZIP size limit exceeded")?;
                count = count.checked_sub(1).ok_or("Too many assets")?;
                Ok(value.clone())
            })?;
            selected = Some(self.add(
                &file[..file.len() - 3],
                content,
                assets,
                internal.then_some(dir),
            )?);
        }
        if !internal && selected.is_none() {
            return Err("No Markdown files in ZIP".into());
        }
        Ok(selected)
    }

    fn index(&self, id: &str) -> Result<usize> {
        self.entries
            .iter()
            .position(|v| v.id == id)
            .ok_or_else(|| "Template not found".into())
    }
}

/// One call consumes one immutable storage snapshot. A failed action cannot
/// change persistent data. IO adapters atomically publish the replacement.
pub fn execute(
    bytes: &[u8],
    version: &str,
    action: Action,
    import: &[u8],
    mut read: impl FnMut(&str) -> Result<Vec<u8>>,
) -> Result<Outcome> {
    let mut revision = digest(bytes);
    if !matches!(action, Action::List) && revision != version {
        return Err("Template library changed. Reopen it and retry.".into());
    }
    let mut lib = Library::load(bytes)?;
    let mut selected = None;
    let mut export = None;
    let mut content = None;
    let mut assets = Assets::new();
    let mutate = !matches!(
        action,
        Action::List | Action::Export { .. } | Action::Apply { .. }
    );
    match action {
        Action::List => {}
        Action::Add { name, content } => {
            let files = assets::collect(&content, &mut read)?;
            selected = Some(lib.add(&name, content, files, None)?)
        }
        Action::Import => selected = lib.import(import, false)?,
        Action::Overwrite { id, content } => {
            let index = lib.index(&id)?;
            lib.entries[index].assets = assets::collect(&content, &mut read)?;
            lib.entries[index].content = content;
            selected = Some(id);
        }
        Action::Rename { id, name } => {
            let index = lib.index(&id)?;
            lib.entries[index].name = lib.name(&name, Some(&id))?;
            selected = Some(id);
        }
        Action::Duplicate { id, name } => {
            let entry = lib.entries[lib.index(&id)?].clone();
            selected = Some(lib.add(&name, entry.content, entry.assets, None)?);
        }
        Action::Delete { id } => {
            lib.entries.remove(lib.index(&id)?);
        }
        Action::Export { ids } => {
            for id in &ids {
                lib.index(id)?;
            }
            if lib.entries.is_empty() {
                return Err("No templates".into());
            }
            export = Some(archive::pack(
                lib.entries
                    .iter()
                    .filter(|e| ids.is_empty() || ids.contains(&e.id)),
                false,
            )?);
        }
        Action::Apply { id, .. } => {
            let index = lib.index(&id)?;
            let entry = &mut lib.entries[index];
            content = Some(entry.content.clone());
            assets = std::mem::take(&mut entry.assets);
            selected = Some(id)
        }
    }
    lib.entries.sort_by_cached_key(|e| e.name.to_lowercase());
    let library = if mutate {
        let next = archive::pack(lib.entries.iter(), true)?;
        revision = digest(&next);
        Some(next)
    } else {
        None
    };
    let entries = lib
        .entries
        .into_iter()
        .map(|e| TemplateEntryPayload {
            assets: if selected.as_ref() == Some(&e.id) && content.is_some() {
                assets.keys().cloned().collect()
            } else {
                e.assets.into_keys().collect()
            },
            id: e.id,
            name: e.name,
            content: e.content,
        })
        .collect();
    Ok(Outcome {
        result: TemplateResultPayload {
            entries,
            version: revision,
            selected,
            content,
            file_path: None,
        },
        library,
        export,
        assets,
    })
}
