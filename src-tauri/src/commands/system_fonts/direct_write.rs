//! The source editor uses the regular face. Query it directly, without allowing
//! the OS to substitute missing glyphs from a different family.
use windows::{
    core::{Interface, HSTRING},
    Win32::Graphics::DirectWrite::*,
};

fn collection() -> Option<IDWriteFontCollection> {
    let mut result = None;
    // SAFETY: the COM out pointer is local and remains valid until the call returns.
    unsafe {
        let factory: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED).ok()?;
        factory.GetSystemFontCollection(&mut result, false).ok()?;
    }
    result
}

/// A pitch hint only affects ordering. Some dual-width families do not set it.
fn eligible(family: &IDWriteFontFamily) -> Option<bool> {
    let codes: [u32; 95] = std::array::from_fn(|index| 0x20 + index as u32);
    let mut glyphs = [0u16; 95];
    let mut metrics = [DWRITE_GLYPH_METRICS::default(); 95];
    // SAFETY: each fixed-size buffer has one entry for every requested codepoint.
    unsafe {
        let font = family
            .GetFirstMatchingFont(
                DWRITE_FONT_WEIGHT_NORMAL,
                DWRITE_FONT_STRETCH_NORMAL,
                DWRITE_FONT_STYLE_NORMAL,
            )
            .ok()?;
        let face = font.CreateFontFace().ok()?;
        face.GetGlyphIndices(codes.as_ptr(), codes.len() as u32, glyphs.as_mut_ptr())
            .ok()?;
        if glyphs.contains(&0) {
            return None;
        }
        face.GetDesignGlyphMetrics(
            glyphs.as_ptr(),
            glyphs.len() as u32,
            metrics.as_mut_ptr(),
            false,
        )
        .ok()?;
        if !kmark_core::fixed_ascii_advances(&metrics.map(|m| m.advanceWidth)) {
            return None;
        }
        Some(
            font.cast::<IDWriteFont1>()
                .is_ok_and(|f| f.IsMonospacedFont().as_bool()),
        )
    }
}

pub(super) fn edit_fonts() -> Option<Vec<String>> {
    let fonts = collection()?;
    let mut options = Vec::new();
    // SAFETY: iterate only reported indices. Each UTF-16 buffer includes the trailing NUL.
    unsafe {
        for i in 0..fonts.GetFontFamilyCount() {
            let Ok(family) = fonts.GetFontFamily(i) else {
                continue;
            };
            let Some(hint) = eligible(&family) else {
                continue;
            };
            let Ok(names) = family.GetFamilyNames() else {
                continue;
            };
            for j in 0..names.GetCount() {
                let Ok(len) = names.GetStringLength(j) else {
                    continue;
                };
                let mut buffer = vec![0; len as usize + 1];
                if names.GetString(j, &mut buffer).is_err() {
                    continue;
                }
                if let Ok(name) = String::from_utf16(&buffer[..len as usize]) {
                    if let Some(name) = super::normalize_font_family(name) {
                        options.push((!hint, name));
                    }
                }
            }
        }
    }
    options.sort_by_cached_key(|(secondary, name)| (*secondary, name.to_lowercase()));
    options.dedup();
    Some(options.into_iter().map(|(_, name)| name).collect())
}

pub(in crate::commands) fn available(name: &str) -> Option<bool> {
    let fonts = collection()?;
    let mut index = 0;
    let mut exists = Default::default();
    // SAFETY: the name and both output arguments live for the entire call.
    unsafe {
        fonts
            .FindFamilyName(&HSTRING::from(name), &mut index, &mut exists)
            .ok()?;
        Some(
            exists.as_bool()
                && fonts
                    .GetFontFamily(index)
                    .ok()
                    .as_ref()
                    .and_then(eligible)
                    .is_some(),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edit_font_catalog_agrees_with_direct_lookup_and_rejects_fallback() {
        let fonts = edit_fonts().expect("DirectWrite system collection");
        assert!(!fonts.is_empty());
        assert_eq!(available("kMark_missing_00207E"), Some(false));
        for name in ["Arial", "MS PGothic", "Yu Gothic UI", "Meiryo"] {
            assert!(!fonts.iter().any(|font| font == name));
            assert_eq!(available(name), Some(false));
        }
        let installed = super::super::list_system_font_families();
        for name in ["Consolas", "MS Gothic", "BIZ UDGothic", "SimSun"] {
            if installed.iter().any(|s| s == name) {
                assert!(fonts.iter().any(|font| font == name), "{name}");
                assert_eq!(available(name), Some(true));
            }
        }
    }
}
