//! Resolve Wavefront material paths relative to their MTL, then embed the textures
//! in GLB buffer views. The viewer never needs to resolve an OBJ or MTL path.
use std::{
    collections::{BTreeSet, HashMap},
    fs,
    io::Cursor,
    path::{Path, PathBuf},
};

use image::{imageops::FilterType, DynamicImage, ImageFormat, Pixel, Rgba, RgbaImage};
use serde_json::{json, Value};

use super::{align_bytes, parse_f32, trim_kmark_quotes};

#[derive(Default)]
pub(super) struct MaterialLibrary(HashMap<String, Material>);

#[derive(Default)]
struct Material {
    diffuse: Option<[f32; 3]>,
    specular: Option<[f32; 3]>,
    shininess: Option<f32>,
    opacity: Option<f32>,
    maps: HashMap<String, TextureMap>,
}

struct TextureMap {
    path: PathBuf,
    bump_factor: f32,
    channel: Option<char>,
}

fn split_word(text: &str) -> (&str, &str) {
    let text = text.trim_start();
    let end = text.find(char::is_whitespace).unwrap_or(text.len());
    (&text[..end], text[end..].trim_start())
}

pub(super) fn clean_line(line: &str) -> &str {
    let line = line.trim_start_matches('\u{feff}');
    if !line.contains('#') {
        return line.trim_end();
    }
    let mut quote = None;
    for (index, ch) in line.char_indices() {
        match ch {
            '"' | '\'' if quote == Some(ch) => quote = None,
            '"' | '\'' if quote.is_none() && line[..index].ends_with(char::is_whitespace) => {
                quote = Some(ch)
            }
            '#' if quote.is_none()
                && (index == 0 || line[..index].ends_with(char::is_whitespace)) =>
            {
                return line[..index].trim_end()
            }
            _ => {}
        }
    }
    line.trim_end()
}

/// Both staging and local conversion use this grammar. Keep all options intact
/// when replacing a remote path with the corresponding staged filename.
pub(super) fn mtl_texture_reference(line: &str) -> Option<(String, String)> {
    let line = clean_line(line);
    let (key, mut rest) = split_word(line);
    if !matches!(
        key.to_ascii_lowercase().as_str(),
        "map_kd" | "map_ks" | "map_ns" | "map_d" | "map_bump" | "bump" | "norm"
    ) {
        return None;
    }
    while rest.starts_with('-') {
        let (option, args) = split_word(rest);
        rest = match option {
            "-s" | "-o" | "-t" => {
                let mut tail = args;
                for _ in 0..3 {
                    let (number, next) = split_word(tail);
                    if number.parse::<f32>().is_err() {
                        break;
                    }
                    tail = next;
                }
                tail
            }
            "-mm" => split_word(split_word(args).1).1,
            "-bm" | "-imfchan" | "-clamp" | "-blendu" | "-blendv" | "-boost" | "-cc"
            | "-texres" | "-type" | "-colorspace" => split_word(args).1,
            _ => break,
        };
    }
    let path = trim_kmark_quotes(rest);
    (!path.is_empty()).then(|| (line[..line.len() - rest.len()].to_owned(), path.to_owned()))
}

fn parse_color(value: &str) -> Result<[f32; 3], String> {
    let mut components = value.split_whitespace();
    let red = components.next().unwrap_or_default();
    let green = components.next().unwrap_or(red);
    let blue = components.next().unwrap_or(red);
    Ok([
        parse_f32(red, "MTL RGB")?.clamp(0.0, 1.0),
        parse_f32(green, "MTL RGB")?.clamp(0.0, 1.0),
        parse_f32(blue, "MTL RGB")?.clamp(0.0, 1.0),
    ])
}

