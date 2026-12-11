//! Called only by the portable HTML browser test. Keep the real Core and writer
//! on either side of the diagram renderer, just as in the desktop adapter.
use super::{prepare, PortableExportRequest};
use std::{env, fs, path::PathBuf};

#[test]
#[ignore = "driven by the portable HTML browser test"]
fn portable_browser_fixture() {
    let root = PathBuf::from(env::var_os("KMARK_PORTABLE_FIXTURE_DIR").unwrap());
    let request_path = root.join("request.json");
    if !request_path.exists() {
        let source = fs::read_to_string(root.join("document.md")).unwrap();
        let preview = kmark_core::render_portable_markdown_preview(&source);
        let html: String = preview.pages.into_iter().map(|page| page.html).collect();
        fs::write(root.join("body.html"), html).unwrap();
        return;
    }

    let request: PortableExportRequest =
        serde_json::from_slice(&fs::read(request_path).unwrap()).unwrap();
    let source = tempfile::tempdir().unwrap();
    let folder = source.path().join("document");
    fs::create_dir(&folder).unwrap();
    fs::write(source.path().join("配布資料.bin"), [0, 255, 42, 10]).unwrap();
    fs::write(folder.join("sample.webm"), include_bytes!("sample.webm")).unwrap();
    image::RgbImage::from_pixel(8, 8, image::Rgb([230, 100, 40]))
        .save(folder.join("photo.png"))
        .unwrap();
    fs::write(
        folder.join("model.obj"),
        "mtllib surface.mtl\nv -1 -1 0\nv 1 -1 0\nv 1 1 0\nv -1 1 0\n\
         vt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\nusemtl orange\nf 1/1 2/2 3/3\n\
         usemtl blue\nf 1/1 3/3 4/4\n",
    )
    .unwrap();
    fs::write(
        folder.join("surface.mtl"),
        "newmtl orange\nKd 1 1 1\nmap_Kd photo.png\nKs 0.5 0.5 0.5\nNs 20\n\
         newmtl blue\nKd 0 0 1\nd 0.8\nbump photo.png\n",
    )
    .unwrap();
    let (prepared, review) =
        prepare(request, Some(&folder), "browser".into(), Default::default()).unwrap();
    for entry in review.entries {
        assert!(entry.issue.is_none(), "{}: {:?}", entry.name, entry.issue);
    }
    source.close().unwrap();
    let html = root.join("portable.html");
    prepared.save(&html, false, false).unwrap();
    assert_eq!(
        fs::metadata(html).unwrap().len(),
        review.estimated_html_bytes
    );
}
