//! Read local TextMate data without loading extensions, resolving remote
//! resources or passing arbitrary extension metadata to the highlighter.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashSet};
use wasm_bindgen::prelude::*;

const MAX_BYTES: usize = 1024 * 1024;
type Checked<T> = Result<T, &'static str>;

#[derive(Deserialize, Serialize)]
struct Grammar {
    id: String,
    name: String,
    aliases: Vec<String>,
    enabled: bool,
    grammar: Value,
}

fn safe_key(key: &str) -> bool {
    !matches!(key, "__proto__" | "prototype" | "constructor")
}

fn identifier(label: &str) -> Checked<String> {
    let id = label.trim().to_lowercase();
    if id.is_empty()
        || id.len() > 96
        || !safe_key(&id)
        || !id
            .chars()
            .all(|c| c.is_alphanumeric() || "._+-#".contains(c))
    {
        return Err("identifier");
    }
    Ok(id)
}

// Explicit data-only rule vocabulary. Repository labels are keys, not rules.
fn check_rule<'a>(
    rule: &'a Value,
    depth: usize,
    repositories: &mut Vec<&'a serde_json::Map<String, Value>>,
) -> Checked<()> {
    let obj = rule.as_object().ok_or("rule")?;
    if depth > 32 {
        return Err("depth");
    }
    if let Some(repository) = obj.get("repository") {
        repositories.push(repository.as_object().ok_or("rule")?);
    }
    for (key, value) in obj {
        match key.as_str() {
            "patterns" => {
                for child in value.as_array().ok_or("rule")? {
                    if !["include", "match", "begin", "patterns"]
                        .iter()
                        .any(|key| child.get(*key).is_some())
                    {
                        return Err("rule");
                    }
                    check_rule(child, depth + 1, repositories)?;
                }
            }
            "repository" | "captures" | "beginCaptures" | "endCaptures" | "whileCaptures" => {
                for (name, child) in value.as_object().ok_or("rule")? {
                    if !safe_key(name) || name.is_empty() {
                        return Err("rule");
                    }
                    check_rule(child, depth + 1, repositories)?;
                }
            }
            "include" => {
                let include = value.as_str().ok_or("rule")?;
                if !(matches!(include, "$self" | "$base")
                    || include.strip_prefix('#').is_some_and(|key| {
                        !key.is_empty()
                            && safe_key(key)
                            && repositories.iter().any(|r| r.contains_key(key))
                    }))
                {
                    return Err("include");
                }
            }
            "match" | "begin" | "end" | "while" => {
                if !value
                    .as_str()
                    .is_some_and(|s| !s.is_empty() && s.len() <= 16_384)
                {
                    return Err("rule");
                }
            }
            "scopeName" | "name" | "contentName" | "comment" if value.is_string() => {}
            "applyEndPatternLast"
                if value.is_boolean() || matches!(value.as_u64(), Some(0 | 1)) => {}
            _ => return Err("rule"),
        }
    }
    if obj.contains_key("repository") {
        repositories.pop();
    }
    Ok(())
}

fn validate(grammar: &Grammar) -> Checked<()> {
    if grammar.name.trim().is_empty()
        || grammar.name.len() > 256
        || grammar.name.chars().any(char::is_control)
    {
        return Err("identifier");
    }
    let scope = grammar.grammar["scopeName"].as_str().ok_or("identifier")?;
    identifier(scope)?;
    if grammar.grammar["patterns"]
        .as_array()
        .is_none_or(Vec::is_empty)
    {
        return Err("rule");
    }
    check_rule(&grammar.grammar, 0, &mut Vec::new())
}

fn parse_grammar(text: &str) -> Checked<Grammar> {
    if text.len() > MAX_BYTES {
        return Err("size");
    }
    let mut grammar: Value =
        serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|_| "json")?;
    let root = grammar.as_object_mut().ok_or("json")?;
    let scope = root
        .get("scopeName")
        .and_then(Value::as_str)
        .ok_or("identifier")?;
    let fallback = scope
        .strip_prefix("source.")
        .or_else(|| scope.strip_prefix("text."))
        .unwrap_or(scope);
    let id = identifier(root.get("id").and_then(Value::as_str).unwrap_or(fallback))?;
    let name = root
        .get("displayName")
        .or_else(|| root.get("name"))
        .and_then(Value::as_str)
        .unwrap_or(&id)
        .trim()
        .to_owned();
    let mut aliases = Vec::new();
    for key in ["aliases", "fileTypes"] {
        if let Some(list) = root.remove(key) {
            for alias in list.as_array().ok_or("identifier")? {
                let raw = alias.as_str().ok_or("identifier")?;
                // File globs are not fence identifiers.
                if key == "fileTypes" && raw.contains(['*', '?', '/']) {
                    continue;
                }
                let label = identifier(raw.trim_start_matches('.'))?;
                if label != id && !aliases.contains(&label) {
                    if aliases.len() >= 128 {
                        return Err("identifier");
                    }
                    aliases.push(label);
                }
            }
        }
    }
    // Retain only the rule tree. Metadata such as $schema is never resolved.
    for key in [
        "id",
        "name",
        "displayName",
        "$schema",
        "version",
        "uuid",
        "information_for_contributors",
        "firstLineMatch",
        "foldingStartMarker",
        "foldingStopMarker",
        "fileName",
    ] {
        root.remove(key);
    }
    let result = Grammar {
        id,
        name,
        aliases,
        enabled: true,
        grammar,
    };
    validate(&result)?;
    Ok(result)
}

