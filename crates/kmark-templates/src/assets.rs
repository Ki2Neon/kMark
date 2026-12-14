//! Markdown media references are resolved relative to one document. Never scan
//! an entire user directory or fetch remote URLs when packaging a template.
use crate::{checked_path, Assets, Result, MAX_BYTES, MAX_FILES};
use pulldown_cmark::{Event, Options, Parser, Tag};
use std::{collections::BTreeSet, ops::Range};

fn local_path(value: &str) -> Result<Option<String>> {
    let raw = value.split(['?', '#']).next().unwrap_or_default();
    if raw.is_empty()
        || raw.starts_with("//")
        || raw.contains("://")
        || raw.starts_with("data:")
        || raw.starts_with("kmark-dummy:")
    {
        return Ok(None);
    }
    let decoded = percent_encoding::percent_decode_str(raw)
        .decode_utf8()
        .map_err(|_| "Invalid UTF-8 asset path")?;
    let path = decoded.replace('\\', "/");
    let path = path.trim_start_matches("./");
    checked_path(path)?;
    let ext = path
        .rsplit('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    if !matches!(
        ext.as_str(),
        "png"
            | "jpeg"
            | "jpg"
            | "gif"
            | "webp"
            | "svg"
            | "bmp"
            | "avif"
            | "apng"
            | "ico"
            | "tiff"
            | "tif"
            | "tga"
            | "mp4"
            | "webm"
            | "ogg"
            | "mov"
            | "m4v"
            | "glb"
            | "gltf"
            | "stl"
            | "fbx"
            | "obj"
            | "mtl"
            | "bin"
            | "ktx"
            | "ktx2"
            | "dds"
            | "hdr"
    ) {
        return Err(format!("Unsupported template asset: {path}"));
    }
    Ok(Some(path.to_string()))
}

/// Keep source offsets, including reference definitions, to avoid rewriting
/// unrelated text, fenced examples, links, or literal filenames.
pub(crate) fn references(markdown: &str) -> Result<Vec<(usize, String)>> {
    let parser = Parser::new_ext(
        markdown,
        Options::ENABLE_TABLES | Options::ENABLE_STRIKETHROUGH | Options::ENABLE_TASKLISTS,
    );
    let definitions = parser
        .reference_definitions()
        .iter()
        .map(|(key, def)| (key.to_string(), def.span.clone()))
        .collect::<Vec<_>>();
    let mut refs = Vec::new();
    let mut add = |range: Range<usize>, value: &str| -> Result<()> {
        if let Some(path) = local_path(value)? {
            let text = &markdown[range.clone()];
            let index = text
                .find("](")
                .or_else(|| text.find("]:"))
                .map_or(0, |i| i + 2);
            let offset = text[index..]
                .find(value)
                .ok_or_else(|| format!("Unsupported asset reference: {value}"))?;
            refs.push((range.start + index + offset, path));
        }
        Ok(())
    };
    for (event, range) in parser.into_offset_iter() {
        match event {
            Event::Start(Tag::Image { dest_url, id, .. }) => {
                let span = definitions
                    .iter()
                    .find(|(key, _)| key.eq_ignore_ascii_case(&id))
                    .map_or(range, |(_, r)| r.clone());
                add(span, &dest_url)?;
            }
            Event::Html(_) | Event::InlineHtml(_) => {
                let html = &markdown[range.clone()];
                if html.trim_start().starts_with("<!--") {
                    // A multiline block comment can be delivered in several
                    // HTML events. Parse through the closing delimiter once.
                    let rest = &markdown[range.start + html.find("<!--").unwrap() + 4..];
                    let Some((body, _)) = rest.split_once("-->") else {
                        continue;
                    };
                    let trimmed = body.trim_start();
                    let Some(params) = trimmed
                        .strip_prefix("kmark")
                        .or_else(|| trimmed.strip_prefix('k'))
                        .filter(|params| params.starts_with(char::is_whitespace))
                    else {
                        continue;
                    };
                    let offset = markdown.len() - rest.len() + body.len() - params.len();
                    let syntax = kmark_core::parse_kmark_directive(params);
                    for span in syntax.value_ranges(params, "video_poster") {
                        let raw = &params[span.clone()];
                        let (value, skip) = if raw.starts_with(['"', '\'']) && raw.len() >= 2 {
                            (&raw[1..raw.len() - 1], 1)
                        } else {
                            (raw, 0)
                        };
                        let at = offset + span.start + skip;
                        add(at..at + value.len(), value)?;
                    }
                    continue;
                }
                if !(html.starts_with("<img ")
                    || html.starts_with("<video ")
                    || html.starts_with("<source "))
                {
                    continue;
                }
                let attr = "src=";
                for (start, _) in html.match_indices(attr) {
                    let tail = html[start + attr.len()..].trim_start();
                    let val = match tail.chars().next() {
                        Some(quote @ ('"' | '\'')) => {
                            tail[1..].split(quote).next().unwrap_or_default()
                        }
                        _ => tail
                            .split(|ch: char| ch.is_whitespace() || ch == '>' || ch == ')')
                            .next()
                            .unwrap_or_default(),
                    };
                    let at = range.end - tail.len() + usize::from(tail.starts_with(['"', '\'']));
                    add(at..at + val.len(), val)?;
                }
            }
            _ => {}
        }
    }
    refs.sort_unstable();
    refs.dedup();
    Ok(refs)
}

