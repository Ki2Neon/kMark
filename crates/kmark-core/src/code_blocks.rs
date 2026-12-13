//! Markdown code structure and editing conventions. Ranges are UTF-8 byte
//! offsets in the original source. The editor adapter converts them to UTF-16.
use crate::render_markdown_preview::markdown_options;
use pulldown_cmark::{CodeBlockKind, Event, Parser, Tag, TagEnd};
use std::ops::Range;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Indent {
    pub use_tabs: bool,
    pub width: usize,
}

#[derive(Debug)]
pub struct CodeBlock<'a> {
    /// Whole physical lines, without the final newline.
    pub source: Range<usize>,
    pub fence: &'a str,
    /// First token only. Trailing fence attributes must survive language edits.
    pub info: Range<usize>,
    pub body: Range<usize>,
    /// A line excludes Markdown nesting prefixes and line endings.
    pub lines: Vec<Range<usize>>,
    pub closed: bool,
    pub indent: Option<Indent>,
}

/// Returns (content end, next line start), preserving both LF and CRLF offsets.
fn line_end(source: &str, start: usize) -> (usize, usize) {
    let end = source[start..]
        .find('\n')
        .map_or(source.len(), |i| start + i);
    let trimmed = end - usize::from(source[..end].ends_with('\r'));
    (trimmed, (end + 1).min(source.len()))
}

pub fn code_blocks(source: &str) -> Vec<CodeBlock<'_>> {
    if !source.contains("```")
        && !source.contains("~~~")
        && !source.contains("    ")
        && !source.contains('\t')
    {
        return Vec::new();
    }
    let mut blocks = Vec::new();
    let mut events = Parser::new_ext(source, markdown_options()).into_offset_iter();
    while let Some((event, span)) = events.next() {
        let Event::Start(Tag::CodeBlock(kind)) = event else {
            continue;
        };
        let start = source[..span.start].rfind('\n').map_or(0, |i| i + 1);
        let (fence, info, mut next) = match kind {
            CodeBlockKind::Indented => ("", start..start, start),
            CodeBlockKind::Fenced(_) => {
                let (end, next) = line_end(source, span.start);
                let header = &source[span.start..end];
                let marker = header.as_bytes()[0];
                let length = header.bytes().take_while(|&ch| ch == marker).count();
                let args = header[length..].trim_start();
                let info_start = end - args.len();
                let info_end = info_start + args.find(char::is_whitespace).unwrap_or(args.len());
                (&header[..length], info_start..info_end, next)
            }
        };
        // Pulldown-cmark strips only the required Markdown indentation. It
        // may coalesce consecutive lines or split CRLF into separate events.
        let mut lines = Vec::new();
        for (event, range) in events.by_ref() {
            match event {
                Event::End(TagEnd::CodeBlock) => break,
                Event::Text(_) => {
                    let mut from = range.start.max(next);
                    while from < range.end {
                        let (to, after) = line_end(source, from);
                        lines.push(from.min(to)..to);
                        next = after;
                        from = after;
                    }
                }
                _ => {}
            }
        }
        // A closer is the only non-body line left inside the parser's span.
        // EOF and a block quote ending early can also terminate a code block.
        let closed = !fence.is_empty()
            && next < span.end
            && source[next..span.end].trim_end().ends_with(fence);
        if !closed
            && !fence.is_empty()
            && span.end == source.len()
            && (source.ends_with('\n') || next < span.end)
        {
            lines.push(span.end..span.end);
        }
        let end = if closed || span.end == source.len() && !fence.is_empty() {
            span.end
        } else {
            // A list may end a fence after several *included* blank lines.
            // Strip only the last terminator, keeping their offsets in range.
            let raw = &source[..span.end];
            let line = raw.strip_suffix('\n').unwrap_or(raw);
            line.strip_suffix('\r').unwrap_or(line).len()
        };
        let body_end = if closed { next } else { end };
        let body_start = lines.first().map_or(body_end, |line| line.start);
        let indent = detect_indent(lines.iter().map(|line| &source[line.clone()]));
        blocks.push(CodeBlock {
            source: start..end,
            fence,
            info,
            body: body_start..body_end,
            lines,
            closed,
            indent,
        });
    }
    blocks
}

/// Choose the prevailing indentation style. A positive change in nesting
/// gives stronger width evidence than a single deeply nested line.
fn detect_indent<'a>(lines: impl Iterator<Item = &'a str>) -> Option<Indent> {
    let (mut tabs, mut spaces) = (0usize, 0usize);
    let mut widths = [0usize; 9];
    let mut previous = 0;
    for line in lines {
        if line.trim().is_empty() {
            continue;
        }
        let depth = line.bytes().take_while(|&b| b == b' ').count();
        if line.starts_with('\t') {
            tabs += 1;
        } else if depth > 0 {
            spaces += 1;
            let step = depth.saturating_sub(previous);
            if (1..=8).contains(&step) {
                widths[step] += 1;
            }
        }
        previous = depth;
    }
    if tabs > spaces {
        return Some(Indent {
            use_tabs: true,
            width: 4,
        });
    }
    if spaces == 0 || tabs == spaces {
        return None;
    }
    let width = (1..=8)
        .rev()
        .filter(|&i| widths[i] > 0)
        .max_by_key(|&i| widths[i])?;
    Some(Indent {
        use_tabs: false,
        width,
    })
}

