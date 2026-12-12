use std::{
    collections::{HashMap, HashSet},
    ffi::OsStr,
    fs,
    io::Read,
    path::{Path, PathBuf},
    process::Command,
};

use kmark_core::{
    KmarkModelAssetError, KmarkModelAssetResolution,
    KmarkModelConvertOptions as ModelConvertOptions, KmarkModelReference as ModelReference,
    KmarkModelUpAxis as ModelUpAxis,
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

mod obj_material;
use obj_material::{MaterialLibrary, TextureSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ModelFormat {
    Glb,
    Gltf,
    Obj,
    Stl,
    Fbx,
}

#[derive(Debug, Clone)]
struct MeshData {
    positions: Vec<[f32; 3]>,
    normals: Vec<[f32; 3]>,
    texcoords: Option<Vec<[f32; 2]>>,
    indices: Vec<u32>,
}

#[derive(Default)]
struct MaterialGroup {
    first_index: usize,
    name: String,
}

/// Called by the Core renderer only for active image events requiring conversion.
pub fn prepare_markdown_model_asset(
    markdown_file_path: Option<&str>,
    reference: &ModelReference,
) -> Option<KmarkModelAssetResolution> {
    let markdown_root = Path::new(markdown_file_path?).parent()?;
    Some(prepare_one_model_asset(markdown_root, reference))
}

fn prepare_one_model_asset(
    markdown_root: &Path,
    reference: &ModelReference,
) -> KmarkModelAssetResolution {
    let Some(format) = model_format_for_destination(&reference.destination) else {
        return model_error(
            "3Dモデルを読み込めませんでした",
            vec![format!("対象: {}", reference.destination)],
        );
    };

    if format == ModelFormat::Glb {
        return KmarkModelAssetResolution {
            display_destination_url: Some(reference.destination.clone()),
            error: None,
        };
    }

    let Some(source_path) = resolve_local_model_path(markdown_root, &reference.destination) else {
        return model_error(
            "3Dモデルを読み込めませんでした",
            vec![format!("対象: {}", reference.destination)],
        );
    };

    if !source_path.is_file() {
        return model_error(
            "3Dモデルを読み込めませんでした",
            vec![format!("対象: {}", reference.destination)],
        );
    }

    match cached_model(markdown_root, &source_path, format, reference) {
        Ok(display_destination) => KmarkModelAssetResolution {
            display_destination_url: Some(display_destination),
            error: None,
        },
        Err(error) => model_error(
            "3DモデルをGLBに変換できませんでした",
            vec![
                format!("形式: .{}", extension_for_format(format)),
                format!("元ファイル: {}", reference.destination),
                format!("理由: {error}"),
            ],
        ),
    }
}

fn model_error(title: impl Into<String>, details: Vec<String>) -> KmarkModelAssetResolution {
    KmarkModelAssetResolution {
        display_destination_url: None,
        error: Some(KmarkModelAssetError {
            title: title.into(),
            details,
        }),
    }
}

fn model_format_for_destination(destination: &str) -> Option<ModelFormat> {
    let (path, _) = split_resource_path_and_suffix(destination.trim());
    model_format_for_extension(Path::new(path).extension()?.to_str()?)
}

fn model_format_for_extension(extension: &str) -> Option<ModelFormat> {
    match extension
        .trim_start_matches('.')
        .to_ascii_lowercase()
        .as_str()
    {
        "glb" => Some(ModelFormat::Glb),
        "gltf" => Some(ModelFormat::Gltf),
        "obj" => Some(ModelFormat::Obj),
        "stl" => Some(ModelFormat::Stl),
        "fbx" => Some(ModelFormat::Fbx),
        _ => None,
    }
}

fn extension_for_format(format: ModelFormat) -> &'static str {
    match format {
        ModelFormat::Glb => "glb",
        ModelFormat::Gltf => "gltf",
        ModelFormat::Obj => "obj",
        ModelFormat::Stl => "stl",
        ModelFormat::Fbx => "fbx",
    }
}

fn split_resource_path_and_suffix(resource: &str) -> (&str, &str) {
    let suffix_start = resource.find(['?', '#']).unwrap_or(resource.len());

    (&resource[..suffix_start], &resource[suffix_start..])
}

fn resolve_local_model_path(markdown_root: &Path, destination: &str) -> Option<PathBuf> {
    let (resource_path, _) = split_resource_path_and_suffix(destination.trim());

    if resource_path.is_empty()
        || resource_path.starts_with("//")
        || resource_path.contains("://")
        || resource_path.starts_with("data:")
    {
        return None;
    }

    let path = PathBuf::from(resource_path);

    if path.is_absolute() || is_windows_absolute_path(resource_path) {
        return Some(path);
    }

    Some(markdown_root.join(path))
}

fn is_windows_absolute_path(path: &str) -> bool {
    let bytes = path.as_bytes();

    bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && matches!(bytes[2], b'\\' | b'/')
}

/// The cache key includes the canonical source, dependent files, their revisions,
/// and the effective transform. An existing user `<stem>_converted.glb` is never touched.
fn cached_model(
    root: &Path,
    source: &Path,
    format: ModelFormat,
    reference: &ModelReference,
) -> Result<String, String> {
    let mut hash = Sha256::new();
    hash.update(b"kmark-model-v2-obj-mtl");
    hash.update(extension_for_format(format));
    hash.update(reference.options.scale.to_bits().to_le_bytes());
    hash.update([reference.options.center as u8, reference.options.up as u8]);
    let mut related = collect_related_model_paths(source, format);
    related.sort();
    for path in std::iter::once(source).chain(related.iter().map(PathBuf::as_path)) {
        let canonical = path.canonicalize().map_err(|error| error.to_string())?;
        let metadata = fs::metadata(&canonical).map_err(|error| error.to_string())?;
        hash.update(canonical.as_os_str().as_encoded_bytes());
        hash.update([0]);
        hash.update(metadata.len().to_le_bytes());
        let modified = metadata.modified().map_err(|error| error.to_string())?;
        let revision = modified.duration_since(std::time::UNIX_EPOCH);
        hash.update([revision.is_err() as u8]);
        hash.update(
            revision
                .unwrap_or_else(|e| e.duration())
                .as_nanos()
                .to_le_bytes(),
        );
    }
    let name = format!("{:x}.glb", hash.finalize());
    // A non-hidden path keeps the existing asset protocol scope on Unix.
    const COMPONENTS: [&str; 2] = ["kmark-cache", "models"];
    let relative = format!("{}/{name}", COMPONENTS.join("/"));
    let destination = root.join(&relative);
    let mut cache_dir = root.to_owned();
    for component in COMPONENTS {
        cache_dir.push(component);
        if let Err(e) = fs::create_dir(&cache_dir) {
            if e.kind() != std::io::ErrorKind::AlreadyExists {
                return Err(e.to_string());
            }
            let metadata = fs::symlink_metadata(&cache_dir).map_err(|e| e.to_string())?;
            if !metadata.is_dir() || metadata.is_symlink() {
                return Err("変換先がキャッシュ用ディレクトリではありません".into());
            }
        }
    }
    let replace = match fs::symlink_metadata(&destination) {
        Ok(metadata) => {
            if !metadata.is_file() || !is_valid_glb(&destination) {
                return Err("変換先に既存の別ファイルがあります".into());
            }
            if !reference.force {
                return Ok(relative);
            }
            true
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(e) => return Err(e.to_string()),
    };

    // Concurrent render requests never observe partially written GLB files.
    convert_preview_model(source, &destination, format, &reference.options, replace)?;
    Ok(relative)
}

fn collect_related_model_paths(source_path: &Path, format: ModelFormat) -> Vec<PathBuf> {
    match format {
        ModelFormat::Obj => collect_obj_related_paths(source_path),
        ModelFormat::Gltf => collect_gltf_related_paths(source_path),
        ModelFormat::Fbx => collect_fbx_related_paths(source_path),
        ModelFormat::Glb | ModelFormat::Stl => Vec::new(),
    }
}

fn is_valid_glb(path: &Path) -> bool {
    let Ok(mut file) = fs::File::open(path) else {
        return false;
    };
    let mut header = [0_u8; 20];

    if file.read_exact(&mut header).is_err() {
        return false;
    }

    let declared = u32::from_le_bytes(header[8..12].try_into().unwrap());
    let json_size = u32::from_le_bytes(header[12..16].try_into().unwrap());
    &header[0..4] == b"glTF"
        && u32::from_le_bytes(header[4..8].try_into().unwrap()) == 2
        && &header[16..20] == b"JSON"
        && json_size > 0
        && json_size <= declared.saturating_sub(20)
        && file
            .metadata()
            .is_ok_and(|m| m.len() == u64::from(declared))
}

fn trim_kmark_quotes(value: &str) -> &str {
    let trimmed = value.trim();
    if trimmed.len() >= 2
        && trimmed.starts_with(['"', '\''])
        && trimmed.as_bytes().first() == trimmed.as_bytes().last()
    {
        &trimmed[1..trimmed.len() - 1]
    } else {
        trimmed
    }
}

/// Conversion of a staged model. References inside the staged source must
/// already resolve to local files; the converter itself has no network access.
pub(crate) fn convert_portable_model(
    source: &Path,
    destination: &Path,
    format: &str,
    options: &ModelConvertOptions,
) -> Result<(), String> {
    let format = model_format_for_extension(format)
        .ok_or_else(|| "3Dモデルの形式を判別できません".to_owned())?;
    if format == ModelFormat::Glb {
        return Err("GLBには変換が不要です".to_owned());
    }
    convert_model_to_glb(source, destination, format, options)
}

fn convert_preview_model(
    source: &Path,
    destination: &Path,
    format: ModelFormat,
    options: &ModelConvertOptions,
    replace: bool,
) -> Result<(), String> {
    let staging = tempfile::Builder::new()
        .suffix(".glb")
        .tempfile_in(destination.parent().unwrap_or_else(|| Path::new(".")))
        .map_err(|error| error.to_string())?
        .into_temp_path();
    convert_model_to_glb(source, &staging, format, options)?;
    // Never clobber a file that appeared while the converter was running.
    // Another render may have populated this exact cache key first.
    if !replace {
        return match staging.persist_noclobber(destination) {
            Ok(()) => Ok(()),
            Err(error)
                if error.error.kind() == std::io::ErrorKind::AlreadyExists
                    && fs::symlink_metadata(destination).is_ok_and(|m| m.is_file())
                    && is_valid_glb(destination) =>
            {
                Ok(())
            }
            Err(error) => Err(error.to_string()),
        };
    }
    // Windows can deny a second simultaneous rename onto the same target.
    // Only serialize the final publication of explicitly refreshed assets.
    static REFRESH: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _refresh = REFRESH.lock().unwrap_or_else(|e| e.into_inner());
    if !fs::symlink_metadata(destination).is_ok_and(|m| m.is_file()) || !is_valid_glb(destination) {
        return Err("変換先に既存の別ファイルがあります".into());
    }
    staging
        .persist(destination)
        .map_err(|error| error.to_string())
}

fn convert_model_to_glb(
    source_path: &Path,
    destination_path: &Path,
    format: ModelFormat,
    options: &ModelConvertOptions,
) -> Result<(), String> {
    let result = match format {
        ModelFormat::Gltf => convert_gltf_to_glb(source_path, destination_path),
        ModelFormat::Obj => convert_obj_to_glb(source_path, destination_path, options),
        ModelFormat::Stl => convert_stl_to_glb(source_path, destination_path, options),
        ModelFormat::Fbx => convert_fbx_to_glb(source_path, destination_path),
        ModelFormat::Glb => Ok(()),
    };

    if result.is_err() {
        let _ = fs::remove_file(destination_path);
    }

    result?;

    if is_valid_glb(destination_path) {
        Ok(())
    } else {
        Err("生成されたGLBを検証できません".to_owned())
    }
}

fn convert_stl_to_glb(
    source_path: &Path,
    destination_path: &Path,
    options: &ModelConvertOptions,
) -> Result<(), String> {
    let bytes = fs::read(source_path).map_err(|error| error.to_string())?;
    let mut mesh = parse_stl_mesh(&bytes)?;

    apply_model_transform(&mut mesh, options);
    write_mesh_glb(
        destination_path,
        &mesh,
        &[MaterialGroup::default()],
        &MaterialLibrary::default(),
    )
}

fn convert_obj_to_glb(
    source_path: &Path,
    destination_path: &Path,
    options: &ModelConvertOptions,
) -> Result<(), String> {
    let content = fs::read_to_string(source_path).map_err(|error| error.to_string())?;
    let (mut mesh, mut groups) = parse_obj_mesh(&content)?;
    let paths = obj_material_paths(source_path, &content);
    // Some geometry-only exporters emit usemtl without any material library.
    // Keep their original neutral preview instead of failing on a label.
    if paths.is_empty() {
        groups = vec![MaterialGroup::default()];
    }
    let library = obj_material::load_libraries(&paths)?;

    apply_model_transform(&mut mesh, options);
    write_mesh_glb(destination_path, &mesh, &groups, &library)
}

fn convert_gltf_to_glb(source_path: &Path, destination_path: &Path) -> Result<(), String> {
    let source_text = fs::read_to_string(source_path).map_err(|error| error.to_string())?;
    let mut document: Value =
        serde_json::from_str(&source_text).map_err(|error| error.to_string())?;
    let source_directory = source_path.parent().unwrap_or_else(|| Path::new("."));
    let buffers = document
        .get("buffers")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut bin = Vec::new();
    let mut buffer_offsets = Vec::with_capacity(buffers.len());

    for buffer in &buffers {
        let uri = buffer
            .get("uri")
            .and_then(Value::as_str)
            .ok_or_else(|| "外部buffer URIを解決できません".to_owned())?;
        let bytes = read_external_gltf_uri(source_directory, uri)?;

        align_bytes(&mut bin, 4, 0);
        buffer_offsets.push(bin.len() as u64);
        bin.extend_from_slice(&bytes);
    }

    if let Some(buffer_views) = document
        .get_mut("bufferViews")
        .and_then(Value::as_array_mut)
    {
        for buffer_view in buffer_views {
            let buffer_index = buffer_view
                .get("buffer")
                .and_then(Value::as_u64)
                .unwrap_or(0) as usize;
            let base_offset = buffer_offsets.get(buffer_index).copied().unwrap_or(0);
            let byte_offset = buffer_view
                .get("byteOffset")
                .and_then(Value::as_u64)
                .unwrap_or(0);

            buffer_view["buffer"] = json!(0);
            buffer_view["byteOffset"] = json!(base_offset + byte_offset);
        }
    }

    embed_gltf_images(source_directory, &mut document, &mut bin)?;
    document["buffers"] = json!([{ "byteLength": bin.len() }]);

    write_glb(destination_path, &mut document, &bin)
}

fn read_external_gltf_uri(source_directory: &Path, uri: &str) -> Result<Vec<u8>, String> {
    if uri.starts_with("data:") {
        return Err("data URI bufferは初期実装では未対応".to_owned());
    }

    let (path, _) = split_resource_path_and_suffix(uri);
    fs::read(source_directory.join(path)).map_err(|error| error.to_string())
}

fn embed_gltf_images(
    source_directory: &Path,
    document: &mut Value,
    bin: &mut Vec<u8>,
) -> Result<(), String> {
    let image_uris = document
        .get("images")
        .and_then(Value::as_array)
        .map(|images| {
            images
                .iter()
                .enumerate()
                .filter_map(|(index, image)| {
                    image
                        .get("uri")
                        .and_then(Value::as_str)
                        .map(|uri| (index, uri.to_owned()))
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    if image_uris.is_empty() {
        return Ok(());
    };

    for (image_index, uri) in image_uris {
        if uri.starts_with("data:") {
            continue;
        }

        let (path, _) = split_resource_path_and_suffix(&uri);
        let bytes = fs::read(source_directory.join(path)).map_err(|error| error.to_string())?;
        align_bytes(bin, 4, 0);
        let byte_offset = bin.len();
        let byte_length = bytes.len();
        bin.extend_from_slice(&bytes);

        let buffer_view_index = {
            let buffer_views = document
                .get_mut("bufferViews")
                .and_then(Value::as_array_mut)
                .ok_or_else(|| "glTF bufferViewを更新できません".to_owned())?;
            let buffer_view_index = buffer_views.len();
            buffer_views.push(json!({
                "buffer": 0,
                "byteOffset": byte_offset,
                "byteLength": byte_length,
            }));
            buffer_view_index
        };

        if let Some(image) = document
            .get_mut("images")
            .and_then(Value::as_array_mut)
            .and_then(|images| images.get_mut(image_index))
        {
            image["bufferView"] = json!(buffer_view_index);
            image["mimeType"] = json!(mime_type_for_path(Path::new(path)));
            if let Some(object) = image.as_object_mut() {
                object.remove("uri");
            }
        }
    }

    Ok(())
}

fn convert_fbx_to_glb(source_path: &Path, destination_path: &Path) -> Result<(), String> {
    if run_assimp_export(source_path, destination_path).is_ok() {
        return Ok(());
    }

    if run_blender_fbx_export(source_path, destination_path).is_ok() {
        return Ok(());
    }

    Err("FBX変換backend未検出 assimp または blender が必要".to_owned())
}

fn run_assimp_export(source_path: &Path, destination_path: &Path) -> Result<(), String> {
    let output = Command::new("assimp")
        .arg("export")
        .arg(source_path)
        .arg(destination_path)
        .output()
        .map_err(|error| error.to_string())?;

    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).into_owned())
    }
}

fn run_blender_fbx_export(source_path: &Path, destination_path: &Path) -> Result<(), String> {
    let script = format!(
        "import bpy\nbpy.ops.object.select_all(action='SELECT')\nbpy.ops.object.delete()\nbpy.ops.import_scene.fbx(filepath={})\nbpy.ops.export_scene.gltf(filepath={}, export_format='GLB')",
        python_string_literal(source_path),
        python_string_literal(destination_path),
    );
    let output = Command::new("blender")
        .arg("--background")
        .arg("--python-expr")
        .arg(script)
        .output()
        .map_err(|error| error.to_string())?;

    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).into_owned())
    }
}

