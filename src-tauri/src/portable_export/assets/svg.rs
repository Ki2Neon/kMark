use cssparser::{serialize_string, ParseError, Parser, ParserInput, Token};
use quick_xml::{
    events::{BytesStart, BytesText, Event},
    Reader, Writer, XmlVersion,
};

/// Rebuild a standalone SVG image. Only the caller can resolve child resources,
/// so descendants inherit the original file/HTTPS access rules and cycle checks.
pub(super) fn package_svg(
    bytes: &[u8],
    embed: &mut impl FnMut(&str) -> Result<String, String>,
) -> Result<Vec<u8>, String> {
    let mut reader = Reader::from_str(std::str::from_utf8(bytes).map_err(invalid_svg)?);
    reader.config_mut().expand_empty_elements = true;
    let mut writer = Writer::new(Vec::with_capacity(bytes.len()));
    let mut depth = 0usize;
    let mut root_seen = false;
    loop {
        let event = reader.read_event().map_err(invalid_svg)?;
        match event {
            Event::Start(tag) => {
                let local = tag.local_name().as_ref().to_ascii_lowercase();
                if depth == 0 {
                    if root_seen || local != b"svg" {
                        return Err("SVG のルート要素が不正です".into());
                    }
                    root_seen = true;
                }
                if matches!(
                    local.as_slice(),
                    b"script"
                        | b"iframe"
                        | b"object"
                        | b"embed"
                        | b"link"
                        | b"base"
                        | b"meta"
                        | b"metadata"
                        | b"audio"
                        | b"video"
                        | b"source"
                        | b"set"
                        | b"animate"
                        | b"animatemotion"
                        | b"animatetransform"
                        | b"animatecolor"
                        | b"handler"
                        | b"listener"
                        | b"form"
                        | b"input"
                ) {
                    reader.read_to_end(tag.name()).map_err(invalid_svg)?;
                    continue;
                }
                let rewritten = rewrite_tag(&reader, &tag, &local, embed)?;
                writer
                    .write_event(Event::Start(rewritten))
                    .map_err(invalid_svg)?;
                if local == b"style" {
                    let css = read_style(&mut reader)?;
                    let css = rewrite_css(&css, embed)?;
                    writer
                        .write_event(Event::Text(BytesText::new(&css)))
                        .map_err(invalid_svg)?;
                    writer
                        .write_event(Event::End(tag.to_end()))
                        .map_err(invalid_svg)?;
                } else {
                    depth += 1;
                }
            }
            Event::End(_) => {
                depth = depth.checked_sub(1).ok_or("SVG の終了タグが不正です")?;
                writer.write_event(event).map_err(invalid_svg)?;
            }
            Event::Decl(_) | Event::DocType(_) | Event::PI(_) | Event::Comment(_) => {}
            Event::Eof => break,
            Event::Text(ref text) if depth == 0 && text.iter().all(u8::is_ascii_whitespace) => {}
            _ if depth == 0 => return Err("SVG のルート要素外にテキストがあります".into()),
            _ => writer.write_event(event).map_err(invalid_svg)?,
        }
    }
    if !root_seen || depth != 0 {
        return Err("SVG のルート要素が不完全です".into());
    }
    Ok(writer.into_inner())
}

fn invalid_svg(error: impl std::fmt::Display) -> String {
    format!("SVG を解釈できません: {error}")
}

fn rewrite_tag(
    reader: &Reader<&[u8]>,
    tag: &BytesStart<'_>,
    element: &[u8],
    embed: &mut impl FnMut(&str) -> Result<String, String>,
) -> Result<BytesStart<'static>, String> {
    let mut output = tag.to_owned();
    output.clear_attributes();
    for attr in tag.attributes() {
        let attr = attr.map_err(invalid_svg)?;
        let key = std::str::from_utf8(attr.key.as_ref()).map_err(invalid_svg)?;
        let name = attr.key.local_name().as_ref().to_ascii_lowercase();
        if name.starts_with(b"on")
            || matches!(
                name.as_slice(),
                b"base" | b"ping" | b"srcdoc" | b"srcset" | b"action" | b"formaction"
            )
        {
            continue;
        }
        let mut value = attr
            .decoded_and_normalized_value(XmlVersion::Implicit1_0, reader.decoder())
            .map_err(invalid_svg)?
            .into_owned();
        if matches!(
            name.as_slice(),
            b"href" | b"src" | b"background" | b"poster"
        ) {
            let url = value.trim();
            if element == b"a" {
                if !(url.starts_with('#')
                    || url.starts_with("https://")
                    || url.starts_with("http://"))
                {
                    continue;
                }
            } else if !url.starts_with('#') && !url.is_empty() {
                value = embed_url(url, embed)?;
            }
        } else if name == b"style"
            || value.to_ascii_lowercase().contains("url(")
            || value.contains('\\')
        {
            value = rewrite_css(&value, embed)?;
        }
        output.push_attribute((key, value.as_str()));
    }
    Ok(output)
}

