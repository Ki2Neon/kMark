fn main() {
    let json = kmark_core::kmark_param_schema_json();
    if std::env::args().nth(1).as_deref() == Some("--write") {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../src/features/kmark-completion/schema/kmark-param-schema.json");
        std::fs::write(path, json).expect("write generated kMark parameter schema");
    } else {
        print!("{json}");
    }
}