fn python_string_literal(path: &Path) -> String {
    format!("{:?}", path.to_string_lossy())
}

fn parse_stl_mesh(bytes: &[u8]) -> Result<MeshData, String> {
    if bytes.len() >= 84 {
        let triangle_count = u32::from_le_bytes(bytes[80..84].try_into().unwrap()) as usize;
        let expected_len = 84usize.saturating_add(triangle_count.saturating_mul(50));

        if expected_len == bytes.len() {
            return parse_binary_stl_mesh(bytes, triangle_count);
        }
    }

    let text = std::str::from_utf8(bytes).map_err(|error| error.to_string())?;
    parse_ascii_stl_mesh(text)
}

fn parse_binary_stl_mesh(bytes: &[u8], triangle_count: usize) -> Result<MeshData, String> {
    let mut positions = Vec::with_capacity(triangle_count * 3);
    let mut normals = Vec::with_capacity(triangle_count * 3);
    let mut indices = Vec::with_capacity(triangle_count * 3);
    let mut cursor = 84;

    for _ in 0..triangle_count {
        let normal = [
            read_f32_le(bytes, cursor)?,
            read_f32_le(bytes, cursor + 4)?,
            read_f32_le(bytes, cursor + 8)?,
        ];
        cursor += 12;

        for _ in 0..3 {
            let vertex = [
                read_f32_le(bytes, cursor)?,
                read_f32_le(bytes, cursor + 4)?,
                read_f32_le(bytes, cursor + 8)?,
            ];
            cursor += 12;
            positions.push(vertex);
            normals.push(normal);
            indices.push((indices.len()) as u32);
        }

        cursor += 2;
    }

    Ok(MeshData {
        positions,
        normals,
        texcoords: None,
        indices,
    })
}

