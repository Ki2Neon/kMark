use std::{collections::HashMap, ops::Range};

use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

use crate::usecase::prepare_markdown_model_assets::encode_glb;

/// Repack both text glTF and binary glTF. A GLB can itself reference additional
/// buffers and textures, so its file extension cannot imply self-containment.
pub(super) fn package_gltf(
    bytes: &[u8],
    load: &mut impl FnMut(&str) -> Result<(Vec<u8>, String), String>,
) -> Result<Vec<u8>, String> {
    let (json_bytes, internal_bin) = read_chunks(bytes)?;
    let mut document: Value = serde_json::from_slice(json_bytes)
        .map_err(|error| format!("glTF JSON が不正です ({error})"))?;
    if document.pointer("/asset/version").and_then(Value::as_str) != Some("2.0") {
        return Err("glTF 2.0 形式が必要です".to_owned());
    }
    check_decoders(&document)?;
    let root = document.as_object_mut().ok_or("glTF JSON が不正です")?;
    let mut views = take_array(root, "bufferViews")?;
    let mut images = take_array(root, "images")?;
    let mut bin = BinaryChunk::default();
    let mut ranges = Vec::new();

    for (index, buffer) in take_array(root, "buffers")?.into_iter().enumerate() {
        let length = integer(&buffer["byteLength"])?;
        let external;
        let data = match buffer.get("uri") {
            Some(Value::String(uri)) => {
                external = load(uri)?.0;
                external.as_slice()
            }
            None if index == 0 => internal_bin.ok_or("glTF のバイナリデータがありません")?,
            _ => return Err("glTF のバッファ参照が不正です".to_owned()),
        };
        let bytes = data
            .get(..length)
            .ok_or("glTF のバッファが途中で切れています")?;
        ranges.push(bin.append(bytes)?);
    }

    for view in &mut views {
        let range = ranges
            .get(integer(&view["buffer"])?)
            .ok_or("glTF のバッファ番号が不正です")?;
        let offset = view
            .get("byteOffset")
            .map(integer)
            .transpose()?
            .unwrap_or(0);
        let length = integer(&view["byteLength"])?;
        if offset > range.len() || length > range.len() - offset {
            return Err("glTF の参照範囲がバッファを超えています".to_owned());
        }
        view["buffer"] = json!(0);
        view["byteOffset"] = json!(range.start + offset);
    }

    let source_view_count = views.len();
    for image in &mut images {
        let fields = image.as_object_mut().ok_or("glTF の画像情報が不正です")?;
        if let Some(uri) = fields.remove("uri") {
            let (data, mime) = load(uri.as_str().ok_or("glTF の画像参照が不正です")?)?;
            if data.is_empty() {
                return Err("glTF の画像が空です".to_owned());
            }
            if mime.starts_with("image/") {
                fields.insert("mimeType".to_owned(), Value::String(mime));
            }
            let offset = bin.append(&data)?.start;
            fields.insert("bufferView".to_owned(), json!(views.len()));
            views.push(json!({ "buffer": 0, "byteOffset": offset, "byteLength": data.len() }));
        } else if integer(&image["bufferView"])? >= source_view_count {
            return Err("glTF の画像の参照範囲が不正です".to_owned());
        }
        if !image["mimeType"]
            .as_str()
            .is_some_and(|mime| mime.starts_with("image/"))
        {
            return Err("glTF の画像形式を特定できません".to_owned());
        }
    }
    if !views.is_empty() {
        root.insert("bufferViews".to_owned(), Value::Array(views));
    }
    if !images.is_empty() {
        root.insert("images".to_owned(), Value::Array(images));
    }
    encode_glb(&mut document, &bin.bytes)
}

fn read_chunks(bytes: &[u8]) -> Result<(&[u8], Option<&[u8]>), String> {
    if !bytes.starts_with(b"glTF") {
        return Ok((bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes), None));
    }
    let header = bytes.get(..12).ok_or("GLB のヘッダーが不正です")?;
    let declared_length = u32::from_le_bytes(header[8..12].try_into().unwrap()) as usize;
    if header[4..8] != 2u32.to_le_bytes() || declared_length != bytes.len() {
        return Err("GLB のバージョンまたはサイズが不正です".to_owned());
    }
    let mut rest = &bytes[12..];
    let mut json = None;
    let mut binary = None;
    while !rest.is_empty() {
        let header = rest.get(..8).ok_or("GLB のチャンクが途中で切れています")?;
        let size = u32::from_le_bytes(header[..4].try_into().unwrap()) as usize;
        let (chunk, tail) = rest[8..]
            .split_at_checked(size)
            .ok_or("GLB のチャンク長が不正です")?;
        match &header[4..] {
            b"JSON" if json.is_none() => json = Some(chunk),
            b"BIN\0" if binary.is_none() && json.is_some() => binary = Some(chunk),
            b"JSON" | b"BIN\0" => return Err("GLB のチャンク構成が不正です".to_owned()),
            _ => {} // Unknown extension chunks have no role in the browser viewer.
        }
        rest = tail;
    }
    Ok((json.ok_or("GLB に JSON がありません")?, binary))
}

fn integer(value: &Value) -> Result<usize, String> {
    value
        .as_u64()
        .and_then(|number| usize::try_from(number).ok())
        .ok_or_else(|| "glTF のサイズまたは参照番号が不正です".to_owned())
}

