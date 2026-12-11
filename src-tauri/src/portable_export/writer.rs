use std::{
    fs::File,
    io::{self, BufWriter, Write},
    path::{Path, PathBuf},
};

use base64::{
    engine::general_purpose::{STANDARD, STANDARD_NO_PAD},
    write::EncoderWriter,
    Engine,
};
use serde::Serialize;
use tempfile::NamedTempFile;

pub(super) struct Document {
    pub title: String,
    pub body_html: String,
    pub css: String,
    pub viewer_script: String,
}

/// A staged source can occur more than once with different filenames or MIME types.
pub(super) struct ResolvedResource {
    pub id: String,
    pub blob_id: Option<usize>,
    pub mime: String,
    pub file_name: String,
    /// Reader-facing diagnosis, without source paths or private URLs.
    pub error: Option<String>,
}

/// Index in the blob slice is stable for the lifetime of a prepared export.
pub(super) struct Blob {
    pub path: PathBuf,
    pub bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ViewerResource<'a> {
    id: &'a str,
    blob_id: Option<String>,
    mime: &'a str,
    file_name: &'a str,
    error: Option<&'a str>,
}

fn escape_title(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// End tags in an inline script/style are recognized by HTML even in JS/CSS strings.
fn raw_text(value: &str, tag: &str, escaped_lt: &str) -> String {
    let mut out = String::with_capacity(value.len());
    let mut remaining = value;
    while let Some(start) = remaining.find("</") {
        let after = &remaining[start + 2..];
        out.push_str(&remaining[..start]);
        if after
            .get(..tag.len())
            .is_some_and(|name| name.eq_ignore_ascii_case(tag))
            && after
                .as_bytes()
                .get(tag.len())
                .is_some_and(|c| c.is_ascii_whitespace() || matches!(c, b'/' | b'>'))
        {
            out.push_str(escaped_lt);
            out.push('/');
        } else {
            out.push_str("</");
        }
        remaining = after;
    }
    out.push_str(remaining);
    out
}

fn write_html<W: Write>(
    out: &mut W,
    doc: &Document,
    resolved: &[ResolvedResource],
    blobs: &[Blob],
    mut write_payload: impl FnMut(&mut W, &Blob) -> io::Result<()>,
) -> io::Result<()> {
    let nonce = STANDARD_NO_PAD.encode(rand::random::<[u8; 16]>());
    write!(
        out,
        r#"<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';
    script-src 'nonce-{nonce}'; style-src 'unsafe-inline'; img-src blob: data:;
    media-src blob: data:; connect-src blob: data:; font-src data:;
    base-uri 'none'; form-action 'none'; object-src 'none'">
<title>{}</title><style>{}</style></head>
<body>
<header class="kmark-portable-toolbar">
  <button type="button" id="kmark-theme-toggle" aria-label="ダーク表示" title="ダーク表示">
    <svg data-kmark-theme-icon="dark" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path d="M20.9 13.3A9 9 0 0 1 10.7 3.1a9 9 0 1 0 10.2 10.2Z"/>
    </svg>
    <svg data-kmark-theme-icon="light" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="4"/>
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>
    </svg>
  </button>
</header>
<main class="markdown-body preview-section__standard-content">"#,
        escape_title(&doc.title),
        raw_text(&doc.css, "style", "\\3c ")
    )?;
    out.write_all(doc.body_html.as_bytes())?;
    out.write_all(b"</main>\n")?;
    let mut manifest = Vec::with_capacity(resolved.len());
    for resource in resolved {
        if resource.blob_id.is_some_and(|index| index >= blobs.len()) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "参照素材が準備されていません",
            ));
        }
        manifest.push(ViewerResource {
            id: &resource.id,
            blob_id: resource.blob_id.map(|index| format!("kmark-blob-{index}")),
            mime: &resource.mime,
            file_name: resource
                .file_name
                .rsplit(['/', '\\'])
                .next()
                .unwrap_or_default(),
            error: resource.error.as_deref(),
        });
    }
    // JSON remains a script data block in HTML. Escaping every '<' also handles
    // case-insensitive end tags and script-data escaped/double-escaped states.
    let json = serde_json::to_string(&manifest)?.replace('<', "\\u003c");
    writeln!(
        out,
        "<script type=\"application/json\" id=\"kmark-resources\">{json}</script>"
    )?;
    for (index, blob) in blobs.iter().enumerate() {
        write!(
            out,
            "<script type=\"application/octet-stream\" id=\"kmark-blob-{index}\">"
        )?;
        write_payload(out, blob)?;
        out.write_all(b"</script>\n")?;
    }
    writeln!(
        out,
        "<script nonce=\"{nonce}\">{}</script></body></html>",
        raw_text(&doc.viewer_script, "script", "\\x3c")
    )
}

#[derive(Default)]
struct ByteCount(u64);