fn read_f32_le(bytes: &[u8], offset: usize) -> Result<f32, String> {
    let chunk = bytes
        .get(offset..offset + 4)
        .ok_or_else(|| "STL binaryを読み込めません".to_owned())?;

    Ok(f32::from_le_bytes(chunk.try_into().unwrap()))
}

fn parse_ascii_stl_mesh(text: &str) -> Result<MeshData, String> {
    let mut positions = Vec::new();
    let mut normals = Vec::new();
    let mut indices = Vec::new();
    let mut facet_normal = [0.0, 1.0, 0.0];
    let mut triangle = Vec::with_capacity(3);

    for line in text.lines() {
        let parts = line.split_whitespace().collect::<Vec<_>>();

        match parts.as_slice() {
            ["facet", "normal", x, y, z, ..] => {
                facet_normal = [
                    parse_f32(x, "STL normal")?,
                    parse_f32(y, "STL normal")?,
                    parse_f32(z, "STL normal")?,
                ];
            }
            ["vertex", x, y, z, ..] => {
                triangle.push([
                    parse_f32(x, "STL vertex")?,
                    parse_f32(y, "STL vertex")?,
                    parse_f32(z, "STL vertex")?,
                ]);

                if triangle.len() == 3 {
                    for vertex in triangle.drain(..) {
                        positions.push(vertex);
                        normals.push(facet_normal);
                        indices.push(indices.len() as u32);
                    }
                }
            }
            _ => {}
        }
    }

    if positions.is_empty() {
        return Err("STL meshが空です".to_owned());
    }

    Ok(MeshData {
        positions,
        normals,
        texcoords: None,
        indices,
    })
}