fn take_array(root: &mut Map<String, Value>, key: &str) -> Result<Vec<Value>, String> {
    match root.remove(key) {
        Some(Value::Array(values)) => Ok(values),
        None => Ok(Vec::new()),
        _ => Err(format!("glTF の {key} が不正です")),
    }
}

/// Distinct texture entries can share bytes but have different samplers or names.
#[derive(Default)]
struct BinaryChunk {
    bytes: Vec<u8>,
    ranges: HashMap<[u8; 32], Range<usize>>,
}

impl BinaryChunk {
    fn append(&mut self, data: &[u8]) -> Result<Range<usize>, String> {
        let digest = Sha256::digest(data).into();
        if let Some(range) = self.ranges.get(&digest) {
            return Ok(range.clone());
        }
        let offset = self.bytes.len().next_multiple_of(4);
        if offset as u64 + data.len() as u64 > u32::MAX as u64 {
            return Err("GLB サイズが上限を超えました".to_owned());
        }
        self.bytes.resize(offset, 0);
        self.bytes.extend_from_slice(data);
        let range = offset..self.bytes.len();
        self.ranges.insert(digest, range.clone());
        Ok(range)
    }
}

fn check_decoders(document: &Value) -> Result<(), String> {
    for extension in document["extensionsRequired"]
        .as_array()
        .into_iter()
        .flatten()
    {
        if let Some(
            name @ ("KHR_draco_mesh_compression"
            | "EXT_meshopt_compression"
            | "KHR_meshopt_compression"
            | "KHR_texture_basisu"),
        ) = extension.as_str()
        {
            return Err(format!("3D ビューアーが圧縮形式 {name} に対応していません"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merges_external_and_inline_buffers_before_textures_and_retains_offsets() {
        let source = json!({
            "asset": {"version": "2.0"},
            "buffers": [
                {"uri": "mesh.bin", "byteLength": 3},
                {"uri": "data:application/octet-stream;base64,BAU=", "byteLength": 2}
            ],
            "bufferViews": [
                {"buffer": 0, "byteLength": 3},
                {"buffer": 1, "byteOffset": 1, "byteLength": 1}
            ],
            "images": [{"uri": "sub/image.png", "name": "Diffuse"}]
        });
        let packed = package_gltf(source.to_string().as_bytes(), &mut |uri| match uri {
            "mesh.bin" => Ok((vec![1, 2, 3], String::new())),
            "data:application/octet-stream;base64,BAU=" => Ok((vec![4, 5], String::new())),
            "sub/image.png" => Ok((vec![6, 7, 8], "image/png".to_owned())),
            _ => panic!("unexpected dependency {uri}"),
        })
        .unwrap();
        let (json, bin) = read_chunks(&packed).unwrap();
        let document: Value = serde_json::from_slice(json).unwrap();
        assert_eq!(document["buffers"], json!([{"byteLength":11}]));
        assert_eq!(
            document["bufferViews"][1],
            json!({"buffer":0,"byteOffset":5,"byteLength":1})
        );
        assert_eq!(
            document["bufferViews"][2],
            json!({"buffer":0,"byteOffset":8,"byteLength":3})
        );
        assert_eq!(
            document["images"][0],
            json!({"bufferView":2,"mimeType":"image/png","name":"Diffuse"})
        );
        assert_eq!(bin.unwrap(), &[1, 2, 3, 0, 4, 5, 0, 0, 6, 7, 8, 0]);
        let result = package_gltf(&packed, &mut |_| {
            panic!("repacked asset has external references")
        })
        .unwrap();
        assert_eq!(result, packed);
    }

    #[test]
    fn glb_can_reference_an_external_image_even_without_existing_views() {
        let source = encode_glb(
            &mut json!({
                "asset": {"version":"2.0"},
                "images":[
                    {"uri":"https://example.com/tex.webp"},
                    {"uri":"copy.webp"}
                ]
            }),
            &[1, 2],
        )
        .unwrap();
        let result = package_gltf(&source, &mut |uri| {
            assert!(matches!(uri, "https://example.com/tex.webp" | "copy.webp"));
            Ok((vec![10, 20], "image/webp".into()))
        })
        .unwrap();
        let (json, bin) = read_chunks(&result).unwrap();
        let document: Value = serde_json::from_slice(json).unwrap();
        assert_eq!(
            document["images"],
            json!([{"bufferView":0,"mimeType":"image/webp"},{"bufferView":1,"mimeType":"image/webp"}])
        );
        assert_eq!(document["bufferViews"][0], document["bufferViews"][1]);
        assert_eq!(bin.unwrap(), &[1, 2, 0, 0, 10, 20, 0, 0]);
    }

    #[test]
    fn rejects_truncated_resources_and_unsupported_decoders() {
        let broken = br#"{"asset":{"version":"2.0"},"buffers":[{"uri":"a.bin","byteLength":3}]}"#;
        assert!(package_gltf(broken, &mut |_| Ok((vec![1, 2], String::new()))).is_err());
        assert!(package_gltf(b"glTF", &mut |_| unreachable!()).is_err());
        let compressed =
            br#"{"asset":{"version":"2.0"},"extensionsRequired":["KHR_draco_mesh_compression"]}"#;
        assert!(package_gltf(compressed, &mut |_| unreachable!())
            .unwrap_err()
            .contains("KHR_draco"));
    }
}
