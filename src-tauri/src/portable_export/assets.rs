//! Resolve assets in the preparation worker. Source URLs and filesystem paths
//! stay on the authoring side. The writer only needs a file, its type and name.
mod gltf;
mod models;
mod svg;

use std::{
    collections::HashMap,
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    time::Duration,
};

use base64::{engine::general_purpose, Engine};
use percent_encoding::percent_decode_str;
use reqwest::{blocking::Client, redirect::Policy, Url};

pub(super) struct ResolvedFile {
    pub path: PathBuf,
    pub name: String,
    pub mime: String,
    pub origin: String,
}

#[derive(Clone, Debug, Eq, Hash, PartialEq)]
enum Source {
    Local(PathBuf),
    Remote(Url),
    Data(String),
    Bundled(&'static str),
}

impl Source {
    fn resolve(base: Option<&Path>, parent: Option<&Self>, value: &str) -> Result<Self, String> {
        let value = value.trim();
        if value.is_empty() {
            return Err("参照先が空です".into());
        }
        if parent.is_none() {
            match value {
                "kmark-dummy:coast.svg" => return Ok(Self::Bundled("coast.svg")),
                "kmark-dummy:sea.webm" => return Ok(Self::Bundled("sea.webm")),
                "kmark-dummy:gears.glb" => return Ok(Self::Bundled("gears.glb")),
                _ => {}
            }
        }
        if matches!(parent, Some(Self::Bundled(_))) {
            return Err("内蔵素材は外部ファイルを参照できません".into());
        }
        if value
            .get(..5)
            .is_some_and(|prefix| prefix.eq_ignore_ascii_case("data:"))
        {
            return Ok(Self::Data(value.to_owned()));
        }
        // A downloaded document cannot grant access to files on the author's PC.
        if let Some(Self::Remote(url)) = parent {
            let resolved = url.join(value).map_err(|_| "関連素材のURLが不正です")?;
            return Self::https(resolved);
        }
        if let Ok(mut url) = Url::parse(value) {
            if url.scheme() == "https" {
                return Self::https(url);
            }
            if url.scheme() == "file" && !matches!(parent, Some(Self::Data(_))) {
                url.set_fragment(None);
                url.set_query(None);
                return url
                    .to_file_path()
                    .map(Self::Local)
                    .map_err(|_| "ファイルURLが不正です".into());
            }
            if !Path::new(value).is_absolute() {
                return Err("外部素材はHTTPSの直接リンクを指定してください".into());
            }
        }
        if matches!(parent, Some(Self::Data(_))) || value.starts_with("//") {
            return Err("素材の参照先を解決できません".into());
        }
        let base = match parent {
            Some(Self::Local(file)) => file.parent(),
            _ => base,
        };
        if value.contains(['#', '?', '%']) {
            let literal = match base {
                Some(folder) => folder.join(value),
                None => PathBuf::from(value),
            };
            if literal.is_absolute() && literal.is_file() {
                return Ok(Self::Local(literal));
            }
        }
        let path = value.split(['?', '#']).next().unwrap_or_default();
        let path = percent_decode_str(path)
            .decode_utf8()
            .map_err(|_| "パスの文字コードが不正です")?;
        let path = Path::new(path.as_ref());
        if path.is_absolute() {
            return Ok(Self::Local(path.to_owned()));
        }
        Ok(Self::Local(
            base.ok_or("基準フォルダを選択してください")?.join(path),
        ))
    }

    fn https(mut url: Url) -> Result<Self, String> {
        if !allowed_remote(&url) {
            return Err("認証不要のHTTPS素材だけを取得できます".into());
        }
        url.set_fragment(None);
        Ok(Self::Remote(url))
    }

    fn origin(&self) -> String {
        match self {
            Self::Local(path) => path.to_string_lossy().into_owned(),
            Self::Remote(url) => url.origin().ascii_serialization(),
            Self::Data(_) => "文書内データ".into(),
            Self::Bundled(_) => "kMark".into(),
        }
    }

