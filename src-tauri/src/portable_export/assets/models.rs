use std::{
    collections::{BTreeSet, HashMap},
    fs,
    path::{Component, Path, PathBuf},
};

use super::{gltf::package_gltf, AssetResolver, InputFile, Source};
use crate::usecase::prepare_markdown_model_assets::{
    convert_portable_model, mtl_texture_reference, obj_material_library_names,
};

impl AssetResolver {
    pub(super) fn model(
        &mut self,
        input: &InputFile,
        name: &str,
        params: Option<&str>,
    ) -> Result<PathBuf, String> {
        let format = Path::new(name)
            .extension()
            .unwrap_or_default()
            .to_string_lossy()
            .to_ascii_lowercase();
        let options = kmark_core::KmarkModelReference::from_conversion_parameters(
            name,
            params.unwrap_or_default(),
        )
        .ok_or_else(|| "この形式はGLB変換なしでは表示できません".to_owned())?
        .options;
        let destination = self.temp_path("glb");
        match format.as_str() {
            "glb" | "gltf" => {
                self.repack_model(&input.source, &input.bytes()?, &destination)?;
            }
            "obj" => {
                let obj = self.stage_obj(input)?;
                convert_portable_model(&obj, &destination, "obj", &options)?;
            }
            "stl" => convert_portable_model(&input.path, &destination, "stl", &options)?,
            "fbx" => {
                // Assimp and Blender select an importer by filename. Never use
                // the URL or its filename to choose a path inside staging.
                let staged;
                let source = if matches!(input.source, Source::Local(_)) {
                    &input.path
                } else {
                    staged = self.stage_remote_fbx(input)?;
                    &staged
                };
                let intermediate = self.temp_path("glb");
                convert_portable_model(source, &intermediate, "fbx", &options)?;
                let bytes = fs::read(intermediate).map_err(|e| e.to_string())?;
                self.repack_model(&input.source, &bytes, &destination)?;
            }
            _ => return Err("3Dモデルの形式を判別できません".into()),
        }
        Ok(destination)
    }

    fn repack_model(
        &mut self,
        source: &Source,
        bytes: &[u8],
        destination: &Path,
    ) -> Result<(), String> {
        let packed = package_gltf(bytes, &mut |uri| {
            let dependency = self.dependency(source, uri)?;
            // glTF may contain arbitrary buffer bytes. Only image dependencies
            // need the extra recursive SVG pass.
            let dependency = if dependency.mime == "image/svg+xml" {
                self.image(dependency, &mut Vec::new())?
            } else {
                dependency
            };
            Ok((dependency.bytes()?, dependency.mime))
        })?;
        fs::write(destination, packed).map_err(|e| e.to_string())
    }

    /// Rewrite all OBJ/MTL paths, including cross-directory references, into
    /// one private flat namespace before invoking the shared local converter.
    fn stage_obj(&mut self, input: &InputFile) -> Result<PathBuf, String> {
        let path = self.temp_path("obj");
        let text = fs::read_to_string(&input.path).map_err(|e| e.to_string())?;
        let mut rewritten = String::with_capacity(text.len());
        let mut textures = HashMap::new();
        for line in text.lines() {
            let libraries = obj_material_library_names(line);
            if libraries.is_empty() {
                rewritten.push_str(line);
                rewritten.push('\n');
                continue;
            }
            for library in libraries {
                let mtl = self.model_dependency(&input.source, &library)?;
                let local_name = self.stage_mtl(&mtl, &mut textures)?;
                rewritten.push_str("mtllib ");
                rewritten.push_str(&local_name);
                rewritten.push('\n');
            }
        }
        fs::write(&path, rewritten).map_err(|e| e.to_string())?;
        Ok(path)
    }

    fn stage_mtl(
        &mut self,
        input: &InputFile,
        textures: &mut HashMap<Source, String>,
    ) -> Result<String, String> {
        let path = self.temp_path("mtl");
        let text = fs::read_to_string(&input.path).map_err(|e| e.to_string())?;
        let mut rewritten = String::with_capacity(text.len());
        for line in text.lines() {
            if let Some((prefix, name)) = mtl_texture_reference(line) {
                let image = self.model_dependency(&input.source, &name)?;
                let local_name = if let Some(local) = textures.get(&image.source) {
                    local.clone()
                } else {
                    let extension = Path::new(&name)
                        .extension()
                        .and_then(|s| s.to_str())
                        .filter(|ext| {
                            ext.len() <= 8 && ext.bytes().all(|c| c.is_ascii_alphanumeric())
                        })
                        .unwrap_or("img");
                    let staged = self.temp_path(extension);
                    fs::copy(&image.path, &staged).map_err(|e| e.to_string())?;
                    let local = basename(&staged);
                    textures.insert(image.source, local.clone());
                    local
                };
                rewritten.push_str(&prefix);
                rewritten.push_str(&local_name);
            } else {
                rewritten.push_str(line);
            }
            rewritten.push('\n');
        }
        fs::write(&path, rewritten).map_err(|e| e.to_string())?;
        Ok(basename(&path))
    }