fn parse_obj_mesh(content: &str) -> Result<(MeshData, Vec<MaterialGroup>), String> {
    let mut source_positions = Vec::new();
    let mut source_normals = Vec::new();
    let mut source_texcoords = Vec::new();
    let mut positions = Vec::new();
    let mut normals = Vec::new();
    let mut texcoords = Vec::new();
    let mut uses_texcoords = false;
    let mut indices = Vec::new();
    let mut groups: Vec<MaterialGroup> = Vec::new();
    let mut material = "";

    for line in content.lines() {
        let trimmed = obj_material::clean_line(line).trim_start();

        if trimmed.is_empty() {
            continue;
        }

        let parts = trimmed.split_whitespace().collect::<Vec<_>>();

        match parts.as_slice() {
            ["usemtl", ..] => {
                material = trim_kmark_quotes(trimmed["usemtl".len()..].trim());
            }
            ["v", x, y, z, ..] => source_positions.push([
                parse_f32(x, "OBJ vertex")?,
                parse_f32(y, "OBJ vertex")?,
                parse_f32(z, "OBJ vertex")?,
            ]),
            ["vn", x, y, z, ..] => source_normals.push(normalize3([
                parse_f32(x, "OBJ normal")?,
                parse_f32(y, "OBJ normal")?,
                parse_f32(z, "OBJ normal")?,
            ])),
            ["vt", u, v, ..] => source_texcoords.push([
                parse_f32(u, "OBJ texcoord")?,
                1.0 - parse_f32(v, "OBJ texcoord")?,
            ]),
            ["f", vertices @ ..] if vertices.len() >= 3 => {
                if groups.last().is_none_or(|group| group.name != material) {
                    groups.push(MaterialGroup {
                        first_index: indices.len(),
                        name: material.to_owned(),
                    });
                }
                let face = vertices
                    .iter()
                    .map(|token| {
                        parse_obj_face_vertex(
                            token,
                            &source_positions,
                            &source_texcoords,
                            &source_normals,
                        )
                    })
                    .collect::<Result<Vec<_>, _>>()?;

                for index in 1..face.len() - 1 {
                    let triangle = [&face[0], &face[index], &face[index + 1]];
                    let face_normal = compute_normal(
                        triangle[0].position,
                        triangle[1].position,
                        triangle[2].position,
                    );

                    for vertex in triangle {
                        positions.push(vertex.position);
                        normals.push(vertex.normal.unwrap_or(face_normal));
                        texcoords.push(vertex.texcoord.unwrap_or([0.0, 0.0]));
                        uses_texcoords |= vertex.texcoord.is_some();
                        indices.push(indices.len() as u32);
                    }
                }
            }
            _ => {}
        }
    }

    if positions.is_empty() {
        return Err("OBJ meshが空です".to_owned());
    }

    let mesh = MeshData {
        positions,
        normals,
        texcoords: uses_texcoords.then_some(texcoords),
        indices,
    };
    Ok((mesh, groups))
}

#[derive(Debug, Clone)]
struct ObjFaceVertex {
    position: [f32; 3],
    texcoord: Option<[f32; 2]>,
    normal: Option<[f32; 3]>,
}

fn parse_obj_face_vertex(
    token: &str,
    positions: &[[f32; 3]],
    texcoords: &[[f32; 2]],
    normals: &[[f32; 3]],
) -> Result<ObjFaceVertex, String> {
    let mut parts = token.split('/');
    let position = resolve_obj_index(parts.next().unwrap_or_default(), positions.len())?;
    let texcoord = parts
        .next()
        .filter(|part| !part.is_empty())
        .map(|part| resolve_obj_index(part, texcoords.len()))
        .transpose()?;
    let normal = parts
        .next()
        .filter(|part| !part.is_empty())
        .map(|part| resolve_obj_index(part, normals.len()))
        .transpose()?;

    Ok(ObjFaceVertex {
        position: *positions
            .get(position)
            .ok_or_else(|| "OBJ position indexが範囲外です".to_owned())?,
        texcoord: texcoord.and_then(|index| texcoords.get(index).copied()),
        normal: normal.and_then(|index| normals.get(index).copied()),
    })
}

fn resolve_obj_index(value: &str, len: usize) -> Result<usize, String> {
    let index = value
        .parse::<isize>()
        .map_err(|_| "OBJ face indexを読み込めません".to_owned())?;

    if index > 0 {
        return Ok((index - 1) as usize);
    }

    if index < 0 {
        return Ok((len as isize + index) as usize);
    }

    Err("OBJ face index 0 は無効です".to_owned())
}