#[wasm_bindgen]
pub fn parse_custom_grammar_json(text: &str) -> Result<String, String> {
    let grammar = parse_grammar(text)?;
    serde_json::to_string(&grammar).map_err(|_| "json".into())
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Indent {
    width: u8,
    use_tabs: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
struct Preferences {
    auto_indent: bool,
    close_brackets: bool,
    auto_complete: bool,
    indents: BTreeMap<String, Indent>,
    grammars: Vec<Grammar>,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            auto_indent: true,
            close_brackets: true,
            auto_complete: true,
            indents: BTreeMap::new(),
            grammars: Vec::new(),
        }
    }
}

/// The persisted snapshot crosses the same validation boundary as file imports.
#[wasm_bindgen]
pub fn normalize_code_preferences_json(text: &str) -> Result<String, String> {
    let state: Preferences = serde_json::from_str(text).map_err(|_| "json")?;
    for (key, indent) in &state.indents {
        if identifier(key)? != *key || !(1..=8).contains(&indent.width) {
            return Err("indent".into());
        }
    }
    let mut labels = HashSet::new();
    for entry in &state.grammars {
        validate(entry)?;
        for key in std::iter::once(&entry.id).chain(entry.aliases.iter()) {
            if identifier(key)? != *key || !labels.insert(key) {
                return Err("identifier".into());
            }
        }
        if serde_json::to_vec(&entry.grammar)
            .map_err(|_| "json")?
            .len()
            > MAX_BYTES
        {
            return Err("size".into());
        }
    }
    serde_json::to_string(&state).map_err(|_| "json".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn extracts_local_fence_labels_and_preserves_rules() {
        let grammar = parse_grammar(
            r##"{
            "$schema": "https://example.invalid/schema.json",
            "scopeName": "source.Demo", "name":"My language",
            "fileTypes": ["demo", "xyz", "*.inc"], "aliases":["D", "XYZ"],
            "patterns":[{"include":"#words"}],
            "repository":{"words":{"match":"let", "name":"keyword.control.demo"}}
        }"##,
        )
        .unwrap();
        assert_eq!(grammar.id, "demo");
        assert_eq!(grammar.aliases, ["d", "xyz"]);
        assert_eq!(grammar.name, "My language");
        assert!(grammar.grammar.get("$schema").is_none());
        assert_eq!(grammar.grammar["repository"]["words"]["match"], "let");
        let state = json!({"grammars":[grammar],"indents":{"demo":{"width":3,"useTabs":true}}});
        let normalized = normalize_code_preferences_json(&state.to_string()).unwrap();
        let restored: Preferences = serde_json::from_str(&normalized).unwrap();
        assert!(restored.auto_indent && restored.close_brackets && restored.auto_complete);
        assert!(restored.grammars[0].enabled);
        assert_eq!(restored.indents["demo"].width, 3);
    }

    #[test]
    fn rejects_unsupported_or_executable_data_in_both_input_paths() {
        for pattern in [
            json!({}),
            json!({"include":"#missing"}),
            json!({"include":"source.other"}),
            json!({"include":"https://example.invalid/raw"}),
            json!({"match":"a", "command":"run"}),
            json!({"repository":{"__proto__":{"match":"x"}}}),
            json!({"match":42}),
        ] {
            let data = json!({"scopeName":"source.test","patterns":[pattern]});
            assert!(parse_grammar(&data.to_string()).is_err());
            let state = json!({"grammars":[{"id":"test","name":"Test","enabled":true,"aliases":[],"grammar":data}]});
            assert!(normalize_code_preferences_json(&state.to_string()).is_err());
        }
        assert!(parse_grammar(&"x".repeat(MAX_BYTES + 1)).is_err());
        assert!(parse_grammar(r#"{"patterns":[]}"#).is_err());
        assert!(normalize_code_preferences_json(
            r#"{"indents":{"a":{"width":9,"useTabs":false}}}"#
        )
        .is_err());
    }
}