    fn name(&self) -> String {
        match self {
            Self::Local(path) => path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            Self::Remote(url) => {
                let segment = url
                    .path_segments()
                    .and_then(|mut segments| segments.next_back())
                    .unwrap_or_default();
                percent_decode_str(segment)
                    .decode_utf8_lossy()
                    .rsplit(['/', '\\'])
                    .next()
                    .unwrap_or_default()
                    .to_owned()
            }
            Self::Data(_) => "埋め込み素材".into(),
            Self::Bundled(name) => (*name).to_owned(),
        }
    }
}

fn allowed_remote(url: &Url) -> bool {
    url.scheme() == "https" && url.username().is_empty() && url.password().is_none()
}

#[derive(Clone)]
struct InputFile {
    /// Final URL after redirects, also the base of nested relative references.
    source: Source,
    path: PathBuf,
    mime: String,
}

impl InputFile {
    fn bytes(&self) -> Result<Vec<u8>, String> {
        fs::read(&self.path).map_err(|e| e.to_string())
    }
}

pub(super) struct AssetResolver {
    base: Option<PathBuf>,
    staging: PathBuf,
    serial: usize,
    // The blocking client is initialized lazily, even a missing TLS provider
    // must not prevent exporting purely local documents.
    client: Option<Client>,
    downloads: HashMap<Source, InputFile>,
    pub(super) cancellation: super::Cancellation,
}

impl AssetResolver {
    pub(super) fn new(base: Option<&Path>, staging: &Path) -> Result<Self, String> {
        let staging = staging.join("media");
        fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
        Ok(Self {
            base: base.map(Path::to_owned),
            staging,
            serial: 0,
            client: None,
            downloads: HashMap::new(),
            cancellation: Default::default(),
        })
    }

    pub(super) fn origin(&self, source: &str) -> String {
        Source::resolve(self.base.as_deref(), None, source)
            .map(|src| src.origin())
            .unwrap_or_else(|_| "参照先不明".into())
    }

    pub(super) fn name(&self, source: &str) -> String {
        Source::resolve(self.base.as_deref(), None, source)
            .ok()
            .map(|src| src.name())
            .filter(|name| !name.is_empty())
            .unwrap_or_else(|| "素材".into())
    }

    pub(super) fn resolve(
        &mut self,
        kind: &str,
        source: &str,
        model_params: Option<&str>,
    ) -> Result<ResolvedFile, String> {
        let source = Source::resolve(self.base.as_deref(), None, source)?;
        if kind == "attachment" && !matches!(source, Source::Local(_)) {
            return Err("ローカルファイルだけを添付できます".into());
        }
        let name = source.name();
        let input = self.load(&source)?;
        let origin = input.source.origin();
        let (path, mime) = match kind {
            "attachment" => (input.path, "application/octet-stream".into()),
            "model" => (
                self.model(&input, &name, model_params)?,
                "model/gltf-binary".into(),
            ),
            "image" | "poster" => {
                let image = self.image(input, &mut Vec::new())?;
                (image.path, image.mime)
            }
            "video" if input.mime.starts_with("video/") => (input.path, input.mime),
            "video" => return Err("動画ファイルを確認できません".into()),
            _ => return Err("未対応の素材です".into()),
        };
        Ok(ResolvedFile {
            path,
            name,
            mime,
            origin,
        })
    }

    fn temp_path(&mut self, extension: &str) -> PathBuf {
        self.serial += 1;
        self.staging.join(format!("{}.{}", self.serial, extension))
    }

    fn dependency(&mut self, parent: &Source, reference: &str) -> Result<InputFile, String> {
        let source = Source::resolve(None, Some(parent), reference)?;
        self.load(&source)
            .map_err(|error| format!("関連素材 {} — {error}", source.name()))
    }