fn parse_f32(value: &str, label: &str) -> Result<f32, String> {
    let number = value
        .parse::<f32>()
        .map_err(|_| format!("{label}を数値として読み込めません"))?;

    number
        .is_finite()
        .then_some(number)
        .ok_or_else(|| format!("{label}が有限値ではありません"))
}

fn apply_model_transform(mesh: &mut MeshData, options: &ModelConvertOptions) {
    for position in &mut mesh.positions {
        *position = transform_axis(*position, options.up);
        position[0] *= options.scale;
        position[1] *= options.scale;
        position[2] *= options.scale;
    }
    for normal in &mut mesh.normals {
        *normal = normalize3(transform_axis(*normal, options.up));
    }

    if options.center {
        let (min, max) = position_bounds(&mesh.positions);
        let center = [
            (min[0] + max[0]) * 0.5,
            (min[1] + max[1]) * 0.5,
            (min[2] + max[2]) * 0.5,
        ];

        for position in &mut mesh.positions {
            position[0] -= center[0];
            position[1] -= center[1];
            position[2] -= center[2];
        }
    }
}

fn transform_axis(value: [f32; 3], up: ModelUpAxis) -> [f32; 3] {
    let [x, y, z] = value;

    match up {
        ModelUpAxis::Z => [x, y, z],
        ModelUpAxis::NegativeZ => [x, -y, -z],
        ModelUpAxis::Y => [x, -z, y],
        ModelUpAxis::NegativeY => [x, z, -y],
        ModelUpAxis::X => [-z, y, x],
        ModelUpAxis::NegativeX => [z, y, -x],
    }
}

fn compute_normal(a: [f32; 3], b: [f32; 3], c: [f32; 3]) -> [f32; 3] {
    normalize3(cross3(sub3(b, a), sub3(c, a)))
}

fn sub3(left: [f32; 3], right: [f32; 3]) -> [f32; 3] {
    [left[0] - right[0], left[1] - right[1], left[2] - right[2]]
}

fn cross3(left: [f32; 3], right: [f32; 3]) -> [f32; 3] {
    [
        left[1] * right[2] - left[2] * right[1],
        left[2] * right[0] - left[0] * right[2],
        left[0] * right[1] - left[1] * right[0],
    ]
}

fn normalize3(value: [f32; 3]) -> [f32; 3] {
    let length = (value[0] * value[0] + value[1] * value[1] + value[2] * value[2]).sqrt();

    if length <= f32::EPSILON {
        return [0.0, 0.0, 1.0];
    }

    [value[0] / length, value[1] / length, value[2] / length]
}

fn position_bounds(positions: &[[f32; 3]]) -> ([f32; 3], [f32; 3]) {
    let mut min = [f32::INFINITY; 3];
    let mut max = [f32::NEG_INFINITY; 3];

    for position in positions {
        for axis in 0..3 {
            min[axis] = min[axis].min(position[axis]);
            max[axis] = max[axis].max(position[axis]);
        }
    }

    (min, max)
}

fn write_mesh_glb(
    destination_path: &Path,
    mesh: &MeshData,
    groups: &[MaterialGroup],
    library: &MaterialLibrary,
) -> Result<(), String> {
    if mesh.positions.is_empty() || mesh.indices.is_empty() {
        return Err("meshが空です".to_owned());
    }

    let mut bin = Vec::new();
    let indices_view = append_u32_buffer_view(&mut bin, &mesh.indices, 34963);
    let positions_view = append_vec3_buffer_view(&mut bin, &mesh.positions, 34962);
    let normals_view = append_vec3_buffer_view(&mut bin, &mesh.normals, 34962);
    let texcoords_view = mesh
        .texcoords
        .as_ref()
        .map(|texcoords| append_vec2_buffer_view(&mut bin, texcoords, 34962));
    let (min, max) = position_bounds(&mesh.positions);
    let mut buffer_views = vec![
        buffer_view_json(indices_view),
        buffer_view_json(positions_view),
        buffer_view_json(normals_view),
    ];
    let mut accessors = vec![
        json!({
            "bufferView": 1,
            "byteOffset": 0,
            "componentType": 5126,
            "count": mesh.positions.len(),
            "type": "VEC3",
            "min": min,
            "max": max,
        }),
        json!({
            "bufferView": 2,
            "byteOffset": 0,
            "componentType": 5126,
            "count": mesh.normals.len(),
            "type": "VEC3",
        }),
    ];
    let mut attributes = json!({
        "POSITION": 0,
        "NORMAL": 1,
    });

    if let Some(texcoords_view) = texcoords_view {
        let view_index = buffer_views.len();
        let accessor_index = accessors.len();
        buffer_views.push(buffer_view_json(texcoords_view));
        accessors.push(json!({
            "bufferView": view_index,
            "byteOffset": 0,
            "componentType": 5126,
            "count": mesh.positions.len(),
            "type": "VEC2",
        }));
        attributes["TEXCOORD_0"] = json!(accessor_index);
    }

    let mut material_indices = HashMap::new();
    let mut materials = Vec::new();
    let mut textures = TextureSet::default();
    let mut primitives = Vec::with_capacity(groups.len());
    for (index, group) in groups.iter().enumerate() {
        let material_index = match material_indices.get(&group.name) {
            Some(&existing) => existing,
            None => {
                let material = library.material(&group.name, &mut textures)?;
                let material_index = materials.len();
                materials.push(material);
                material_indices.insert(&group.name, material_index);
                material_index
            }
        };
        let last = groups
            .get(index + 1)
            .map_or(mesh.indices.len(), |group| group.first_index);
        primitives.push(json!({
            "attributes": attributes,
            "indices": accessors.len(),
            "material": material_index,
            "mode": 4,
        }));
        accessors.push(json!({
            "bufferView": 0,
            "byteOffset": group.first_index * size_of::<u32>(),
            "componentType": 5125,
            "count": last - group.first_index,
            "type": "SCALAR",
        }));
    }
    let mut document = json!({
        "asset": { "version": "2.0", "generator": "kMark" },
        "buffers": [{ "byteLength": bin.len() }],
        "bufferViews": buffer_views,
        "accessors": accessors,
        "materials": materials,
        "meshes": [{ "primitives": primitives }],
        "nodes": [{ "mesh": 0 }],
        "scenes": [{ "nodes": [0] }],
        "scene": 0,
    });

    textures.append_to(&mut document, &mut bin)?;
    write_glb(destination_path, &mut document, &bin)
}

