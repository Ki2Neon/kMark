use super::*;
use std::io::{Cursor, Write};

fn zip(files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut writer = zip::ZipWriter::new(Cursor::new(vec![]));
    for (name, bytes) in files {
        writer
            .start_file(
                *name,
                zip::write::SimpleFileOptions::default()
                    .compression_method(zip::CompressionMethod::Stored),
            )
            .unwrap();
        writer.write_all(bytes).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

fn run(data: &[u8], action: Action, import: &[u8]) -> Result<Outcome> {
    execute(data, &digest(data), action, import, |name| {
        panic!("Unexpected disk read: {name}")
    })
}

#[test]
fn import_export_round_trip_including_posters_and_dependent_textures() {
    let md = r#"<!-- kmark video_poster:./img/preview.png -->
![video](movie.webm)
![part](models/part.obj)
![assembly](models/assembly.gltf)
![photo][photo]
[photo]: <img/preview.png>
![external](https://example.com/remote.png)
"#
    .replace("[photo]\n[photo]", "[photo]\n\n[photo]");
    let incoming = zip(&[
        ("folder/検査.md", md.as_bytes()),
        ("folder/movie.webm", b"video"),
        ("folder/img/preview.png", b"poster"),
        ("folder/models/part.obj", b"mtllib a.mtl"),
        ("folder/models/a.mtl", b"map_Kd ../tex/image.png"),
        ("folder/tex/image.png", b"texture"),
        (
            "folder/models/assembly.gltf",
            br#"{"buffers":[{"uri":"data.bin"}],"images":[{"uri":"../tex/image.png"}]}"#,
        ),
        ("folder/models/data.bin", b"buffer"),
        ("flat.md", b"# Flat"),
        ("ignored.txt", b"ignore"),
    ]);
    let added = run(&[], Action::Import, &incoming).unwrap();
    let library = added.library.unwrap();
    assert_eq!(added.result.entries.len(), 2);
    let e = added
        .result
        .entries
        .iter()
        .find(|e| e.name == "検査")
        .unwrap();
    assert_eq!(e.assets.len(), 7);
    let applied = run(
        &library,
        Action::Apply {
            id: e.id.clone(),
            insert: true,
        },
        &[],
    )
    .unwrap();
    assert_eq!(applied.assets["models/data.bin"], b"buffer");
    let text = rebase(applied.result.content.as_deref().unwrap(), "assets-abcd").unwrap();
    assert!(text.contains("video_poster:assets-abcd/img/preview.png"));
    assert!(text.contains("[photo]: <assets-abcd/img/preview.png>"));
    assert!(text.contains("(https://example.com/remote.png)"));
    let roundtrip = assets::collect(&text, &mut |path| {
        let rel = path.strip_prefix("assets-abcd/").unwrap();
        Ok(applied.assets[rel].clone())
    })
    .unwrap();
    assert_eq!(roundtrip.len(), applied.assets.len());
    let out = run(
        &library,
        Action::Export {
            ids: vec![e.id.clone()],
        },
        &[],
    )
    .unwrap()
    .export
    .unwrap();
    let files = archive::extract(&out).unwrap();
    assert_eq!(files["検査/検査.md"], md.as_bytes());
    assert_eq!(files.len(), 8);
    let again = run(&library, Action::Import, &out).unwrap();
    assert_eq!(again.result.entries.len(), 3);
    assert_eq!(again.result.entries[2].name, "検査 (2)");
}

#[test]
fn stable_identity_version_guard_and_independent_copy() {
    let first = run(
        &[],
        Action::Add {
            name: "Note".into(),
            content: "Draft".into(),
        },
        &[],
    )
    .unwrap();
    let id = first.result.selected.unwrap();
    let library = first.library.unwrap();
    let rename = run(
        &library,
        Action::Rename {
            id: id.clone(),
            name: "Revised".into(),
        },
        &[],
    )
    .unwrap();
    let renamed = rename.library.unwrap();
    assert!(execute(
        &renamed,
        &digest(&library),
        Action::Delete { id: id.clone() },
        &[],
        |_| unreachable!()
    )
    .is_err());
    let copy = run(
        &renamed,
        Action::Duplicate {
            id: id.clone(),
            name: "Revised".into(),
        },
        &[],
    )
    .unwrap();
    assert_ne!(copy.result.selected.as_ref(), Some(&id));
    let changed = run(
        &copy.library.unwrap(),
        Action::Overwrite {
            id: id.clone(),
            content: "Latest".into(),
        },
        &[],
    )
    .unwrap();
    assert_eq!(changed.result.entries[0].content, "Latest");
    let deleted = run(&changed.library.unwrap(), Action::Delete { id }, &[]).unwrap();
    assert_eq!(deleted.result.entries[0].content, "Draft");
    let last = run(
        &deleted.library.unwrap(),
        Action::Delete {
            id: deleted.result.entries[0].id.clone(),
        },
        &[],
    )
    .unwrap();
    assert!(run(&last.library.unwrap(), Action::List, &[])
        .unwrap()
        .result
        .entries
        .is_empty());
}

#[test]
fn reject_invalid_archives_before_publication() {
    for path in [
        "../evil.md",
        "C:/evil.md",
        "/evil.md",
        "dir/../evil.md",
        "NUL.md",
        "folder\\evil.md",
        "folder/trailing./test.md",
    ] {
        assert!(
            run(&[], Action::Import, &zip(&[(path, b"x")])).is_err(),
            "{path}"
        );
    }
    for bytes in [
        b"not zip".to_vec(),
        zip(&[("ok.md", b"# ok"), ("bad.md", b"![a](missing.png)")]),
        zip(&[("bad.md", b"\xff")]),
        zip(&[("ok.md", b"x"), ("OK.md", b"y")]),
        zip(&[("empty.txt", b"no")]),
    ] {
        assert!(run(&[], Action::Import, &bytes).is_err());
    }
    let mut corrupt = zip(&[("x.md", b"corrupt-me")]);
    let offset = corrupt
        .windows(10)
        .position(|w| w == b"corrupt-me")
        .unwrap();
    corrupt[offset] ^= 1;
    assert!(run(&[], Action::Import, &corrupt).is_err());
}

#[test]
fn package_only_referenced_media_and_ignore_literal_examples() {
    let content="![a](a%20b.png) ![b](a%20b.png) \u{0060}![a](code.png)\u{0060}\n\n~~~\n![skip](skip.png)\n~~~";
    let mut reads = vec![];
    let outcome = execute(
        &[],
        &digest(&[]),
        Action::Add {
            name: "A".into(),
            content: content.to_owned(),
        },
        &[],
        |path| {
            reads.push(path.to_owned());
            Ok(vec![1])
        },
    )
    .unwrap();
    assert_eq!(reads, ["a b.png"]);
    assert_eq!(outcome.result.entries[0].content, content);
}

#[test]
fn numbered_multibyte_names_can_be_reopened() {
    let name = "表".repeat(78);
    let first = run(
        &[],
        Action::Add {
            name: name.clone(),
            content: "sample".into(),
        },
        &[],
    )
    .unwrap();
    let second = run(
        &first.library.unwrap(),
        Action::Duplicate {
            id: first.result.selected.unwrap(),
            name,
        },
        &[],
    )
    .unwrap();
    let reopened = run(&second.library.unwrap(), Action::List, &[]).unwrap();
    assert_eq!(reopened.result.entries.len(), 2);
    assert!(reopened
        .result
        .entries
        .iter()
        .any(|e| e.name.ends_with(" (2)")));
}

#[test]
fn grouped_poster_uses_only_active_references() {
    let src="<!-- kmark\nvideo(poster:\"./poster photo.png\") /* video_poster:ignore.png */\n-->\n![Demo](demo.mp4)";
    assert_eq!(
        assets::references(src)
            .unwrap()
            .into_iter()
            .map(|(_, p)| p)
            .collect::<Vec<_>>(),
        ["poster photo.png", "demo.mp4"]
    );
    let rebased = rebase(src, "assets").unwrap();
    assert!(rebased.contains("video(poster:\"assets/poster photo.png\")"));
    assert!(rebased.contains("/* video_poster:ignore.png */"));
}