pub(super) fn load_libraries(paths: &[PathBuf]) -> Result<MaterialLibrary, String> {
    let mut library = MaterialLibrary::default();
    for path in paths {
        let contents =
            fs::read_to_string(path).map_err(|error| format!("{}: {error}", path.display()))?;
        let directory = path.parent().unwrap_or_else(|| Path::new("."));
        let mut material = None;
        for line in contents.lines() {
            let (keyword, value) = split_word(clean_line(line));
            let keyword = keyword.to_ascii_lowercase();
            if keyword == "newmtl" {
                let name = trim_kmark_quotes(value).to_owned();
                let entry = library.0.entry(name).or_default();
                *entry = Material::default();
                material = Some(entry);
                continue;
            }
            let Some(current) = material.as_deref_mut() else {
                continue;
            };
            match keyword.as_str() {
                "kd" => current.diffuse = Some(parse_color(value)?),
                "ks" => current.specular = Some(parse_color(value)?),
                "ns" => current.shininess = Some(parse_f32(value, "MTL Ns")?.max(0.0)),
                "d" => {
                    current.opacity = Some(
                        parse_f32(value.trim_start_matches("-halo").trim(), "MTL d")?
                            .clamp(0.0, 1.0),
                    )
                }
                "tr" => current.opacity = Some(1.0 - parse_f32(value, "MTL Tr")?.clamp(0.0, 1.0)),
                _ => {
                    if let Some((prefix, name)) = mtl_texture_reference(line) {
                        let mut map = TextureMap {
                            path: directory.join(name.replace('\\', "/")),
                            bump_factor: 1.0,
                            channel: None,
                        };
                        let mut options = prefix.split_whitespace();
                        while let Some(option) = options.next() {
                            match option {
                                "-bm" => {
                                    map.bump_factor =
                                        parse_f32(options.next().unwrap_or_default(), "MTL -bm")?
                                }
                                "-imfchan" => {
                                    map.channel =
                                        options.next().and_then(|name| name.chars().next())
                                }
                                _ => {}
                            }
                        }
                        let key = if keyword == "map_bump" {
                            "bump".to_owned()
                        } else {
                            keyword
                        };
                        current.maps.insert(key, map);
                    }
                }
            }
        }
    }
    Ok(library)
}

pub(super) fn texture_paths(path: &Path) -> Result<Vec<PathBuf>, String> {
    let contents =
        fs::read_to_string(path).map_err(|error| format!("{}: {error}", path.display()))?;
    let directory = path.parent().unwrap_or_else(|| Path::new("."));
    let paths: BTreeSet<_> = contents
        .lines()
        .filter_map(mtl_texture_reference)
        .map(|(_, name)| directory.join(name.replace('\\', "/")))
        .collect();
    Ok(paths.into_iter().collect())
}

// Match Phong's highlight width to a microfacet roughness, including map_Ns.
fn roughness(exponent: f32) -> f32 {
    (2.0 / (exponent + 2.0)).sqrt()
}

impl MaterialLibrary {
    pub(super) fn material(&self, name: &str, textures: &mut TextureSet) -> Result<Value, String> {
        let default = Material::default();
        let material = if name.is_empty() {
            &default
        } else {
            self.0
                .get(name)
                .ok_or_else(|| format!("MTLに材質「{name}」がありません"))?
        };
        let diffuse_map = material.maps.get("map_kd");
        let alpha_map = material.maps.get("map_d");
        let [red, green, blue] = material.diffuse.unwrap_or(if diffuse_map.is_some() {
            [1.0; 3]
        } else {
            [0.8; 3]
        });
        let opacity = material.opacity.unwrap_or(1.0);
        let mut pbr = json!({
            "baseColorFactor": [red, green, blue, opacity],
            "metallicFactor": 0.0,
            "roughnessFactor": material.shininess.map(roughness).unwrap_or(0.6),
        });
        let mut blend = opacity < 1.0;
        if let Some(mask) = alpha_map {
            let key = TextureKey::Alpha(
                diffuse_map.map(|map| map.path.clone()),
                mask.path.clone(),
                mask.channel,
            );
            let index = textures.embed(key)?;
            pbr["baseColorTexture"] = json!({ "index": index });
            blend = true;
        } else if let Some(map) = diffuse_map {
            let index = textures.embed(TextureKey::Source(map.path.clone()))?;
            pbr["baseColorTexture"] = json!({ "index": index });
            blend |= textures.images[index].has_alpha;
        }
        if let Some(map) = material.maps.get("map_ns") {
            let exponent = material.shininess.unwrap_or(1000.0);
            let index = textures.embed(TextureKey::Gloss(
                map.path.clone(),
                map.channel,
                exponent.to_bits(),
            ))?;
            pbr["metallicRoughnessTexture"] = json!({ "index": index });
            pbr["roughnessFactor"] = json!(1.0);
        }
        let mut result = json!({ "pbrMetallicRoughness": pbr });
        if blend {
            result["alphaMode"] = json!("BLEND");
        }
        if material.specular.is_some() || material.maps.contains_key("map_ks") {
            let mut specular =
                json!({ "specularColorFactor": material.specular.unwrap_or([1.0; 3]) });
            if let Some(map) = material.maps.get("map_ks") {
                let index = textures.embed(TextureKey::Source(map.path.clone()))?;
                specular["specularColorTexture"] = json!({ "index": index });
            }
            result["extensions"]["KHR_materials_specular"] = specular;
            textures.extensions.insert("KHR_materials_specular");
        }
        if let Some(map) = material.maps.get("bump") {
            let index = textures.embed(TextureKey::Source(map.path.clone()))?;
            result["extensions"]["EXT_materials_bump"] = json!({
                "bumpTexture": { "index": index },
                "bumpFactor": map.bump_factor,
            });
            textures.extensions.insert("EXT_materials_bump");
        }
        if let Some(map) = material.maps.get("norm") {
            let index = textures.embed(TextureKey::Source(map.path.clone()))?;
            result["normalTexture"] = json!({ "index": index });
        }
        Ok(result)
    }
}