#[derive(Debug, Clone, Copy)]
struct BufferViewInfo {
    byte_offset: usize,
    byte_length: usize,
    target: u32,
}

fn append_u32_buffer_view(bin: &mut Vec<u8>, values: &[u32], target: u32) -> BufferViewInfo {
    align_bytes(bin, 4, 0);
    let byte_offset = bin.len();

    for value in values {
        bin.extend_from_slice(&value.to_le_bytes());
    }

    BufferViewInfo {
        byte_offset,
        byte_length: bin.len() - byte_offset,
        target,
    }
}

fn append_vec3_buffer_view(bin: &mut Vec<u8>, values: &[[f32; 3]], target: u32) -> BufferViewInfo {
    align_bytes(bin, 4, 0);
    let byte_offset = bin.len();

    for value in values {
        for component in value {
            bin.extend_from_slice(&component.to_le_bytes());
        }
    }

    BufferViewInfo {
        byte_offset,
        byte_length: bin.len() - byte_offset,
        target,
    }
}

fn append_vec2_buffer_view(bin: &mut Vec<u8>, values: &[[f32; 2]], target: u32) -> BufferViewInfo {
    align_bytes(bin, 4, 0);
    let byte_offset = bin.len();

    for value in values {
        for component in value {
            bin.extend_from_slice(&component.to_le_bytes());
        }
    }

    BufferViewInfo {
        byte_offset,
        byte_length: bin.len() - byte_offset,
        target,
    }
}

fn buffer_view_json(info: BufferViewInfo) -> Value {
    json!({
        "buffer": 0,
        "byteOffset": info.byte_offset,
        "byteLength": info.byte_length,
        "target": info.target,
    })
}

fn write_glb(destination_path: &Path, document: &mut Value, bin: &[u8]) -> Result<(), String> {
    let bytes = encode_glb(document, bin)?;
    fs::write(destination_path, bytes).map_err(|error| error.to_string())
}

/// Serialize a glTF document whose buffer views already address a single
/// merged buffer. A GLB with only a JSON chunk is also valid.
pub(crate) fn encode_glb(document: &mut Value, bin: &[u8]) -> Result<Vec<u8>, String> {
    let object = document.as_object_mut().ok_or("glTFのJSONが不正です")?;
    if bin.is_empty() {
        object.remove("buffers");
    } else {
        let mut buffer = object
            .get("buffers")
            .and_then(Value::as_array)
            .filter(|buffers| buffers.len() == 1)
            .and_then(|buffers| buffers[0].as_object())
            .cloned()
            .unwrap_or_default();
        buffer.remove("uri");
        buffer.insert("byteLength".to_owned(), json!(bin.len()));
        object.insert("buffers".to_owned(), json!([buffer]));
    }
    let mut json_chunk = serde_json::to_vec(document).map_err(|error| error.to_string())?;
    align_bytes(&mut json_chunk, 4, b' ');
    let bin_len = (bin.len() as u64).next_multiple_of(4);
    let total_len = 20 + json_chunk.len() as u64 + if bin.is_empty() { 0 } else { 8 + bin_len };
    let total_len = u32::try_from(total_len).map_err(|_| "GLBサイズが上限を超えました")?;
    let mut output = Vec::with_capacity(total_len as usize);
    output.extend_from_slice(b"glTF");
    output.extend_from_slice(&2_u32.to_le_bytes());
    output.extend_from_slice(&total_len.to_le_bytes());
    output.extend_from_slice(&(json_chunk.len() as u32).to_le_bytes());
    output.extend_from_slice(b"JSON");
    output.extend_from_slice(&json_chunk);
    if !bin.is_empty() {
        output.extend_from_slice(&(bin_len as u32).to_le_bytes());
        output.extend_from_slice(b"BIN\0");
        output.extend_from_slice(bin);
        align_bytes(&mut output, 4, 0);
    }
    Ok(output)
}

fn align_bytes(bytes: &mut Vec<u8>, alignment: usize, pad: u8) {
    while !bytes.len().is_multiple_of(alignment) {
        bytes.push(pad);
    }
}

fn collect_obj_related_paths(source_path: &Path) -> Vec<PathBuf> {
    let Ok(content) = fs::read_to_string(source_path) else {
        return Vec::new();
    };
    let mut paths = Vec::new();
    for library in obj_material_paths(source_path, &content) {
        if let Ok(textures) = obj_material::texture_paths(&library) {
            paths.extend(textures);
        }
        // Keep missing paths: deleting a used MTL or texture invalidates
        // the existing cache just as modifying it does.
        paths.push(library);
    }
    paths
}

fn obj_material_paths(source_path: &Path, content: &str) -> Vec<PathBuf> {
    let directory = source_path.parent().unwrap_or_else(|| Path::new("."));
    content
        .lines()
        .flat_map(obj_material_library_names)
        .map(|name| directory.join(name.replace('\\', "/")))
        .collect()
}

/// One mtllib declaration can refer to several material libraries. Preserve
/// quoted filenames and the common unquoted "name with spaces.mtl" form.
pub(crate) fn obj_material_library_names(line: &str) -> Vec<String> {
    let line = line.trim_start_matches('\u{feff}').trim_start();
    let Some(("mtllib", names)) = line.split_once(char::is_whitespace) else {
        return Vec::new();
    };
    let mut libraries = Vec::new();
    let mut pending = Vec::new();
    let mut quote = None;
    let separator = |c: char| {
        if matches!(c, '"' | '\'') {
            if quote == Some(c) {
                quote = None;
            } else if quote.is_none() {
                quote = Some(c);
            }
        }
        quote.is_none() && c.is_whitespace()
    };
    for token in names.split(separator).filter(|s| !s.is_empty()) {
        if token.starts_with('#') {
            break;
        }
        let name = trim_kmark_quotes(token);
        if name != token || name.to_ascii_lowercase().ends_with(".mtl") {
            pending.push(name.to_owned());
            libraries.push(pending.join(" "));
            pending.clear();
        } else {
            pending.push(token.to_owned());
        }
    }
    libraries.extend(pending);
    libraries
}

pub(crate) fn mtl_texture_reference(line: &str) -> Option<(String, String)> {
    obj_material::mtl_texture_reference(line)
}

