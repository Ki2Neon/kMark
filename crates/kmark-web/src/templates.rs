//! Binary buffers cross the WebAssembly boundary separately from the JSON
//! view model. The browser adapter owns storage and user-selected files.
use kmark_templates::{Assets, Outcome};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
#[derive(Default)]
pub struct WebTemplates {
    files: Assets,
    outcome: Option<Outcome>,
}

#[wasm_bindgen]
impl WebTemplates {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn supply(&mut self, path: String, bytes: Vec<u8>) {
        self.files.insert(path, bytes);
    }

    pub fn execute(
        &mut self,
        library: &[u8],
        version: &str,
        action: &str,
        import: &[u8],
        folder: &str,
    ) -> Result<String, String> {
        let request = serde_json::from_str(action).map_err(|e| e.to_string())?;
        let mut outcome = kmark_templates::execute(library, version, request, import, |name| {
            self.files
                .get(name)
                .cloned()
                .ok_or_else(|| format!("Missing asset: {name}"))
        })?;
        if !outcome.assets.is_empty() {
            kmark_templates::checked_path(folder)?;
            if let Some(content) = &mut outcome.result.content {
                *content = kmark_templates::rebase(content, folder)?;
            }
        }
        let json = serde_json::to_string(&outcome.result).map_err(|e| e.to_string())?;
        self.outcome = Some(outcome);
        Ok(json)
    }
    pub fn document_zip(&self, name: &str, folder: &str) -> Result<Vec<u8>, String> {
        self.outcome
            .as_ref()
            .ok_or("Missing template")?
            .document_zip(name, folder)
    }
    pub fn take_library(&mut self) -> Option<Vec<u8>> {
        self.outcome.as_mut()?.library.take()
    }
    pub fn take_export(&mut self) -> Option<Vec<u8>> {
        self.outcome.as_mut()?.export.take()
    }
    pub fn take_asset(&mut self, path: &str) -> Option<Vec<u8>> {
        self.outcome.as_mut()?.assets.remove(path)
    }
}