fn read_style(reader: &mut Reader<&[u8]>) -> Result<String, String> {
    let mut css = String::new();
    loop {
        match reader.read_event().map_err(invalid_svg)? {
            Event::Text(text) => css.push_str(&text.decode().map_err(invalid_svg)?),
            Event::CData(text) => css.push_str(&text.decode().map_err(invalid_svg)?),
            Event::GeneralRef(reference) => {
                let entity = format!("&{};", reference.decode().map_err(invalid_svg)?);
                css.push_str(&quick_xml::escape::unescape(&entity).map_err(invalid_svg)?);
            }
            Event::Comment(_) => {}
            Event::End(_) => return Ok(css),
            _ => return Err("SVG の style 要素が不正です".into()),
        }
    }
}

fn embed_url(
    url: &str,
    embed: &mut impl FnMut(&str) -> Result<String, String>,
) -> Result<String, String> {
    match url.split_once('#') {
        Some((source, fragment)) => Ok(format!("{}#{fragment}", embed(source)?)),
        None => embed(url),
    }
}

fn rewrite_css(
    css: &str,
    embed: &mut impl FnMut(&str) -> Result<String, String>,
) -> Result<String, String> {
    let mut input = ParserInput::new(css);
    let mut parser = Parser::new(&mut input);
    let mut urls = Vec::new();
    collect_urls(&mut parser, &mut urls, 0).map_err(|_| "SVG 内の CSS 参照を解釈できません")?;
    let mut output = String::with_capacity(css.len());
    let mut cursor = 0;
    for (start, end, url) in urls {
        output.push_str(&css[cursor..start]);
        output.push_str("url(");
        serialize_string(&embed_url(&url, embed)?, &mut output).map_err(invalid_svg)?;
        output.push(')');
        cursor = end;
    }
    output.push_str(&css[cursor..]);
    Ok(output)
}

// Token positions preserve CSS selectors, comments, whitespace and local fragment references.
fn collect_urls<'i>(
    parser: &mut Parser<'i, '_>,
    urls: &mut Vec<(usize, usize, String)>,
    depth: usize,
) -> Result<(), ParseError<'i, ()>> {
    if depth > 64 {
        return Err(parser.new_custom_error(()));
    }
    while !parser.is_exhausted() {
        let start = parser.position().byte_index();
        let token = parser.next_including_whitespace_and_comments()?.clone();
        let url = match token {
            Token::UnquotedUrl(url) => url,
            Token::Function(name) if name.eq_ignore_ascii_case("url") => {
                parser.parse_nested_block(|inner| Ok(inner.expect_string_cloned()?))?
            }
            Token::AtKeyword(name) if name.eq_ignore_ascii_case("import") => {
                return Err(parser.new_custom_error(()))
            }
            Token::Function(name) if name.to_ascii_lowercase().ends_with("image-set") => {
                return Err(parser.new_custom_error(()))
            }
            Token::BadString(_) | Token::BadUrl(_) => return Err(parser.new_custom_error(())),
            Token::Function(_)
            | Token::CurlyBracketBlock
            | Token::ParenthesisBlock
            | Token::SquareBracketBlock => {
                parser.parse_nested_block(|inner| collect_urls(inner, urls, depth + 1))?;
                continue;
            }
            _ => continue,
        };
        if !url.trim().starts_with('#') && !url.trim().is_empty() {
            urls.push((start, parser.position().byte_index(), url.trim().to_owned()));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::package_svg;

    #[test]
    fn embeds_nested_css_and_image_attributes_and_keeps_fragments() {
        let svg = br##"<svg xmlns:xlink="http://www.w3.org/1999/xlink">
            <style><![CDATA[.icon { fill:url(#paint); background: url('a).png') }]]></style>
            <image xlink:href="img.svg#part"/>
            <rect style="filter:url(#local);background:var(--bg, URL(b.png))"/>
            <image href="c.png?x=1&amp;y=2"/>
        </svg>"##;
        let mut requests = Vec::new();
        let result = package_svg(svg, &mut |url| {
            requests.push(url.to_owned());
            Ok("data:image/png;base64,AA==".into())
        })
        .unwrap();
        let output = String::from_utf8(result).unwrap();
        assert_eq!(requests, ["a).png", "img.svg", "b.png", "c.png?x=1&y=2"]);
        assert!(output.contains("url(#paint)"));
        assert!(output.contains("url(#local)"));
        assert!(output.contains("AA==#part"));
        assert_eq!(output.matches("data:image/png").count(), 4);
    }

    #[test]
    fn strips_active_content_and_propagates_resource_errors() {
        let svg = br#"<svg onload="bad()"><script>bad()</script><set href="bad"/><path/></svg>"#;
        let output = package_svg(svg, &mut |_| panic!("active element fetched")).unwrap();
        assert!(!String::from_utf8(output).unwrap().contains("bad"));
        assert!(package_svg(b"<html/>", &mut |_| unreachable!()).is_err());
        assert!(package_svg(b"<svg>", &mut |_| unreachable!()).is_err());
        let svg = br#"<svg><style>@import "missing.css";</style></svg>"#;
        assert!(package_svg(svg, &mut |_| unreachable!()).is_err());
        let svg = br#"<svg><image href="missing.png"/></svg>"#;
        assert_eq!(
            package_svg(svg, &mut |_| Err("missing".into())).unwrap_err(),
            "missing"
        );
    }
}