fn collect_gltf_related_paths(source_path: &Path) -> Vec<PathBuf> {
    let Ok(content) = fs::read_to_string(source_path) else {
        return Vec::new();
    };
    let Ok(document) = serde_json::from_str::<Value>(&content) else {
        return Vec::new();
    };
    let source_directory = source_path.parent().unwrap_or_else(|| Path::new("."));
    let mut paths = Vec::new();
    let mut seen = HashSet::new();

    for uri in document
        .get("buffers")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|buffer| buffer.get("uri").and_then(Value::as_str))
        .chain(
            document
                .get("images")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter_map(|image| image.get("uri").and_then(Value::as_str)),
        )
    {
        if uri.starts_with("data:") {
            continue;
        }
        let (path, _) = split_resource_path_and_suffix(uri);
        push_unique_existing_path(&mut paths, &mut seen, source_directory.join(path));
    }

    paths
}

fn collect_fbx_related_paths(source_path: &Path) -> Vec<PathBuf> {
    let Ok(bytes) = fs::read(source_path) else {
        return Vec::new();
    };
    let text = String::from_utf8_lossy(&bytes);
    let source_directory = source_path.parent().unwrap_or_else(|| Path::new("."));
    let mut paths = Vec::new();
    let mut seen = HashSet::new();

    for token in text.split(|character: char| {
        character.is_whitespace() || matches!(character, '"' | '\'' | '\0' | ',' | ';')
    }) {
        if is_texture_path_token(token) {
            push_unique_existing_path(&mut paths, &mut seen, source_directory.join(token));
        }
    }

    paths
}

fn is_texture_path_token(token: &str) -> bool {
    let extension = Path::new(token)
        .extension()
        .and_then(OsStr::to_str)
        .map(str::to_ascii_lowercase);

    matches!(
        extension.as_deref(),
        Some("png" | "jpg" | "jpeg" | "webp" | "bmp" | "tga" | "tif" | "tiff")
    )
}

fn push_unique_existing_path(paths: &mut Vec<PathBuf>, seen: &mut HashSet<PathBuf>, path: PathBuf) {
    if path.is_file() && seen.insert(path.clone()) {
        paths.push(path);
    }
}