#[derive(Hash, Eq, PartialEq)]
enum TextureKey {
    Source(PathBuf),
    Alpha(Option<PathBuf>, PathBuf, Option<char>),
    Gloss(PathBuf, Option<char>, u32),
}

struct EmbeddedImage {
    bytes: Vec<u8>,
    mime_type: &'static str,
    has_alpha: bool,
}

#[derive(Default)]
pub(super) struct TextureSet {
    indices: HashMap<TextureKey, usize>,
    images: Vec<EmbeddedImage>,
    extensions: BTreeSet<&'static str>,
}

impl TextureSet {
    fn embed(&mut self, key: TextureKey) -> Result<usize, String> {
        if let Some(index) = self.indices.get(&key) {
            return Ok(*index);
        }
        let image = match &key {
            TextureKey::Source(path) => {
                let bytes =
                    fs::read(path).map_err(|error| format!("{}: {error}", path.display()))?;
                let format = image::guess_format(&bytes)
                    .or_else(|_| ImageFormat::from_path(path))
                    .map_err(|error| format!("{}: {error}", path.display()))?;
                let decoded = image::load_from_memory_with_format(&bytes, format)
                    .map_err(|error| format!("{}: {error}", path.display()))?;
                match format {
                    ImageFormat::Png | ImageFormat::Jpeg => EmbeddedImage {
                        bytes,
                        mime_type: format.to_mime_type(),
                        has_alpha: decoded.color().has_alpha()
                            && decoded.into_rgba8().pixels().any(|pixel| pixel[3] != 255),
                    },
                    _ => encode_png(decoded.into_rgba8())?,
                }
            }
            TextureKey::Alpha(color_path, mask_path, channel) => {
                let mask = decode_image(mask_path)?;
                let mut color = match color_path {
                    Some(path) => {
                        let image = decode_image(path)?;
                        if u64::from(image.width()) * u64::from(image.height())
                            < u64::from(mask.width()) * u64::from(mask.height())
                        {
                            image
                                .resize_exact(mask.width(), mask.height(), FilterType::Triangle)
                                .into_rgba8()
                        } else {
                            image.into_rgba8()
                        }
                    }
                    None => RgbaImage::from_pixel(mask.width(), mask.height(), Rgba([255; 4])),
                };
                let mask = if color.dimensions() == (mask.width(), mask.height()) {
                    mask.into_rgba8()
                } else {
                    mask.resize_exact(color.width(), color.height(), FilterType::Triangle)
                        .into_rgba8()
                };
                for (pixel, alpha) in color.pixels_mut().zip(mask.pixels()) {
                    pixel[3] = ((pixel[3] as u16 * channel_value(alpha, *channel) as u16 + 127)
                        / 255) as u8;
                }
                encode_png(color)?
            }
            TextureKey::Gloss(path, channel, bits) => {
                let exponent = f32::from_bits(*bits);
                let mut image = decode_image(path)?.into_rgba8();
                for pixel in image.pixels_mut() {
                    let value = exponent * (channel_value(pixel, *channel) as f32 / 255.0);
                    // glTF stores roughness in green and metallic in blue.
                    *pixel = Rgba([255, (roughness(value) * 255.0).round() as u8, 0, 255]);
                }
                encode_png(image)?
            }
        };
        let index = self.images.len();
        self.images.push(image);
        self.indices.insert(key, index);
        Ok(index)
    }

    pub(super) fn append_to(self, document: &mut Value, bin: &mut Vec<u8>) -> Result<(), String> {
        if !self.extensions.is_empty() {
            document["extensionsUsed"] = json!(self.extensions);
        }
        if self.images.is_empty() {
            return Ok(());
        }
        let views = document["bufferViews"]
            .as_array_mut()
            .ok_or("GLBのbufferViewsがありません")?;
        let mut images = Vec::new();
        let mut textures = Vec::new();
        for image in self.images {
            align_bytes(bin, 4, 0);
            images.push(json!({"bufferView": views.len(), "mimeType": image.mime_type}));
            textures.push(json!({"source": textures.len()}));
            views.push(
                json!({ "buffer": 0, "byteOffset": bin.len(), "byteLength": image.bytes.len() }),
            );
            bin.extend_from_slice(&image.bytes);
        }
        document["images"] = json!(images);
        document["textures"] = json!(textures);
        Ok(())
    }
}