impl ByteCount {
    fn add(&mut self, amount: u64) -> io::Result<()> {
        self.0 = self
            .0
            .checked_add(amount)
            .ok_or_else(|| io::Error::other("出力サイズが大きすぎます"))?;
        Ok(())
    }
}

impl Write for ByteCount {
    fn write(&mut self, buffer: &[u8]) -> io::Result<usize> {
        self.add(buffer.len() as u64)?;
        Ok(buffer.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// Counts the same shell and manifests as the writer without opening the staged files.
pub(super) fn estimated_html_bytes(
    doc: &Document,
    resolved: &[ResolvedResource],
    blobs: &[Blob],
) -> Result<u64, String> {
    let mut count = ByteCount::default();
    write_html(&mut count, doc, resolved, blobs, |count, blob| {
        let encoded_bytes = blob
            .bytes
            .div_ceil(3)
            .checked_mul(4)
            .ok_or_else(|| io::Error::other("素材サイズが大きすぎます"))?;
        count.add(encoded_bytes)
    })
    .map_err(|error| error.to_string())?;
    Ok(count.0)
}

fn write_base64(out: &mut impl Write, blob: &Blob) -> io::Result<()> {
    let mut source = File::open(&blob.path)?;
    let mut encoder = EncoderWriter::new(out, &STANDARD);
    let bytes = io::copy(&mut source, &mut encoder)?;
    encoder.finish()?;
    if bytes != blob.bytes {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "素材の準備後にサイズが変化しました",
        ));
    }
    Ok(())
}

pub(super) fn save_document(
    path: &Path,
    doc: &Document,
    resolved: &[ResolvedResource],
    blobs: &[Blob],
    allow_missing: bool,
) -> Result<(), String> {
    if !allow_missing
        && resolved
            .iter()
            .any(|resource| resource.blob_id.is_none() || resource.error.is_some())
    {
        return Err("不足している素材を確認してください".into());
    }
    let directory = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let mut temporary = NamedTempFile::new_in(directory).map_err(|error| error.to_string())?;
    {
        let mut out = BufWriter::new(temporary.as_file_mut());
        write_html(&mut out, doc, resolved, blobs, write_base64)
            .and_then(|()| out.flush())
            .map_err(|error| error.to_string())?;
    }
    temporary
        .as_file()
        .sync_all()
        .map_err(|error| error.to_string())?;
    temporary
        .persist(path)
        .map_err(|error| error.error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn document() -> Document {
        Document {
            title: "例 <資料>".into(),
            body_html: "<p>本文</p>".into(),
            css: String::new(),
            viewer_script: "document.title = '</ScRiPt>';".into(),
        }
    }

    fn resource(id: &str) -> ResolvedResource {
        ResolvedResource {
            id: id.into(),
            blob_id: Some(0),
            mime: "text/plain".into(),
            file_name: "文書.txt".into(),
            error: None,
        }
    }

    #[test]
    fn writes_one_copy_per_blob_with_exact_estimate_and_safe_metadata() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("asset");
        fs::write(&path, [0x00, 0xff, 0xa1, 0x13]).unwrap();
        let output = dir.path().join("output.html");
        let blobs = [Blob { path, bytes: 4 }];
        let mut resources = [resource("r0"), resource("r1")];
        resources[1].file_name = r"C:\private\unsafe<file>.txt".into();
        let doc = document();
        let estimate = estimated_html_bytes(&doc, &resources, &blobs).unwrap();
        save_document(&output, &doc, &resources, &blobs, false).unwrap();
        let html = fs::read_to_string(output).unwrap();
        assert_eq!(estimate, html.len() as u64);
        assert_eq!(html.matches("AP+hEw==").count(), 1);
        assert_eq!(html.matches(r#""blobId":"kmark-blob-0""#).count(), 2);
        assert!(html.contains("例 &lt;資料&gt;"));
        assert!(html.contains(r"unsafe\u003cfile>.txt"));
        assert!(!html.contains("private"));
        assert!(html.contains(r"'\x3c/ScRiPt>'"));
    }

    #[test]
    fn failure_keeps_existing_output_and_partial_file_is_removed() {
        let dir = tempfile::tempdir().unwrap();
        let output = dir.path().join("existing.html");
        fs::write(&output, "before").unwrap();
        let blobs = [Blob {
            path: dir.path().join("missing"),
            bytes: 9,
        }];
        assert!(save_document(&output, &document(), &[resource("r")], &blobs, false).is_err());
        assert_eq!(fs::read_to_string(output).unwrap(), "before");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn missing_entries_require_explicit_permission() {
        let dir = tempfile::tempdir().unwrap();
        let output = dir.path().join("out.html");
        let mut missing = resource("r");
        missing.blob_id = None;
        missing.error = Some("取得失敗".into());
        let resources = [missing];
        assert!(save_document(&output, &document(), &resources, &[], false).is_err());
        assert!(!output.exists());
        save_document(&output, &document(), &resources, &[], true).unwrap();
        assert!(fs::read_to_string(output)
            .unwrap()
            .contains(r#""blobId":null"#));
    }
}
