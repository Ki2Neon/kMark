use std::{
    collections::{HashMap, HashSet},
    fs::File,
    io::{self, Read, Write},
    path::Path,
};

use kmark_contract::{PortableExportEntry, PortableExportRequest, PortableExportReview};
use sha2::{Digest, Sha256};
use tempfile::{NamedTempFile, TempDir};

use super::{
    assets::{AssetResolver, ResolvedFile},
    writer::{self, Blob, Document, ResolvedResource},
};

const LARGE_EXPORT_BYTES: u64 = 100_000_000;

/// The source files can be edited or removed while the author reviews the list.
/// Only the private, deduplicated copies in this directory are used for saving.
pub(super) struct PreparedExport {
    _staging: TempDir,
    document: Document,
    resources: Vec<ResolvedResource>,
    blobs: Vec<Blob>,
    large: bool,
}

impl PreparedExport {
    pub(super) fn title(&self) -> &str {
        &self.document.title
    }

    pub(super) fn save(
        &self,
        path: &Path,
        allow_missing: bool,
        allow_large: bool,
    ) -> Result<(), String> {
        if self.large && !allow_large {
            return Err("合計100 MBを超える素材の書き出しを確認してください".into());
        }
        writer::save_document(
            path,
            &self.document,
            &self.resources,
            &self.blobs,
            allow_missing,
        )
    }
}

#[derive(Default)]
struct Snapshots {
    indices: HashMap<[u8; 32], usize>,
    blobs: Vec<Blob>,
}

impl Snapshots {
    fn capture(
        &mut self,
        directory: &Path,
        source: &Path,
        cancellation: &super::Cancellation,
    ) -> io::Result<usize> {
        let mut input = File::open(source)?;
        let mut staged = NamedTempFile::new_in(directory)?;
        let mut hash = Sha256::new();
        let mut bytes = 0u64;
        let mut buffer = [0u8; 64 * 1024];
        loop {
            cancellation.check()?;
            let count = input.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            staged.write_all(&buffer[..count])?;
            hash.update(&buffer[..count]);
            bytes += count as u64;
        }
        let digest = hash.finalize().into();
        if let Some(index) = self.indices.get(&digest) {
            return Ok(*index);
        }
        let index = self.blobs.len();
        let path = directory.join(format!("blob-{index}"));
        staged.persist_noclobber(&path)?;
        self.blobs.push(Blob { path, bytes });
        self.indices.insert(digest, index);
        Ok(index)
    }
}

fn reader_message(kind: &str) -> &'static str {
    match kind {
        "diagram" => "図を生成できませんでした",
        "model" => "3Dモデルを準備できませんでした",
        "attachment" => "添付ファイルを取得できませんでした",
        "video" => "動画を取得できませんでした",
        _ => "画像を取得できませんでした",
    }
}

pub(super) fn prepare(
    request: PortableExportRequest,
    base: Option<&Path>,
    job_id: String,
    cancellation: super::Cancellation,
) -> Result<(PreparedExport, PortableExportReview), String> {
    let staging = tempfile::tempdir().map_err(|error| error.to_string())?;
    // Downloaded files and conversion intermediates can be released as soon as
    // the snapshot has been captured, even when the review stays open.
    let inputs = tempfile::tempdir_in(staging.path()).map_err(|error| error.to_string())?;
    let mut snapshots = Snapshots::default();
    let mut resolver = AssetResolver::new(base, inputs.path())?;
    resolver.cancellation = cancellation.clone();
    let mut entries = Vec::with_capacity(request.resources.len());
    let mut resources = Vec::with_capacity(request.resources.len());
    let mut ids = HashSet::new();
    let mut cache = HashMap::new();
    for reference in &request.resources {
        cancellation.check().map_err(|e| e.to_string())?;
        if reference.id.is_empty() || !ids.insert(&reference.id) {
            return Err("書き出し対象の素材IDが不正です".into());
        }
        let source = reference.source.as_str();
        let kind = reference.kind.as_str();
        let parameters = reference.model_params.as_deref();
        let resolved = match &reference.issue {
            Some(problem) => Err(problem),
            None => cache
                .entry((kind, source, parameters))
                .or_insert_with(|| {
                    let file = resolver.resolve(kind, source, parameters)?;
                    let index = snapshots
                        .capture(staging.path(), &file.path, &cancellation)
                        .map_err(|error| format!("素材を保存できませんでした。{error}"))?;
                    Ok((index, file))
                })
                .as_ref(),
        };
        let (blob_id, mime, name, origin, issue) = match resolved {
            Ok((
                index,
                ResolvedFile {
                    mime, name, origin, ..
                },
            )) => (
                Some(*index),
                mime.clone(),
                name.clone(),
                origin.clone(),
                None,
            ),
            Err(problem) => {
                let (name, origin) = if kind == "diagram" {
                    (source.to_owned(), "文書内の図".to_owned())
                } else {
                    (resolver.name(source), resolver.origin(source))
                };
                (None, String::new(), name, origin, Some(problem.clone()))
            }
        };
        resources.push(ResolvedResource {
            id: reference.id.clone(),
            blob_id,
            mime,
            file_name: name.clone(),
            error: issue.as_ref().map(|_| reader_message(kind).to_owned()),
        });
        entries.push(PortableExportEntry {
            id: reference.id.clone(),
            kind: reference.kind.clone(),
            name,
            origin,
            size: blob_id.map(|index| snapshots.blobs[index].bytes),
            issue,
            location: reference.location.clone(),
        });
    }

    let document = Document {
        title: request.title,
        body_html: request.html,
        css: request.css,
        viewer_script: request.runtime,
    };
    let blobs = snapshots.blobs;
    let total_bytes = blobs.iter().map(|blob| blob.bytes).sum();
    let large = total_bytes > LARGE_EXPORT_BYTES;
    let estimated_html_bytes = writer::estimated_html_bytes(&document, &resources, &blobs)?;
    Ok((
        PreparedExport {
            _staging: staging,
            document,
            resources,
            blobs,
            large,
        },
        PortableExportReview {
            job_id,
            entries,
            total_bytes,
            estimated_html_bytes,
            large,
        },
    ))
}