pub fn rebase(content: &str, folder: &str) -> Result<String> {
    let mut out = content.to_owned();
    for (at, _) in references(content)?.into_iter().rev() {
        let raw = &content[at..];
        let prefix = raw.len() - raw.trim_start_matches("./").len();
        out.replace_range(at..at + prefix, &format!("{folder}/"));
    }
    Ok(out)
}

fn dependencies(path: &str, data: &[u8]) -> Result<Vec<String>> {
    let mut refs = Vec::new();
    match path
        .rsplit('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "gltf" => {
            let doc: serde_json::Value =
                serde_json::from_slice(data).map_err(|_| format!("Invalid glTF: {path}"))?;
            for key in ["images", "buffers"] {
                for item in doc[key].as_array().into_iter().flatten() {
                    if let Some(uri) = item["uri"].as_str() {
                        refs.push(uri.to_owned())
                    }
                }
            }
        }
        ext @ ("mtl" | "obj") => {
            for line in std::str::from_utf8(data)
                .map_err(|_| format!("Invalid UTF-8: {path}"))?
                .lines()
            {
                let mut parts = line
                    .split('#')
                    .next()
                    .unwrap_or_default()
                    .split_whitespace();
                let key = parts.next().unwrap_or_default();
                if ext == "obj" && key == "mtllib" {
                    refs.extend(parts.map(str::to_owned));
                } else if ext == "mtl"
                    && (key.starts_with("map_")
                        || matches!(key, "bump" | "disp" | "norm" | "decal" | "refl"))
                {
                    if let Some(v) = parts.next_back() {
                        refs.push(v.to_owned())
                    }
                }
            }
        }
        _ => {}
    }
    let parent = path.rsplit_once('/').map(|(dir, _)| dir);
    let mut out = vec![];
    for child in refs {
        if child.contains("://") || child.starts_with("data:") {
            continue;
        }
        let mut parts: Vec<_> = parent.into_iter().flat_map(|p| p.split('/')).collect();
        for part in child.split('/') {
            match part {
                "." => (),
                ".." => {
                    parts.pop().ok_or("Asset outside template folder")?;
                }
                x => parts.push(x),
            }
        }
        if let Some(name) = local_path(&parts.join("/"))? {
            out.push(name)
        }
    }
    Ok(out)
}

pub fn collect(content: &str, read: &mut impl FnMut(&str) -> Result<Vec<u8>>) -> Result<Assets> {
    let mut queue = references(content)?
        .into_iter()
        .map(|(_, p)| p)
        .collect::<BTreeSet<_>>();
    let mut assets = Assets::new();
    let mut total = content.len();
    while let Some(name) = queue.pop_first() {
        if assets.contains_key(&name) {
            continue;
        }
        let data = read(&name)?;
        total = total.saturating_add(data.len());
        if total > MAX_BYTES || assets.len() >= MAX_FILES {
            return Err("Template size limit exceeded".into());
        }
        queue.extend(dependencies(&name, &data)?);
        assets.insert(name, data);
    }
    Ok(assets)
}