    fn image(
        &mut self,
        input: InputFile,
        ancestors: &mut Vec<Source>,
    ) -> Result<InputFile, String> {
        if !input.mime.starts_with("image/") {
            return Err("画像ファイルを確認できません".into());
        }
        if input.mime != "image/svg+xml" {
            return Ok(input);
        }
        if ancestors.contains(&input.source) || ancestors.len() >= 24 {
            return Err("SVG画像の参照が循環しているか階層が深すぎます".into());
        }
        ancestors.push(input.source.clone());
        let result = svg::package_svg(&input.bytes()?, &mut |reference| {
            let child = self.dependency(&input.source, reference)?;
            let image = self.image(child, ancestors)?;
            Ok(format!(
                "data:{};base64,{}",
                image.mime,
                general_purpose::STANDARD.encode(image.bytes()?)
            ))
        });
        ancestors.pop();
        let path = self.temp_path("svg");
        fs::write(&path, result?).map_err(|e| e.to_string())?;
        Ok(InputFile { path, ..input })
    }

    fn load(&mut self, source: &Source) -> Result<InputFile, String> {
        self.cancellation.check().map_err(|e| e.to_string())?;
        if let Some(file) = self.downloads.get(source) {
            return Ok(file.clone());
        }
        let mut location = source.clone();
        let (path, declared) = match source {
            Source::Local(path) => {
                if !path.is_file() {
                    return Err("ファイルが見つかりません".into());
                }
                (path.clone(), String::new())
            }
            Source::Remote(url) => {
                let (path, mime, final_url) = self.download(url)?;
                location = Source::Remote(final_url);
                (path, mime)
            }
            Source::Data(uri) => {
                let (mime, bytes) = decode_uri(uri)?;
                let path = self.temp_path("data");
                fs::write(&path, bytes).map_err(|e| e.to_string())?;
                (path, mime)
            }
            Source::Bundled(name) => {
                let (mime, bytes): (&str, &[u8]) = match *name {
                    "coast.svg" => (
                        "image/svg+xml",
                        include_bytes!("../../../crates/kmark-core/assets/dummy/coast.svg"),
                    ),
                    "sea.webm" => (
                        "video/webm",
                        include_bytes!("../../../crates/kmark-core/assets/dummy/sea.webm"),
                    ),
                    "gears.glb" => (
                        "model/gltf-binary",
                        include_bytes!("../../../crates/kmark-core/assets/dummy/gears.glb"),
                    ),
                    _ => return Err("不明な内蔵素材です".into()),
                };
                let path = self.temp_path("data");
                fs::write(&path, bytes).map_err(|e| e.to_string())?;
                (path, mime.to_owned())
            }
        };
        let mime = detect_mime(&path, &declared, &source.name())?;
        let file = InputFile {
            source: location,
            path,
            mime,
        };
        if matches!(source, Source::Remote(_) | Source::Bundled(_)) {
            self.downloads.insert(source.clone(), file.clone());
        }
        Ok(file)
    }