    fn model_dependency(&mut self, parent: &Source, name: &str) -> Result<InputFile, String> {
        let name = name.replace('\\', "/");
        // Unlike a URL, an MTL filename can literally contain '#' or '%'.
        if let Source::Local(file) = parent {
            if let Some(folder) = file.parent() {
                let path = folder.join(&name);
                if path.is_file() {
                    return self.load(&Source::Local(path));
                }
            }
        }
        self.dependency(parent, &name)
    }

    fn stage_remote_fbx(&mut self, input: &InputFile) -> Result<PathBuf, String> {
        let bytes = input.bytes()?;
        let folder = self.temp_path("scene");
        fs::create_dir(&folder).map_err(|e| e.to_string())?;
        let (paths, embedded) = fbx_texture_paths(&bytes)?;
        for reference in paths {
            let relative = reference.replace('\\', "/");
            // Native FBX tools also resolve texture filenames themselves.
            // Only populate ordinary files under this scene's own directory.
            if relative.starts_with('/')
                || relative.contains(':')
                || Path::new(&relative)
                    .components()
                    .any(|c| !matches!(c, Component::Normal(_) | Component::CurDir))
            {
                return Err(
                    "絶対パスや親フォルダを参照するFBXは関連素材と一緒にローカルに保存してください"
                        .into(),
                );
            }
            if embedded {
                continue;
            }
            let child = self.dependency(&input.source, &relative)?;
            let path = folder.join(&relative);
            if let Some(dir) = path.parent() {
                fs::create_dir_all(dir).map_err(|e| e.to_string())?;
            }
            fs::copy(&child.path, path).map_err(|e| e.to_string())?;
        }
        let path = folder.join("scene.fbx");
        fs::write(&path, bytes).map_err(|e| e.to_string())?;
        Ok(path)
    }
}

/// FBX stores texture references as named string properties. Scanning arbitrary
/// binary data for "../" also matches compressed vertex arrays and embedded PNGs.
fn fbx_texture_paths(bytes: &[u8]) -> Result<(BTreeSet<&str>, bool), String> {
    let mut paths = BTreeSet::new();
    let mut embedded = false;
    if bytes.starts_with(b"Kaydara FBX Binary") {
        for (index, &len) in bytes.iter().enumerate() {
            if !matches!(len, 7 | 8 | 16) {
                continue;
            }
            let end = index + 1 + len as usize;
            let Some(key) = bytes.get(index + 1..end) else {
                continue;
            };
            let Some(header) = bytes.get(end..end + 5) else {
                continue;
            };
            let size = u32::from_le_bytes(header[1..].try_into().unwrap()) as usize;
            if key == b"Content" && header[0] == b'R' && size > 0 {
                embedded = true;
            }
            if header[0] == b'S'
                && (key.eq_ignore_ascii_case(b"filename")
                    || key.eq_ignore_ascii_case(b"relativefilename"))
            {
                let data = bytes[end + 5..]
                    .get(..size)
                    .ok_or("FBXの画像パスが不正です")?;
                let name = std::str::from_utf8(data).map_err(|_| "FBXの画像パスが不正です")?;
                paths.insert(name);
            }
        }
    } else {
        let text = std::str::from_utf8(bytes).map_err(|_| "FBXの形式が不正です")?;
        for (key, value) in text.lines().filter_map(|line| line.trim().split_once(':')) {
            if key.eq_ignore_ascii_case("filename") || key.eq_ignore_ascii_case("relativefilename")
            {
                paths.insert(value.trim().trim_matches('"'));
            } else if key == "Content" && !value.trim().is_empty() {
                embedded = true;
            }
        }
    }
    paths.remove("");
    Ok((paths, embedded))
}

fn basename(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fbx_external_image_paths_only_come_from_filename_properties() {
        let ascii = b"FileName: \"textures/box.png\"\nRelativeFilename: \"textures/box.png\"\n";
        let binary = b"Kaydara FBX Binary\0../\x08FileNameS\x10\0\0\0textures/box.png";
        for data in [ascii.as_slice(), binary.as_slice()] {
            let (paths, embedded) = fbx_texture_paths(data).unwrap();
            assert_eq!(paths, BTreeSet::from(["textures/box.png"]));
            assert!(!embedded);
        }
    }
}