fn decode_image(path: &Path) -> Result<DynamicImage, String> {
    image::ImageReader::open(path)
        .and_then(|reader| reader.with_guessed_format())
        .map_err(|error| format!("{}: {error}", path.display()))?
        .decode()
        .map_err(|error| format!("{}: {error}", path.display()))
}

fn channel_value(pixel: &Rgba<u8>, channel: Option<char>) -> u8 {
    match channel {
        Some('r') => pixel[0],
        Some('g') => pixel[1],
        Some('b') => pixel[2],
        Some('m') => pixel[3],
        _ => pixel.to_luma()[0],
    }
}

fn encode_png(image: RgbaImage) -> Result<EmbeddedImage, String> {
    let mut bytes = Cursor::new(Vec::new());
    image
        .write_to(&mut bytes, ImageFormat::Png)
        .map_err(|error| error.to_string())?;
    Ok(EmbeddedImage {
        bytes: bytes.into_inner(),
        mime_type: "image/png",
        has_alpha: image.pixels().any(|pixel| pixel[3] < 255),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn staging_preserves_options_and_unquotes_texture_paths() {
        assert_eq!(
            mtl_texture_reference("  map_Bump -bm 0.5 -s 1 1 1 \"figures/a #2.png\" # comment"),
            Some((
                "  map_Bump -bm 0.5 -s 1 1 1 ".to_owned(),
                "figures/a #2.png".to_owned()
            ))
        );
        assert_eq!(
            mtl_texture_reference("map_d -imfchan g silk mask.png"),
            Some(("map_d -imfchan g ".to_owned(), "silk mask.png".to_owned()))
        );
        assert_eq!(mtl_texture_reference("newmtl plain"), None);
    }

    #[test]
    fn combines_alpha_with_color_and_embeds_specular_gloss_and_bump_once() {
        let dir = tempfile::tempdir().unwrap();
        let color = dir.path().join("sample.png");
        let mask = dir.path().join("alpha map.png");
        let library = dir.path().join("material.mtl");
        RgbaImage::from_pixel(2, 1, Rgba([125, 75, 25, 128]))
            .save(&color)
            .unwrap();
        RgbaImage::from_pixel(1, 1, Rgba([255, 128, 255, 255]))
            .save(&mask)
            .unwrap();
        fs::write(
            &library,
            "newmtl silk\nKd 1 0.5 0.25\nTr 0.25\nKs 1 0 0\nNs 98\n\
            map_Kd sample.png\nmap_d -imfchan g alpha map.png\nmap_Ks sample.png\n\
            map_Ns -imfchan r alpha map.png\nbump -bm 0.25 sample.png\n",
        )
        .unwrap();

        let paths = texture_paths(&library).unwrap();
        assert_eq!(paths, vec![mask, color]);
        let library = load_libraries(&[library]).unwrap();
        let mut textures = TextureSet::default();
        let silk = library.material("silk", &mut textures).unwrap();
        assert_eq!(silk["alphaMode"], "BLEND");
        assert_eq!(
            silk["pbrMetallicRoughness"]["baseColorFactor"],
            json!([1.0, 0.5, 0.25, 0.75])
        );
        assert_eq!(
            silk["extensions"]["KHR_materials_specular"]["specularColorFactor"],
            json!([1.0, 0.0, 0.0])
        );
        assert_eq!(silk["extensions"]["EXT_materials_bump"]["bumpFactor"], 0.25);
        assert_eq!(
            silk["extensions"]["KHR_materials_specular"]["specularColorTexture"],
            silk["extensions"]["EXT_materials_bump"]["bumpTexture"]
        );
        let mut document = json!({"bufferViews": []});
        let mut bin = vec![0];
        textures.append_to(&mut document, &mut bin).unwrap();
        assert_eq!(document["textures"].as_array().unwrap().len(), 3);
        assert_eq!(
            document["extensionsUsed"],
            json!(["EXT_materials_bump", "KHR_materials_specular"])
        );
        let read = |key: &str| {
            let index = silk["pbrMetallicRoughness"][key]["index"].as_u64().unwrap() as usize;
            let view = &document["bufferViews"][index];
            let start = view["byteOffset"].as_u64().unwrap() as usize;
            let end = start + view["byteLength"].as_u64().unwrap() as usize;
            assert_eq!(start % 4, 0);
            image::load_from_memory(&bin[start..end])
                .unwrap()
                .into_rgba8()
        };
        assert_eq!(
            read("baseColorTexture").get_pixel(1, 0).0,
            [125, 75, 25, 64]
        );
        assert_eq!(
            read("metallicRoughnessTexture").get_pixel(0, 0).0,
            [255, 36, 0, 255]
        );
    }
}