pub struct LanguageDefaults {
    pub indent: Indent,
    pub line_comment: Option<&'static str>,
    pub block_comment: Option<(&'static str, &'static str)>,
}

/// Settings and editing share the same defaults. Unknown grammars retain
/// basic indentation and do not gain a guessed comment syntax.
pub fn language_defaults(id: &str) -> LanguageDefaults {
    let lower = id.trim().to_ascii_lowercase();
    let id = lower.as_str();
    let use_tabs = matches!(id, "go" | "golang" | "make" | "makefile");
    let width = if use_tabs
        || matches!(
            id,
            "c" | "cpp"
                | "c++"
                | "csharp"
                | "c#"
                | "cs"
                | "java"
                | "kotlin"
                | "python"
                | "py"
                | "php"
                | "rust"
                | "rs"
                | "swift"
                | "dart"
                | "zig"
                | "powershell"
                | "sql"
                | "sqlite"
        ) {
        4
    } else {
        2
    };
    let c_block = Some(("/*", "*/"));
    let (line_comment, block_comment) = match id {
        "c" | "cpp" | "c++" | "csharp" | "c#" | "cs" | "java" | "kotlin" | "php" | "rust"
        | "rs" | "go" | "golang" | "js" | "jsx" | "javascript" | "ts" | "tsx" | "typescript"
        | "jsonc" | "json5" | "swift" | "dart" | "scala" | "groovy" | "scss" | "less" | "dot"
        | "objective-c" | "objective-cpp" | "hlsl" | "glsl" | "proto" | "protobuf" | "d"
        | "verilog" | "system-verilog" | "solidity" | "qml" | "angular-ts" | "haxe"
        | "openscad" | "jsonnet" | "kdl" | "hjson" | "terraform" | "hcl" => (Some("//"), c_block),
        "css" | "postcss" | "qss" => (None, c_block),
        "zig" | "sass" => (Some("//"), None),
        "python" | "py" | "shellscript" | "bash" | "shell" | "sh" | "zsh" | "fish" | "ruby"
        | "perl" | "r" | "julia" | "yaml" | "yml" | "toml" | "make" | "makefile" | "dockerfile"
        | "graphql" | "cmake" | "nginx" | "properties" | "elixir" | "coffeescript" | "tcl"
        | "docker" | "dotenv" | "coffee" | "awk" | "gdscript" | "nim" | "cython" | "nix"
        | "apache" | "git-rebase" | "git-commit" | "ssh-config" | "systemd" | "sparql" => {
            (Some("#"), None)
        }
        "powershell" | "ps1" => (Some("#"), Some(("<#", "#>"))),
        "sql" | "sqlite" | "mysql" | "pgsql" | "postgresql" | "plsql" | "tsql" | "mssql"
        | "mariadb" => (Some("--"), c_block),
        "html" | "xml" | "vue" | "svelte" | "svg" | "markdown" | "md" | "kmark"
        | "html-derivative" => (None, Some(("<!--", "-->"))),
        "mermaid" => (Some("%%"), None),
        "plantuml" | "puml" => (Some("'"), Some(("/'", "'/"))),
        "lua" => (Some("--"), Some(("--[[", "]]"))),
        "haskell" | "elm" => (Some("--"), Some(("{-", "-}"))),
        "ocaml" | "pascal" => (None, Some(("(*", "*)"))),
        "tex" | "latex" | "matlab" | "erlang" => (Some("%"), None),
        "ini" | "lisp" | "clojure" | "scheme" | "z80" | "asm" => (Some(";"), None),
        "vb" | "vbnet" | "vba" => (Some("'"), None),
        "bat" | "batch" => (Some("REM"), None),
        _ => (None, None),
    };
    LanguageDefaults {
        indent: Indent { use_tabs, width },
        line_comment,
        block_comment,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn body<'a>(source: &'a str, block: &CodeBlock<'_>) -> Vec<&'a str> {
        block
            .lines
            .iter()
            .map(|line| &source[line.clone()])
            .collect()
    }

    #[test]
    fn long_fences_use_first_token_and_matching_closer_only() {
        let source =
            "😀\n\n````  TypeScript title=demo\nfoo()\n```\n~~~\n`````  \nplain\n\n~~~py\n~~~";
        let blocks = code_blocks(source);
        assert_eq!(blocks.len(), 2);
        let first = &blocks[0];
        assert_eq!(first.fence, "````");
        assert_eq!(&source[first.info.clone()], "TypeScript");
        assert_eq!(body(source, first), ["foo()", "```", "~~~"]);
        assert_eq!(&source[first.body.end..first.source.end], "`````  ");
        assert!(first.closed);
        assert!(blocks[1].closed && blocks[1].lines.is_empty());
        assert_eq!(blocks[1].body.start, blocks[1].body.end);
    }

    #[test]
    fn quoted_and_list_blocks_preserve_code_indentation_and_blank_lines() {
        let source = "> - ```py\r\n>   if x:\r\n>       y\r\n>\r\n>   z\r\n>   ```\r\n\r\n1. ~~~js\n   a\n     b\n   ~~~";
        let blocks = code_blocks(source);
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0].source.start, 0);
        assert_eq!(body(source, &blocks[0]), ["if x:", "    y", "", "z"]);
        assert_eq!(
            blocks[0].indent,
            Some(Indent {
                use_tabs: false,
                width: 4
            })
        );
        assert_eq!(body(source, &blocks[1]), ["a", "  b"]);
        assert_eq!(
            blocks[1].indent,
            Some(Indent {
                use_tabs: false,
                width: 2
            })
        );
    }

    #[test]
    fn unclosed_blocks_retain_empty_eof_and_stop_when_container_ends() {
        for (source, expected) in [
            ("```", vec![]),
            ("```\n", vec![""]),
            ("~~~rust\nx\n", vec!["x", ""]),
            ("```\n    ```", vec!["    ```"]),
            ("> ```js\n> x\n> ", vec!["x", ""]),
            ("```rust\n``` text", vec!["``` text"]),
        ] {
            let block = &code_blocks(source)[0];
            assert!(!block.closed, "{source}");
            assert_eq!(body(source, block), expected, "{source}");
            assert_eq!(block.body.end, source.len());
        }
        let source = "> ~~~rust\n> code\nordinary";
        let block = &code_blocks(source)[0];
        assert!(!block.closed);
        assert_eq!(body(source, block), ["code"]);
        assert_eq!(&source[block.source.clone()], "> ~~~rust\n> code");
    }

    #[test]
    fn indented_blocks_keep_internal_blank_lines_without_swallowing_following_prose() {
        let source = "    a\n\n      b\n\nplain\n\n\t\tc";
        let blocks = code_blocks(source);
        assert_eq!(blocks.len(), 2);
        assert!(blocks[0].fence.is_empty());
        assert_eq!(blocks[0].info, 0..0);
        assert_eq!(body(source, &blocks[0]), ["a", "", "  b"]);
        assert_eq!(&source[blocks[0].source.clone()], "    a\n\n      b");
        assert_eq!(body(source, &blocks[1]), ["\tc"]);
        assert_eq!(blocks[1].body.end, source.len());
        assert!(blocks[1].indent.unwrap().use_tabs);
    }

    #[test]
    fn partially_typed_containers_keep_monotone_ranges_at_each_cursor_position() {
        // These boundaries are consumed in order by the UTF-16 adapter.
        for source in [
            "😀\n- ```rs\n  a\n\n\nparagraph\n\n```",
            "> 1. ~~~xml\r\n>    \t\r\n>    <x/>\r\n>    ~~~~\r\nnext",
            "    xyz\n\t\t\n    def\n\n\t\txyz",
            "> - ```\n>   \n>     ```\n>\n- ```\n",
        ] {
            for (cursor, _) in source.char_indices().skip(1) {
                let prefix = &source[..cursor];
                let mut previous = 0;
                for block in code_blocks(prefix) {
                    let mut check = |offset| {
                        assert!(
                            offset >= previous && prefix.is_char_boundary(offset),
                            "{prefix:?} {previous}..{offset}"
                        );
                        previous = offset;
                    };
                    check(block.source.start);
                    check(block.info.start);
                    check(block.info.end);
                    check(block.body.start);
                    for line in block.lines {
                        check(line.start);
                        check(line.end);
                    }
                    check(block.body.end);
                    check(block.source.end);
                }
            }
        }
    }

    #[test]
    fn literal_examples_and_inline_code_are_not_regions() {
        let source = "inline ```text```\n\n<!--\n```py\nx\n```\n-->\n\n    code";
        assert_eq!(code_blocks(source).len(), 1);
    }

    #[test]
    fn defaults_cover_language_families_without_guessing_unknown_comments() {
        assert_eq!(language_defaults("C").indent.width, 4);
        assert_eq!(language_defaults("javascript").indent.width, 2);
        assert!(language_defaults("make").indent.use_tabs);
        assert!(language_defaults("go").indent.use_tabs);
        assert_eq!(language_defaults("shellscript").line_comment, Some("#"));
        assert_eq!(language_defaults("sqlite").line_comment, Some("--"));
        assert_eq!(language_defaults("mermaid").line_comment, Some("%%"));
        assert_eq!(language_defaults("plantuml").line_comment, Some("'"));
        assert!(language_defaults("unknown").line_comment.is_none());
        assert!(language_defaults("json").block_comment.is_none());
    }
}