    fn download(&mut self, url: &Url) -> Result<(PathBuf, String, Url), String> {
        if self.client.is_none() {
            self.client = Some(
                Client::builder()
                    .https_only(true)
                    .referer(false)
                    .redirect(Policy::custom(|attempt| {
                        if attempt.previous().len() > 8 || !allowed_remote(attempt.url()) {
                            return attempt.error("許可されていないリダイレクトです");
                        }
                        attempt.follow()
                    }))
                    .connect_timeout(Duration::from_secs(15))
                    .timeout(Duration::from_secs(300))
                    .build()
                    .map_err(|e| e.to_string())?,
            );
        }
        let path = self.temp_path("download");
        let mut response = self
            .client
            .as_ref()
            .expect("client initialized")
            .get(url.clone())
            .send()
            .map_err(|e| e.without_url().to_string())?;
        if !response.status().is_success() {
            return Err(format!("取得失敗 HTTP {}", response.status()));
        }
        let mime = response
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .unwrap_or_default()
            .split(';')
            .next()
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase();
        if matches!(mime.as_str(), "text/html" | "application/xhtml+xml") {
            return Err("HTMLが返されました。認証不要の素材URLを指定してください".into());
        }
        let mut file = File::create(&path).map_err(|e| e.to_string())?;
        let mut buffer = [0u8; 64 * 1024];
        loop {
            self.cancellation.check().map_err(|e| e.to_string())?;
            let count = response.read(&mut buffer).map_err(|e| e.to_string())?;
            if count == 0 {
                break;
            }
            file.write_all(&buffer[..count])
                .map_err(|e| e.to_string())?;
        }
        Ok((path, mime, response.url().clone()))
    }
}

fn decode_uri(uri: &str) -> Result<(String, Vec<u8>), String> {
    let (header, encoded) = uri[5..].split_once(',').ok_or("data URIが不正です")?;
    let mut tokens = header.split(';');
    let mime = tokens.next().unwrap_or_default().to_ascii_lowercase();
    let bytes = percent_decode_str(encoded).collect::<Vec<_>>();
    let data = if tokens.any(|token| token.eq_ignore_ascii_case("base64")) {
        let encoded = bytes
            .into_iter()
            .filter(|b| !b.is_ascii_whitespace())
            .collect::<Vec<_>>();
        general_purpose::STANDARD
            .decode(&encoded)
            .or_else(|_| general_purpose::STANDARD_NO_PAD.decode(&encoded))
            .map_err(|_| "Base64データが不正です")?
    } else {
        bytes
    };
    Ok((mime, data))
}

fn detect_mime(path: &Path, declared: &str, name: &str) -> Result<String, String> {
    let mut prefix = Vec::with_capacity(1024);
    File::open(path)
        .and_then(|file| file.take(1024).read_to_end(&mut prefix))
        .map_err(|e| e.to_string())?;
    if let Ok(format) = image::guess_format(&prefix) {
        return Ok(format.to_mime_type().into());
    }
    let text = String::from_utf8_lossy(&prefix)
        .trim_start_matches('\u{feff}')
        .trim_start()
        .to_ascii_lowercase();
    let ext = Path::new(name)
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase();
    let mime = if text.starts_with("<html") || text.starts_with("<!doctype html") {
        "text/html"
    } else if ext == "svg"
        || declared == "image/svg+xml"
        || text.starts_with("<svg")
        || (text.starts_with("<?xml") && text.contains("<svg"))
    {
        "image/svg+xml"
    } else if prefix.starts_with(b"OggS") {
        "video/ogg"
    } else if prefix.starts_with(b"\x1a\x45\xdf\xa3") {
        "video/webm"
    } else if matches!(
        prefix.get(4..8),
        Some(b"ftyp" | b"moov" | b"mdat" | b"wide")
    ) {
        if ext == "mov" {
            "video/quicktime"
        } else {
            "video/mp4"
        }
    } else if declared.starts_with("video/") && !prefix.is_empty() {
        declared
    } else {
        "application/octet-stream"
    };
    Ok(mime.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remote_dependencies_use_the_parent_url_and_cannot_open_local_files() {
        let url = "https://example.org/models/part.gltf?token=secret";
        let parent = Source::resolve(None, None, url).unwrap();
        assert_eq!(parent.origin(), "https://example.org");
        assert_eq!(parent.name(), "part.gltf");
        let child = Source::resolve(None, Some(&parent), "../tex/a%20b.png").unwrap();
        assert_eq!(child.name(), "a b.png");
        assert_eq!(
            child,
            Source::Remote(Url::parse("https://example.org/tex/a%20b.png").unwrap())
        );
        for path in [
            "file:///secret.txt",
            "http://example.org/a",
            "https://u:p@example.org/a",
            "C:\\secret.txt",
        ] {
            assert!(
                Source::resolve(None, Some(&parent), path).is_err(),
                "{path}"
            );
        }
    }

    #[test]
    fn dummy_media_export_without_base_directory_or_network() {
        let root = tempfile::tempdir().unwrap();
        let mut resolver = AssetResolver::new(None, root.path()).unwrap();
        for (kind, name, mime) in [
            ("image", "coast.svg", "image/svg+xml"),
            ("video", "sea.webm", "video/webm"),
            ("model", "gears.glb", "model/gltf-binary"),
        ] {
            let file = resolver
                .resolve(kind, &format!("kmark-dummy:{name}"), None)
                .unwrap();
            assert_eq!(file.name, name);
            assert_eq!(file.mime, mime);
            assert!(file.path.metadata().unwrap().len() > 0);
            assert_eq!(file.origin, "kMark");
        }
        assert!(resolver.client.is_none());
    }

    #[test]
    fn attachment_names_and_content_survive_relative_absolute_and_file_urls() {
        let root = tempfile::tempdir().unwrap();
        let base = root.path().join("doc");
        fs::create_dir(&base).unwrap();
        let attachment = root.path().join("資料 #1.md");
        fs::write(&attachment, b"[nested](missing.txt)").unwrap();
        let url = Url::from_file_path(&attachment).unwrap();
        let mut resolver = AssetResolver::new(Some(&base), root.path()).unwrap();
        for value in [
            "../資料%20%231.md",
            url.as_str(),
            attachment.to_str().unwrap(),
        ] {
            let file = resolver.resolve("attachment", value, None).unwrap();
            assert_eq!(file.name, "資料 #1.md");
            assert_eq!(fs::read(file.path).unwrap(), b"[nested](missing.txt)");
        }
        assert!(resolver
            .resolve("attachment", "https://example.org/file", None)
            .is_err());
    }

    #[test]
    fn svg_image_dependencies_are_inlined_and_cycles_are_diagnosed() {
        let root = tempfile::tempdir().unwrap();
        let mut resolver = AssetResolver::new(Some(root.path()), root.path()).unwrap();
        let outer = root.path().join("outer.svg");
        fs::write(&outer, r#"<svg><image href="inner.svg"/></svg>"#).unwrap();
        let inner = root.path().join("inner.svg");
        fs::write(&inner, "<svg><circle r=\"1\"/></svg>").unwrap();
        let image = resolver.resolve("image", "outer.svg", None).unwrap();
        let svg = fs::read_to_string(image.path).unwrap();
        assert!(svg.contains("data:image/svg+xml;base64,"));
        assert!(!svg.contains("inner.svg"));
        fs::write(&inner, r#"<svg><image href="outer.svg"/></svg>"#).unwrap();
        assert!(resolver.resolve("image", "outer.svg", None).is_err());
    }

    #[test]
    fn obj_uses_material_relative_texture_and_exports_an_independent_glb() {
        let root = tempfile::tempdir().unwrap();
        let mut resolver = AssetResolver::new(Some(root.path()), root.path()).unwrap();
        let materials = root.path().join("materials");
        fs::create_dir(&materials).unwrap();
        let model = root.path().join("box.obj");
        fs::write(&model, "mtllib materials/color.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 0 1\nvt 1 1\nusemtl silk\nf 1/1 2/2 3/3\n").unwrap();
        fs::write(
            materials.join("color.mtl"),
            "newmtl silk\nmap_Kd \"a #1.png\"\nNs 25\n",
        )
        .unwrap();
        let texture = materials.join("a #1.png");
        image::RgbImage::new(2, 2).save(&texture).unwrap();
        let file = resolver.resolve("model", "box.obj", None).unwrap();
        let bytes = fs::read(file.path).unwrap();
        assert!(bytes.starts_with(b"glTF"));
        assert!(String::from_utf8_lossy(&bytes).contains("baseColorTexture"));
        assert!(!root.path().join("box_converted.glb").exists());
        fs::remove_file(texture).unwrap();
        assert!(resolver.resolve("model", "box.obj", None).is_err());
    }
}