fn mime_type_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(OsStr::to_str)
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("bmp") => "image/bmp",
        _ => "image/png",
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::prepare_markdown_model_asset;

    fn render(source: &str, path: &std::path::Path) -> String {
        let path = path.to_str();
        kmark_core::render_markdown_preview_with_model_resolver(
            source,
            path,
            prepare_markdown_model_asset,
        )
        .pages
        .into_iter()
        .map(|page| page.html)
        .collect()
    }

    const STL: &str = "solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a\n";

    #[test]
    fn skips_code_and_models_with_effective_never() {
        let dir = create_temp_test_directory();
        fs::write(dir.join("case.stl"), STL).unwrap();
        let html = render(
            "```md\n![](case.stl)\n```\n\n<!-- k define:no 3d_convert:never -->\n<!-- k { use:no -->\n![](case.stl)\n<!-- } -->\n\n<!-- k 3d_convert:never -->\n![](case.stl)",
            &dir.join("note.md"),
        );
        assert_eq!(html.matches("kmark-model-error\"").count(), 2);
        assert_eq!(
            fs::read_dir(dir).unwrap().count(),
            1,
            "no conversion side effect"
        );
    }

    #[test]
    fn preserves_unrelated_files_and_distinguishes_source_and_transform() {
        let dir = create_temp_test_directory();
        fs::create_dir(dir.join("sub")).unwrap();
        fs::write(dir.join("case.stl"), STL).unwrap();
        fs::write(dir.join("sub/case.stl"), STL).unwrap();
        let unrelated = dir.join("case_converted.glb");
        fs::write(&unrelated, "unrelated").unwrap();
        let html = render(
            "<!-- k 3d_convert_scale:2 -->\n![](case.stl)\n\n![](case.stl)\n\n![](sub/case.stl)\n\n![](case.stl)",
            &dir.join("note.md"),
        );
        assert_eq!(fs::read(unrelated).unwrap(), b"unrelated");
        let urls: Vec<_> = html
            .split("data-kmark-model-display-src=\"")
            .skip(1)
            .map(|attr| attr.split_once('"').unwrap().0)
            .collect();
        assert_eq!(urls.len(), 4);
        assert_ne!(urls[0], urls[1]);
        assert_ne!(urls[1], urls[2]);
        assert_eq!(urls[1], urls[3]);
    }

    fn glb_document(bytes: &[u8]) -> serde_json::Value {
        let length = u32::from_le_bytes(bytes[12..16].try_into().unwrap()) as usize;
        assert_eq!(
            u32::from_le_bytes(bytes[8..12].try_into().unwrap()) as usize,
            bytes.len()
        );
        serde_json::from_slice(&bytes[20..20 + length]).unwrap()
    }

    #[test]
    fn obj_material_groups_share_geometry_and_use_the_same_conversion_for_export() {
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("model.obj");
        let note = dir.path().join("note.md");
        fs::write(
            &source,
            concat!(
                "mtllib \"paint set.mtl\" glass.mtl\n",
                "v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\n",
                "vt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\n",
                "usemtl red paint\nf 1/1 2/2 3/3 4/4\n",
                "usemtl glass\nf 1/1 2/2 3/3\n",
                "usemtl red paint\nf -4/-4 -2/-2 -1/-1 # indexed\n",
            ),
        )
        .unwrap();
        fs::write(
            dir.path().join("paint set.mtl"),
            "newmtl red paint\nKd 1 0 0\nKs 1 1 1\nNs 300\n",
        )
        .unwrap();
        fs::write(
            dir.path().join("glass.mtl"),
            "newmtl glass\nKd 0 0 1\nd 0.5\n",
        )
        .unwrap();
        // Legacy single-material output must never win over the new conversion.
        fs::write(
            dir.path().join("model_converted.glb"),
            b"glTF\x02\0\0\0\x0c\0\0\0",
        )
        .unwrap();
        let request =
            super::ModelReference::from_conversion_parameters("model.obj", "3d_convert_scale:2")
                .unwrap();
        let preview = prepare_markdown_model_asset(note.to_str(), &request).unwrap();
        let output = preview.display_destination_url.as_ref().unwrap();
        let html = render("<!-- kmark 3d(convert(scale:2)) -->\n![](model.obj)", &note);
        assert!(html.contains(output));
        let bytes = fs::read(dir.path().join(output)).unwrap();
        let document = glb_document(&bytes);
        assert_eq!(document["materials"].as_array().unwrap().len(), 2);
        assert_eq!(document["materials"][1]["alphaMode"], "BLEND");
        let primitives = document["meshes"][0]["primitives"].as_array().unwrap();
        assert_eq!(primitives.len(), 3);
        for (index, (material, offset, count)) in
            [(0, 0, 6), (1, 24, 3), (0, 36, 3)].into_iter().enumerate()
        {
            let primitive = &primitives[index];
            assert_eq!(primitive["material"], material);
            let accessor = &document["accessors"][primitive["indices"].as_u64().unwrap() as usize];
            assert_eq!(accessor["byteOffset"], offset);
            assert_eq!(accessor["count"], count);
            assert_eq!(primitive["attributes"]["TEXCOORD_0"], 2);
        }
        let target = dir.path().join("portable.glb");
        super::convert_portable_model(&source, &target, "obj", &request.options).unwrap();
        assert_eq!(bytes, fs::read(&target).unwrap());
        fs::remove_file(dir.path().join("glass.mtl")).unwrap();
        let stale = prepare_markdown_model_asset(note.to_str(), &request).unwrap();
        assert!(stale.error.is_some());
        assert_eq!(bytes, fs::read(dir.path().join(output)).unwrap());
    }

    #[test]
    fn obj_sources_with_the_same_stem_have_independent_caches() {
        let dir = tempfile::tempdir().unwrap();
        for name in ["a", "b"] {
            fs::create_dir(dir.path().join(name)).unwrap();
            fs::write(
                dir.path().join(name).join("same.obj"),
                "v 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl Default\nf 1 2 3\n",
            )
            .unwrap();
        }
        let html = render(
            "![](a/same.obj)\n![](b/same.obj)",
            &dir.path().join("note.md"),
        );
        let urls: Vec<_> = html
            .split("data-kmark-model-display-src=\"")
            .skip(1)
            .map(|attr| attr.split_once('"').unwrap().0)
            .collect();
        assert_eq!(urls.len(), 2);
        assert_ne!(urls[0], urls[1]);
    }

    #[test]
    fn converts_ascii_stl_next_to_markdown() {
        let sandbox = create_temp_test_directory();
        let markdown = sandbox.join("note.md");
        let stl = sandbox.join("case.stl");
        fs::write(&markdown, "# note").expect("write markdown");
        fs::write(
            &stl,
            "solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a\n",
        )
        .expect("write stl");

        let html = render("![](./case.stl)", &markdown);
        assert!(html.contains("kmark-cache/models/"));
        let directory = sandbox.join("kmark-cache/models");
        let file = fs::read_dir(directory)
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        assert!(super::is_valid_glb(&file));
        assert_eq!(render("![](./case.stl)", &markdown), html);
    }

    #[test]
    fn invalidates_changed_source_or_dependency_without_replacing_an_unrelated_file() {
        let dir = create_temp_test_directory();
        let markdown = dir.join("note.md");
        let stl = dir.join("case.stl");
        fs::write(&stl, STL).unwrap();
        let original = render("![](case.stl)", &markdown);
        let cache = dir.join("kmark-cache/models");
        let file = fs::read_dir(&cache)
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        let invalid = b"glTF\x02\0\0\0\x20\0\0\0\x0c\0\0\0JSON";
        fs::write(&file, invalid).unwrap();
        let failed = render("<!-- k 3d_convert:force -->\n![](case.stl)", &markdown);
        assert!(failed.contains("kmark-model-error"));
        assert_eq!(fs::read(file).unwrap(), invalid);
        fs::write(stl, STL.replace("vertex 1", "vertex 10")).unwrap();
        let updated = render("![](case.stl)", &markdown);
        assert!(updated.contains("kmark-model-viewer"));
        assert_ne!(original, updated);

        fs::write(
            dir.join("mesh.gltf"),
            r#"{"asset":{"version":"2.0"},"buffers":[{"uri":"mesh.bin","byteLength":4}]}"#,
        )
        .unwrap();
        fs::write(dir.join("mesh.bin"), [0; 4]).unwrap();
        let first = render("![](mesh.gltf)", &markdown);
        fs::write(dir.join("mesh.bin"), [1; 8]).unwrap();
        let second = render("![](mesh.gltf)", &markdown);
        assert!(first.contains("kmark-model-viewer") && second.contains("kmark-model-viewer"));
        assert_ne!(first, second);
    }

    #[test]
    fn concurrent_conversions_only_publish_complete_files() {
        let dir = create_temp_test_directory();
        let markdown = dir.join("note.md");
        fs::write(dir.join("case.stl"), STL).unwrap();
        std::thread::scope(|scope| {
            let handles: Vec<_> = (0..4)
                .map(|_| {
                    scope.spawn(|| render("<!-- k 3d_convert:force -->\n![](case.stl)", &markdown))
                })
                .collect();
            for handle in handles {
                let html = handle.join().unwrap();
                assert!(html.contains("kmark-model-viewer"), "{html}");
            }
        });
        let files: Vec<_> = fs::read_dir(dir.join("kmark-cache/models"))
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .collect();
        assert_eq!(files.len(), 1);
        assert!(super::is_valid_glb(&files[0]));
    }

    #[test]
    fn default_transform_preserves_z_as_vertical_axis() {
        let mut mesh = test_mesh_with_position_and_normal([1.0, 2.0, 3.0], [0.0, 0.0, 1.0]);
        let options = super::ModelConvertOptions {
            center: false,
            ..super::ModelConvertOptions::default()
        };

        super::apply_model_transform(&mut mesh, &options);

        assert_eq!(mesh.positions[0], [1.0, 2.0, 3.0]);
        assert_eq!(mesh.normals[0], [0.0, 0.0, 1.0]);
    }

    #[test]
    fn y_up_transform_maps_input_y_axis_to_output_z_axis() {
        let mut mesh = test_mesh_with_position_and_normal([0.0, 2.0, 0.0], [0.0, 1.0, 0.0]);
        let options = super::ModelConvertOptions {
            center: false,
            up: super::ModelUpAxis::Y,
            ..super::ModelConvertOptions::default()
        };

        super::apply_model_transform(&mut mesh, &options);

        assert_eq!(mesh.positions[0], [0.0, 0.0, 2.0]);
        assert_eq!(mesh.normals[0], [0.0, 0.0, 1.0]);
    }

    fn test_mesh_with_position_and_normal(position: [f32; 3], normal: [f32; 3]) -> super::MeshData {
        super::MeshData {
            positions: vec![position],
            normals: vec![normal],
            texcoords: None,
            indices: vec![0],
        }
    }

    fn create_temp_test_directory() -> std::path::PathBuf {
        let suffix = rand::random::<u128>();
        let directory = std::env::temp_dir().join(format!("kmark-model-asset-test-{suffix}"));
        fs::create_dir_all(&directory).expect("create temp directory");
        directory
    }
}
