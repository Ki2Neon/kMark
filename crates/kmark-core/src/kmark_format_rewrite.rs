//! Editing an existing directive must not round-trip unrelated parameters,
//! comments or indentation through the canonical representation.
use super::*;
use crate::kmark_param_schema::is_kmark_group;
use crate::kmark_syntax::{DirectiveNode, DirectiveSyntax};
use crate::parse_kmark_directive;

pub(super) fn best_group<'a>(tree: &'a DirectiveSyntax, key: &str) -> Option<&'a DirectiveNode> {
    tree.nodes
        .iter()
        .filter(|n| {
            is_kmark_group(&n.key)
                && (n.close.is_some() || (n.open.is_none() && n.value.is_some()))
                && key
                    .strip_prefix(&n.key)
                    .is_some_and(|rest| rest.starts_with('_'))
        })
        .max_by_key(|n| n.key.len())
}

fn embedded_comments(body: &str, tree: &DirectiveSyntax, node: &DirectiveNode) -> String {
    let Some(value) = &node.value else {
        return String::new();
    };
    tree.comments
        .iter()
        .filter(|c| value.contains(&c.span.start))
        .map(|c| &body[c.span.clone()])
        .collect::<Vec<_>>()
        .join(" ")
}

fn remove_field(body: &mut String, tree: &DirectiveSyntax, node: &DirectiveNode) {
    let comments = embedded_comments(body, tree, node);
    if !comments.is_empty() {
        if node.open.is_none() {
            body.replace_range(node.name.start..node.end, &comments);
            return;
        }
        body.insert_str(node.end, &format!(" {comments}"));
    }
    if node.open.is_some() {
        // The parent and its children are independent properties.
        if let Some(value) = &node.value {
            body.replace_range(node.name.end..value.end, "");
        }
        return;
    }
    let mut span = node.name.start..node.end;
    let mut parent = node.parent;
    while let Some(id) = parent {
        let group = &tree.nodes[id];
        let (Some(open), Some(close)) = (group.open, group.close) else {
            break;
        };
        if !body[open + 1..span.start].trim().is_empty() || !body[span.end..close].trim().is_empty()
        {
            break;
        }
        if group.value.is_some() {
            body.replace_range(open..close + 1, "");
            return;
        }
        span = group.name.start..group.end;
        parent = group.parent;
    }
    let before = &body[..span.start];
    let after = &body[span.end..];
    let start = before.trim_end_matches([' ', '\t']).len();
    let end = body.len() - after.trim_start_matches([' ', '\t']).len();
    if (start == 0 || body[..start].ends_with('\n')) && body[end..].starts_with(['\r', '\n']) {
        span.start = start;
        span.end = end
            + if body[end..].starts_with("\r\n") {
                2
            } else {
                1
            };
    } else if start < span.start && start != 0 && !body[..start].ends_with('\n') {
        span.start = start;
    } else {
        span.end = end;
    }
    body.replace_range(span, "");
}

fn insert_child(body: &mut String, tree: &DirectiveSyntax, key: &str, value: &str, eol: &str) {
    let parent = best_group(tree, key);
    let suffix = parent.map_or(key, |n| &key[n.key.len() + 1..]);
    let field = format!("{suffix}:{value}");
    if let Some(n) = parent.filter(|n| n.open.is_none()) {
        body.insert_str(n.end, &format!("({field})"));
        return;
    }
    let start = parent.and_then(|n| n.open).map_or(0, |open| open + 1);
    let end = parent.and_then(|n| n.close).unwrap_or(body.len());
    let inner = &body[start..end];
    let trimmed = inner.trim_end();
    // Insert before trailing whitespace. A line comment must never eat a new key.
    let line_comment = tree.comments.iter().any(|c| {
        c.span.start >= start
            && c.span.end <= end
            && body[c.span.clone()].starts_with("//")
            && body[c.span.end..end].trim().is_empty()
    });
    let addition = if inner.contains('\n') || line_comment {
        let indentation = inner
            .lines()
            .rev()
            .find(|l| !l.trim().is_empty())
            .map(|l| &l[..l.len() - l.trim_start().len()])
            .unwrap_or_default();
        let indent = if indentation.is_empty() && parent.is_some() {
            "  "
        } else {
            indentation
        };
        format!("{eol}{indent}{field}")
    } else if trimmed.is_empty() {
        field
    } else {
        format!(" {field}")
    };
    body.insert_str(start + trimmed.len(), &addition);
}

