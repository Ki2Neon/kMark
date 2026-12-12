fn main() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../src/domain/shortcutCommands.json");
    let json = kmark_core::shortcuts::catalogue_json();
    match std::env::args().nth(1).as_deref() {
        Some("--check") => assert_eq!(
            std::fs::read_to_string(path)
                .unwrap_or_default()
                .replace("\r\n", "\n"),
            json,
            "Run cargo run -p kmark-core --example generate_shortcuts -- --write"
        ),
        Some("--write") => std::fs::write(path, json).expect("write shortcut catalogue"),
        None => print!("{json}"),
        _ => panic!("Use --check or --write"),
    }
}