fn value_like(old: &str, value: &str) -> String {
    for quote in ['\'', '"'] {
        if old.starts_with(quote)
            && old.ends_with(quote)
            && !value.starts_with(['\'', '"'])
            && !value.contains(quote)
        {
            return format!("{quote}{value}{quote}");
        }
    }
    value.to_owned()
}

pub(super) fn rewrite(
    doc: &FormatDocument,
    m: &Marker,
    remove: &BTreeSet<String>,
    args: &str,
) -> Option<String> {
    if args.is_empty() && !m.tokens.iter().any(|t| remove.contains(&t.key)) {
        return Some(doc.text[m.span.clone()].to_string());
    }
    let line = &doc.lines[doc.line(m.args)];
    let start = if doc.text[line.start..m.args].trim().is_empty() {
        line.start
    } else {
        m.args
    };
    let mut body = doc.text[start..m.span.end - 3].to_string();
    let values: Values = crate::kmark_syntax::pairs(args).into_iter().collect();
    for key in remove {
        let wanted = values.get(key);
        let tree = parse_kmark_directive(&body);
        let matches = |n: &&DirectiveNode| {
            let canonical = if m.inline && matches!(n.key.as_str(), "bg" | "background") {
                "text_background"
            } else {
                canonical_name(&n.key)
            };
            canonical == key && (n.value.is_some() || n.close.is_some())
        };
        let current = tree.nodes.iter().rfind(|n| matches(n) && n.value.is_some());
        if let Some(value) = wanted {
            if let Some(node) = current {
                let span = node.value.clone().unwrap();
                let next = value_like(&body[span.clone()], value);
                let comments = embedded_comments(&body, &tree, node);
                if !comments.is_empty() {
                    body.insert_str(node.end, &format!(" {comments}"));
                }
                body.replace_range(span, &next);
            } else if let Some(group) = tree.nodes.iter().rfind(matches) {
                body.insert_str(group.name.end, &format!(":{value}"));
            } else {
                insert_child(&mut body, &tree, key, value, doc.eol);
            }
        } else {
            // Remove every occurrence so clearing doesn't reveal a stale duplicate.
            let mut positions: Vec<_> = tree
                .nodes
                .iter()
                .filter(matches)
                .filter(|n| n.value.is_some())
                .map(|n| n.name.start)
                .collect();
            while let Some(at) = positions.pop() {
                let current = parse_kmark_directive(&body);
                if let Some(n) = current.nodes.iter().find(|n| n.name.start == at) {
                    remove_field(&mut body, &current, n);
                }
            }
        }
    }
    if body.trim().is_empty() {
        let annotated = |marker: &Marker| {
            let raw = &doc.text[marker.span.clone()];
            raw.contains("//") || raw.contains("/*")
        };
        // The opening marker still bounds the layout when its remaining
        // properties are on the preceding lines.
        let keep_layout = m.kind == Kind::Open
            && doc.lines[m.line]
                .marker
                .and_then(|id| doc.layout_preludes.get(&id))
                .is_some_and(|outer| {
                    outer
                        .keys()
                        .any(|key| layout_local_key(key) || !remove.contains(key))
                });
        // Deleting the last active field must not discard notes on the scope
        // opener or its closing marker.
        if !(keep_layout || annotated(m) || m.pair.is_some_and(|i| annotated(&doc.markers[i]))) {
            return None;
        }
    }
    let mut prefix = doc.text[m.span.start..start].to_string();
    if !prefix.ends_with(char::is_whitespace) && !body.starts_with(char::is_whitespace) {
        prefix.push(' ');
    }
    Some(format!("{prefix}{body}-->"))
}
